// Extraction step 3: merge duplicate items across lectures (ADR-0050,
// ADR-0018, ADR-0026).
//
// Lectures are merged in course order, so the earliest copy of an idea keeps
// its ID. For each new item:
// 1. Free pass, no API calls: an item with exactly the same label as an
//    existing one merges. Similar labels become candidates. Labels that
//    differ only in a number ("Lecture 3 model" and "Lecture 4 model") never
//    match. This pass follows graphify's deduplication
//    (https://github.com/Graphify-Labs/graphify, dedup.py).
// 2. Embeddings shortlist: the C8 nearest existing items also become candidates.
// 3. The LLM judges each new item against its candidates: the same idea, or
//    not. Only "same" merges (C20).
// Every merge is logged with the merged item, so it can be undone (ADR-0018).

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/llm.js";
import type { Edge, Item } from "../map/types.js";
import type { Tunables } from "../tunables/tunables.js";
import type { LectureItemSet } from "./links.js";

/** Turns texts into vectors, for the merge shortlist. Front ends supply one. */
export interface Embedder {
  embed(texts: string[]): Promise<number[][]>;
}

export interface MergeRecord {
  /** The duplicate's ID, which no longer exists in the map. */
  mergedId: string;
  /** The item it was merged into, which keeps its ID. */
  survivorId: string;
  pass: "exact-label" | "llm-judge";
  reason: string;
  /** The duplicate as it was, so the merge can be undone. */
  merged: Item;
}

export interface MergeResult {
  /** Each lecture's items, without the duplicates merged away. */
  lectures: LectureItemSet[];
  merges: MergeRecord[];
  /** How many new items went to the LLM judge. */
  judged: number;
}

export const MergeJudgement = z.object({
  decisions: z.array(
    z.object({
      itemId: z.string(),
      /** ID of the candidate that is the same idea, or null. */
      sameAs: z.string().nullable(),
      reason: z.string(),
    }),
  ),
});

export const MERGE_SYSTEM = `You find duplicate items in a course map. Each new item is listed with candidate
existing items. Say which candidate, if any, is the SAME testable idea: a student who knows one
knows the other, and one question would test both. Related, overlapping, more general or more
specific items are NOT the same. If unsure, say not the same: a missed duplicate costs little,
a wrong merge loses an item.
Reply with only a JSON object:
{"decisions": [{"itemId": new item id, "sameAs": candidate id or null, "reason": one short sentence}]}`;

/** How many new items go in one judge request. */
const JUDGE_BATCH = 20;

/** Merges duplicate items across lectures, in course order. */
export async function mergeLectureItems(
  llm: LlmClient,
  embedder: Embedder | null,
  lectures: LectureItemSet[],
  tunables: Tunables,
): Promise<MergeResult> {
  const shortlistSize = tunables.number("C8");
  const labelThreshold = tunables.number("C48");
  // Items can only match an earlier lecture. A first lecture needs no model download.
  const canCompare = lectures.filter((lecture) => lecture.items.length > 0).length > 1;
  const vectors =
    embedder && canCompare ? await embedAll(embedder, lectures) : new Map<string, number[]>();

  const pool: Item[] = [];
  const merges: MergeRecord[] = [];
  const result: LectureItemSet[] = [];
  let judged = 0;

  for (const lecture of lectures) {
    const kept: Item[] = [];
    const toJudge: { item: Item; candidates: Item[] }[] = [];

    for (const item of lecture.items) {
      // A shared name cannot transfer an answer, its page evidence or the
      // need to recall it. Keep different learning requirements separate.
      const compatible = pool.filter((p) => sameRecall(p, item));
      const exact = compatible.find((p) => labelKey(p.label) === labelKey(item.label));
      if (exact && !numbersDiffer(exact.label, item.label)) {
        merges.push(record(item, exact, "exact-label", "Same label."));
        continue;
      }
      const byLabel = compatible.filter(
        (p) => labelSimilarity(p.label, item.label) >= labelThreshold,
      );
      const byVector = nearest(vectors, item, compatible, shortlistSize);
      const candidates = unique([...byLabel, ...byVector]).filter(
        (p) => !numbersDiffer(p.label, item.label),
      );
      if (candidates.length) toJudge.push({ item, candidates });
      else kept.push(item);
    }

    for (let i = 0; i < toJudge.length; i += JUDGE_BATCH) {
      const batch = toJudge.slice(i, i + JUDGE_BATCH);
      judged += batch.length;
      const { decisions } = await completeJson(
        llm,
        {
          system: MERGE_SYSTEM,
          messages: [{ role: "user", content: judgePrompt(batch) }],
          maxTokens: 16000,
        },
        MergeJudgement,
      );
      for (const { item, candidates } of batch) {
        const decision = decisions.find((d) => d.itemId === item.id);
        const survivor = candidates.find((c) => c.id === decision?.sameAs);
        if (decision && survivor) {
          merges.push(record(item, survivor, "llm-judge", decision.reason));
        } else {
          kept.push(item);
        }
      }
    }

    // Keep the lecture's original order.
    const keptIds = new Set(kept.map((k) => k.id));
    const ordered = lecture.items.filter((it) => keptIds.has(it.id));
    pool.push(...ordered);
    result.push({
      fileName: lecture.fileName,
      items: ordered,
      ungrounded: lecture.ungrounded?.filter((id) => keptIds.has(id)),
    });
  }
  return { lectures: result, merges, judged };
}

