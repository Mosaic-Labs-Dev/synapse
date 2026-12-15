// Spike (#55): would embeddings help beyond merging? Measures how often the
// right answer is among an item's nearest neighbours by embedding:
// - links: is the prerequisite among the nearest items to the item that needs it?
// - past papers: are a part's primary items among the nearest items to the part?
// If recall is high at a small k, a shortlist could replace sending every item
// to the LLM.
//
//   npm run extract:embedding-check -- <merged-items.json> <links.json> <papers.json>

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Edge, LectureItemSet, PaperResult } from "@synapse/core";
import { embedderFromEnv } from "../embedder-openai.js";

const [itemsPath, linksPath, papersPath] = process.argv.slice(2);
if (!itemsPath || !linksPath || !papersPath) {
  console.error(
    "Usage: npm run extract:embedding-check -- <merged-items.json> <links.json> <papers.json>",
  );
  process.exit(1);
}
const embedder = embedderFromEnv();
if (!embedder) {
  console.error("OPENAI_API_KEY is not set. See .env.example.");
  process.exit(1);
}

const lectures = JSON.parse(await readFile(resolve(itemsPath), "utf8")) as LectureItemSet[];
const items = lectures.flatMap((l) => l.items);
const { edges } = JSON.parse(await readFile(resolve(linksPath), "utf8")) as { edges: Edge[] };
const papers = JSON.parse(await readFile(resolve(papersPath), "utf8")) as PaperResult[];

const withQuestion = await embedder.embed(
  items.map((i) => `${i.label}. ${i.subtopic ?? ""}. ${i.exampleQuestion ?? ""}`),
);
const labelOnly = await embedder.embed(items.map((i) => `${i.label}. ${i.subtopic ?? ""}`));
const parts = papers.flatMap((p) => p.parts.map((part) => ({ paper: p, part })));
const partVectors = await embedder.embed(parts.map((p) => p.part.text));
const index = new Map(items.map((item, i) => [item.id, i]));
const ks = [10, 25, 50];

/** Rank (1 = nearest) of `target` among all items except `exclude`, by cosine to `query`. */
function rank(query: number[], vectors: number[][], target: number, exclude = -1): number {
  const t = cosine(query, vectors[target]!);
  let better = 0;
  vectors.forEach((v, i) => {
    if (i !== target && i !== exclude && cosine(query, v) > t) better++;
  });
  return better + 1;
}

function report(name: string, ranks: number[]): void {
  const sorted = [...ranks].sort((a, b) => a - b);
  const recall = ks.map(
    (k) => `top ${k}: ${pct(ranks.filter((r) => r <= k).length / ranks.length)}`,
  );
  console.log(
    `${name} (${ranks.length}): ${recall.join(", ")}; median rank ${sorted[Math.floor(sorted.length / 2)]} of ${items.length}`,
  );
}

for (const [name, vectors] of [
  ["with example question", withQuestion],
  ["label and subtopic only", labelOnly],
] as const) {
  console.log(`\nItem text: ${name}`);
  report(
    "  Links: prerequisite near the item that needs it",
    edges.map((e) =>
      rank(vectors[index.get(e.to)!]!, vectors, index.get(e.from)!, index.get(e.to)!),
    ),
  );
  report(
    "  Papers: primary item near the part",
    parts.flatMap(({ paper, part }, p) =>
      (paper.tags.find((t) => t.partId === part.id)?.primary ?? [])
        .filter((id) => index.has(id))
        .map((id) => rank(partVectors[p]!, vectors, index.get(id)!)),
    ),
  );
}

function cosine(a: number[], b: number[]): number {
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

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
