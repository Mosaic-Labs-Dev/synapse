// Extraction step 6: past papers (ADR-0050).
//
// 1. The LLM splits a paper into sections, questions and parts, and reads the
//    marks: the share of the paper each question is worth when answered, and
//    any marks printed on its parts. Code validates the structure.
// 2. The LLM tags each part with the items it needs, marking the primary ones
//    (the items the part mainly tests). There is no cap on tags (C9). Unknown
//    item IDs are rejected; parts with no item are flagged as gaps (A6).
// 3. Code gives each part's share of the paper to its primary items, split
//    equally (C36, #27). Other tagged items get nothing directly: they earn
//    value as prerequisites.

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/llm.js";
import type { Item } from "../map/types.js";
import type { UploadedDocument } from "./document.js";

const Structure = z.object({
  sections: z.array(
    z.object({
      name: z.string(),
      /** How many questions the student must answer from this section, or null for all. */
      choose: z.number().int().positive().nullable(),
      questionNumbers: z.array(z.string()).min(1),
    }),
  ),
  questions: z
    .array(
      z.object({
        number: z.string().min(1),
        /** Share of the whole paper this question is worth when answered, from 0 to 1. */
        share: z.number().min(0).max(1),
        parts: z
          .array(
            z.object({
              /** Part label such as "a" or "b(ii)", or "" when the question has no parts. */
              label: z.string(),
              /** The part's text, shortened to its key ask. */
              text: z.string().min(1),
              /** Marks printed on the part, or null if none are printed. */
              marks: z.number().nonnegative().nullable(),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});
type Structure = z.infer<typeof Structure>;

export interface PaperPart {
  /** Such as "Q3(b)". */
  id: string;
  question: string;
  label: string;
  text: string;
  /** Share of the whole paper this part is worth, when its question is answered. */
  share: number;
}

export interface PaperSection {
  name: string;
  choose: number | null;
  questionNumbers: string[];
}

export interface PartTags {
  partId: string;
  primary: string[];
  secondary: string[];
}

export interface PaperResult {
  fileName: string;
  year: number | null;
  sections: PaperSection[];
  parts: PaperPart[];
  tags: PartTags[];
  /** Parts with no primary item (A6): a gap in the map, or a topic not yet extracted. */
  unmapped: string[];
  /** Tags naming items that don't exist; dropped. */
  rejectedTags: { partId: string; itemId: string }[];
  /** Each primary item's share of this paper (C36). */
  itemShares: Record<string, number>;
}

const STRUCTURE_SYSTEM = `You read a past exam paper and describe its structure.
List its sections (with how many questions the student must answer from each, or null for all),
then every question with its parts. For each question give "share": the fraction of the whole paper
it is worth when answered, from the rubric (for example "answer 4 questions, equally weighted" gives
0.25 each; "answer all, equal marks" over 4 questions also gives 0.25). For each part, give its label,
a short version of what it asks, and the marks printed on it, or null if none are printed.
List only the lowest level of parts: if part (c) has sub-parts (i), (ii), list "c(i)" and "c(ii)",
not "c" as well. Give labels without brackets, such as "a" or "c(ii)".
Reply with only a JSON object:
{"sections": [{"name": string, "choose": number or null, "questionNumbers": [string]}],
 "questions": [{"number": string, "share": number, "parts": [{"label": string, "text": string, "marks": number or null}]}]}`;

const Tagging = z.object({
  parts: z.array(
    z.object({
      partId: z.string(),
      primary: z.array(z.string()),
      secondary: z.array(z.string()),
    }),
  ),
});

const TAG_SYSTEM = `You tag exam question parts with the course items they need.
For each part, list the item IDs it mainly tests as "primary", and other items a student also needs
as "secondary". Use only the item IDs given. If no item fits a part, give empty lists: do not stretch.
Reply with only a JSON object:
{"parts": [{"partId": string, "primary": [item ids], "secondary": [item ids]}]}`;

/** Splits a paper into parts with shares of the paper. Exported for testing. */
export function partsFrom(structure: Structure): PaperPart[] {
  return structure.questions.flatMap((q) => {
    // A label the model wrapped in brackets, such as "(a)", becomes "a".
    const clean = (label: string) => label.trim().replace(/^\((.*)\)$/, "$1");
    const printed = q.parts.map((p) => p.marks);
    const allPrinted = printed.every((m): m is number => m !== null);
    const total = allPrinted ? printed.reduce((a, b) => a + b, 0) : 0;
    return q.parts.map((p) => ({
      // "c(ii)" becomes "Q1(c)(ii)".
      id: `Q${q.number}${clean(p.label)
        .split(/[()]/)
        .filter(Boolean)
        .map((piece) => `(${piece})`)
        .join("")}`,
      question: q.number,
      label: clean(p.label),
      text: p.text,
      // Printed marks split the question's share; with none printed, parts share it equally.
      share: allPrinted && total > 0 ? (q.share * p.marks!) / total : q.share / q.parts.length,
    }));
  });
}

/** Equivalent rows agree regardless of list order. A conflicting assignment
 * leaves the part unmapped rather than letting response order decide credit. */
export function tagsForPart(partId: string, tags: PartTags[]): PartTags {
  const [first, ...others] = tags
    .filter((row) => row.partId === partId)
    .map((row) => {
      const primary = new Set(row.primary);
      return {
        partId,
        primary: [...primary],
        secondary: [...new Set(row.secondary)].filter((id) => !primary.has(id)),
      };
    });
  const same = (a: string[], b: string[]) =>
    a.length === b.length && a.every((id) => b.includes(id));
  if (
    first &&
    others.every((row) => same(row.primary, first.primary) && same(row.secondary, first.secondary))
  ) {
    return first;
  }
  return { partId, primary: [], secondary: [] };
}

/** Gives each part's share to its primary items, split equally (C36). Exported for testing. */
export function itemSharesFrom(parts: PaperPart[], tags: PartTags[]): Record<string, number> {
  // An item ID can be any nonempty string, including "constructor" and "__proto__".
  const shares: Record<string, number> = Object.create(null);
  for (const part of parts) {
    const { primary } = tagsForPart(part.id, tags);
    for (const id of primary) shares[id] = (shares[id] ?? 0) + part.share / primary.length;
  }
  return shares;
}

/** Reads one past paper, tags its parts with items and computes item shares. */
export async function readPastPaper(
  llm: LlmClient,
  paper: UploadedDocument,
  year: number | null,
  items: Item[],
): Promise<PaperResult> {
  const text = paper.pages.map((page, i) => `--- page ${i + 1} ---\n${page}`).join("\n");
  const structure = await completeJson(
    llm,
    { system: STRUCTURE_SYSTEM, messages: [{ role: "user", content: text }], maxTokens: 16000 },
    Structure,
  );
  const parts = partsFrom(structure);

  const itemList = items.map((i) => `${i.id} | ${i.label} | ${i.subtopic ?? ""}`).join("\n");
  const partList = parts.map((p) => `${p.id}: ${p.text}`).join("\n");
  const tagging = await completeJson(
    llm,
    {
      system: TAG_SYSTEM,
      messages: [{ role: "user", content: `Items:\n${itemList}\n\nParts:\n${partList}` }],
      maxTokens: 32000,
    },
    Tagging,
  );

  const known = new Set(items.map((i) => i.id));
  const rejectedTags: PaperResult["rejectedTags"] = [];
  const keep = (partId: string, ids: string[]) =>
    [...new Set(ids)].filter((id) => {
      if (known.has(id)) return true;
      rejectedTags.push({ partId, itemId: id });
      return false;
    });
  // Check every supplied row before resolving duplicates so a valid first
  // assignment cannot hide rejected IDs in a later one.
  const supplied = new Set(parts.map((part) => part.id));
  const rows = tagging.parts
    .filter((t) => supplied.has(t.partId))
    .map((t) => ({
      partId: t.partId,
      primary: keep(t.partId, t.primary),
      secondary: keep(t.partId, t.secondary),
    }));
  const tags = parts.map((part) => tagsForPart(part.id, rows));

  return {
    fileName: paper.name,
    year,
    sections: structure.sections,
    parts,
    tags,
    unmapped: tags.filter((t) => t.primary.length === 0).map((t) => t.partId),
    rejectedTags,
    itemShares: itemSharesFrom(parts, tags),
  };
}