function sameRecall(a: Item, b: Item) {
  return (
    a.recall?.kind === b.recall?.kind &&
    a.recall?.cue === b.recall?.cue &&
    a.recall?.answer === b.recall?.answer
  );
}

/** Points links at the surviving items, dropping any that became self-links. */
export function rewireEdges(edges: Edge[], merges: MergeRecord[]): Edge[] {
  const survivor = new Map(merges.map((m) => [m.mergedId, m.survivorId]));
  return edges
    .map((e) => ({ ...e, from: survivor.get(e.from) ?? e.from, to: survivor.get(e.to) ?? e.to }))
    .filter((e) => e.from !== e.to);
}

/** Undoes one merge: the duplicate comes back as its own item (ADR-0018). */
export function undoMerge(items: Item[], merge: MergeRecord): Item[] {
  return items.some((i) => i.id === merge.mergedId) ? items : [...items, merge.merged];
}

/** Labels compared as words, ignoring case, punctuation and ligatures. */
export function labelKey(label: string): string {
  return label
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "in",
  "of",
  "on",
  "the",
  "to",
  "with",
]);

/** Share of content words two labels have in common (Jaccard), from 0 to 1. */
export function labelSimilarity(a: string, b: string): number {
  const words = (s: string) =>
    new Set(
      labelKey(s)
        .split(" ")
        .filter((w) => w && !STOPWORDS.has(w)),
    );
  const x = words(a);
  const y = words(b);
  if (x.size === 0 || y.size === 0) return 0;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared);
}

/** True when two labels carry different numbers, such as "Lecture 3 model" and "Lecture 4 model". */
export function numbersDiffer(a: string, b: string): boolean {
  const numbers = (s: string) => (labelKey(s).match(/\d+/g) ?? []).sort().join(",");
  return numbers(a) !== numbers(b);
}

function record(
  merged: Item,
  survivor: Item,
  pass: MergeRecord["pass"],
  reason: string,
): MergeRecord {
  return { mergedId: merged.id, survivorId: survivor.id, pass, reason, merged };
}

function judgePrompt(batch: { item: Item; candidates: Item[] }[]): string {
  const describe = (i: Item) =>
    `${i.id} | ${i.label} | subtopic: ${i.subtopic ?? ""} | question: ${i.exampleQuestion ?? ""}`;
  return batch
    .map(
      ({ item, candidates }) =>
        `New item: ${describe(item)}\nCandidates:\n${candidates.map((c) => `- ${describe(c)}`).join("\n")}`,
    )
    .join("\n\n");
}

async function embedAll(
  embedder: Embedder,
  lectures: LectureItemSet[],
): Promise<Map<string, number[]>> {
  const items = lectures.flatMap((l) => l.items);
  const texts = items.map((i) => `${i.label}. ${i.subtopic ?? ""}. ${i.exampleQuestion ?? ""}`);
  const vectors = await embedder.embed(texts);
  return new Map(items.map((item, i) => [item.id, vectors[i]!]));
}

function nearest(vectors: Map<string, number[]>, item: Item, pool: Item[], k: number): Item[] {
  const v = vectors.get(item.id);
  if (!v || k === 0) return [];
  return pool
    .map((p) => ({ p, score: cosine(v, vectors.get(p.id) ?? []) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => x.p);
}

function cosine(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return -1;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return dot / Math.sqrt(na * nb);
}

function unique(items: Item[]): Item[] {
  return [...new Map(items.map((i) => [i.id, i])).values()];
}
