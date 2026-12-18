// Extraction step 6: past papers (ADR-0050).
//
// 1. The LLM splits a paper into sections, questions and parts, and reads the
//    marks: the share of the paper each question is worth when answered, and
//    any marks printed on its parts. Code validates the structure.
// 2. The LLM tags each part with the items it needs, marking the primary ones
//    (the items the part mainly tests). There is no cap on tags (C9). Unknown
//    item IDs are rejected. A part left with no primary item gets one guessed
//    item, marked as a guess for the student to review (#539). Only a part
//    whose guess also fails stays a gap (A6). Gaps never block the upload.
// 3. Code gives each part's share of the paper to its primary items, split
//    equally (C36, #27). Other tagged items get nothing directly: they earn
//    value as prerequisites.

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/llm.js";
import type { Item } from "../map/types.js";
import { imagesForPages, orderedImages, pageListing, type UploadedDocument } from "./document.js";

export const PaperStructure = z.object({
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
              /** The part's first and last words exactly as printed, to find its full
               * wording in the page text (#402). Older replies have neither. */
              starts: z.string().nullable().optional(),
              ends: z.string().nullable().optional(),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});
type Structure = z.infer<typeof PaperStructure>;

export interface PaperPart {
  /** Such as "Q3(b)". */
  id: string;
  question: string;
  label: string;
  text: string;
  /** Share of the whole paper this part is worth, when its question is answered. */
  share: number;
  /** Marks printed on the part, or null when none are printed (#402). */
  marks?: number | null;
  /**
   * The part's full wording, cut from the paper's own page text, or null when it
   * could not be found there exactly. Never a model's rewording (#402).
   */
  fullText?: string | null;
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
  /** The primary item is the model's guess for a part it first left untagged (#539). */
  guessed?: boolean;
}

export interface PaperResult {
  fileName: string;
  year: number | null;
  sections: PaperSection[];
  parts: PaperPart[];
  tags: PartTags[];
  /** Parts with no primary item, even after a guess (A6): a gap in the map. */
  unmapped: string[];
  /** Tags naming items that don't exist; dropped. */
  rejectedTags: { partId: string; itemId: string }[];
  /** Each primary item's share of this paper (C36). */
  itemShares: Record<string, number>;
}

export const PAPER_STRUCTURE_SYSTEM = `You read a past exam paper and describe its structure.
List its sections (with how many questions the student must answer from each, or null for all),
then every question with its parts. For each question give "share": the fraction of the whole paper
it is worth when answered, from the rubric (for example "answer 4 questions, equally weighted" gives
0.25 each; "answer all, equal marks" over 4 questions also gives 0.25). For each part, give its label,
a short version of what it asks, and the marks printed on it, or null if none are printed.
Also give "starts" and "ends": the first few words and the last few words of the part, copied
exactly as printed (same spelling, symbols and punctuation), or null if you cannot copy them exactly.
List only the lowest level of parts: if part (c) has sub-parts (i), (ii), list "c(i)" and "c(ii)",
not "c" as well. Give labels without brackets, such as "a" or "c(ii)".
Reply with only a JSON object:
{"sections": [{"name": string, "choose": number or null, "questionNumbers": [string]}],
 "questions": [{"number": string, "share": number, "parts": [{"label": string, "text": string, "marks": number or null, "starts": string or null, "ends": string or null}]}]}`;

export const PaperTagging = z.object({
  parts: z.array(
    z.object({
      partId: z.string(),
      primary: z.array(z.string()),
      secondary: z.array(z.string()),
    }),
  ),
});

export const PAPER_TAG_SYSTEM = `You tag exam question parts with the course items they need.
Return exactly one row per part. List the item IDs it mainly tests as "primary", and other items a student also needs
as "secondary". Use only the item IDs given. If no item fits a part, give empty lists: do not stretch.
Reply with only a JSON object:
{"parts": [{"partId": string, "primary": [item ids], "secondary": [item ids]}]}`;

export const PaperGuesses = z.object({
  parts: z.array(z.object({ partId: z.string(), itemId: z.string() })),
});

export const PAPER_GUESS_SYSTEM = `These exam question parts were left without a course item.
For each part, pick the one item it most likely tests, even if the fit is loose: the student will
check your guess. Use only the item IDs given.
Reply with only a JSON object:
{"parts": [{"partId": string, "itemId": string}]}`;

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
      marks: p.marks,
      // Printed marks split the question's share; with none printed, parts share it equally.
      share: allPrinted && total > 0 ? (q.share * p.marks!) / total : q.share / q.parts.length,
    }));
  });
}

/** Equivalent rows agree regardless of list order. A conflicting assignment
 * leaves the part without a primary so it goes through guess review (ADR-0151). */
export function tagsForPart(partId: string, tags: PartTags[]): PartTags {
  const [first, ...others] = tags
    .filter((row) => row.partId === partId)
    .map((row) => {
      const primary = new Set(row.primary);
      return {
        partId,
        ...(row.guessed ? { guessed: true } : {}),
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

/** Whitespace-collapsed text, with each character's index in the original. */
function collapsed(text: string) {
  let out = "";
  const at: number[] = [];
  let space = false;
  for (let i = 0; i < text.length; i++) {
    if (/\s/u.test(text[i]!)) {
      space = out.length > 0;
      continue;
    }
    if (space) {
      out += " ";
      at.push(i);
      space = false;
    }
    out += text[i];
    at.push(i);
  }
  return { out, at };
}

/**
 * Cuts each part's full wording from the page text, between its printed first
 * and last words (#402). Parts are found in order, each after the one before.
 * A part whose words aren't found exactly gets null: the text is never guessed
 * or taken from the model. Exported for testing.
 */
export function fullTexts(
  pageText: string,
  spans: { starts?: string | null; ends?: string | null }[],
): (string | null)[] {
  const page = collapsed(pageText);
  let cursor = 0;
  return spans.map(({ starts, ends }) => {
    const first = collapsed(starts ?? "").out;
    const last = collapsed(ends ?? "").out;
    if (!first || !last) return null;
    const start = page.out.indexOf(first, cursor);
    if (start < 0) return null;
    const end = page.out.indexOf(last, start);
    if (end < 0) return null;
    const stop = end + last.length;
    cursor = stop;
    return pageText.slice(page.at[start]!, page.at[stop - 1]! + 1);
  });
}

/** Gives each part's share to its primary items, split equally (C36). Exported for testing. */
export function itemSharesFrom<P extends Pick<PaperPart, "id" | "share">>(
  parts: P[],
  tags: PartTags[],
): Record<string, number> {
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
  // A scanned page goes as an image when the app rendered one (#44). Its
  // parts get no fullText: the wording is only ever cut from page text.
  const images = imagesForPages(
    llm,
    paper,
    paper.pages.map((_, i) => i),
  );
  const text = pageListing(paper.pages, images);
  const structure = await completeJson(
    llm,
    {
      system: PAPER_STRUCTURE_SYSTEM,
      messages: [
        {
          role: "user",
          content: text,
          ...(images.size > 0 ? { images: orderedImages(images) } : {}),
        },
      ],
      maxTokens: 16000,
    },
    PaperStructure,
  );
  // Keep the source wording next to the short ask, cut from the pages themselves.
  const wording = fullTexts(
    paper.pages.join("\n"),
    structure.questions.flatMap((q) => q.parts),
  );
  const parts = partsFrom(structure).map((part, i) => ({ ...part, fullText: wording[i] ?? null }));

  const itemList = items.map((i) => `${i.id} | ${i.label} | ${i.subtopic ?? ""}`).join("\n");
  const partList = parts.map((p) => `${p.id}: ${p.text}`).join("\n");
  const tagging = await completeJson(
    llm,
    {
      system: PAPER_TAG_SYSTEM,
      messages: [{ role: "user", content: `Items:\n${itemList}\n\nParts:\n${partList}` }],
      maxTokens: 32000,
    },
    PaperTagging,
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

  // A part with no primary item gets one guess, flagged for review (#539).
  const untagged = parts.filter((p) => tags.find((t) => t.partId === p.id)!.primary.length === 0);
  if (untagged.length > 0 && items.length > 0) {
    const guesses = await completeJson(
      llm,
      {
        system: PAPER_GUESS_SYSTEM,
        messages: [
          {
            role: "user",
            content: `Items:\n${itemList}\n\nParts:\n${untagged.map((p) => `${p.id}: ${p.text}`).join("\n")}`,
          },
        ],
        // The tagging call's budget, which already covers every part.
        maxTokens: 32000,
      },
      PaperGuesses,
    );
    for (const part of untagged) {
      // Never award marks based on response order when guesses disagree.
      const candidates = guesses.parts.filter((g) => g.partId === part.id).map((g) => g.itemId);
      const knownGuesses = keep(part.id, candidates);
      if (knownGuesses.length !== 1) continue;
      const id = knownGuesses[0]!;
      const tag = tags.find((t) => t.partId === part.id)!;
      tag.primary = [id];
      tag.secondary = tag.secondary.filter((s) => s !== id);
      tag.guessed = true;
    }
  }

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

/** A primary item the model guessed for a past-paper part, for the student to review (#539). */
export interface GuessedTag {
  fileName: string;
  partId: string;
  /** The part's short ask. */
  text: string;
  itemId: string;
}

/** The student's answer to one guess: keep or replace it with an item, or null for no item. */
export interface GuessAnswer {
  fileName: string;
  partId: string;
  itemId: string | null;
}

/** The parts of a paper these review helpers read and change. */
interface ReviewedPaper {
  fileName: string;
  parts: Pick<PaperPart, "id" | "text" | "share">[];
  tags: PartTags[];
}

/** Every part whose primary item is still the model's guess, in paper order. */

export function guessedTags(papers: ReviewedPaper[]): GuessedTag[] {
  return papers.flatMap((paper) =>
    paper.tags
      .filter((t) => t.guessed)
      .map((t) => ({
        fileName: paper.fileName,
        partId: t.partId,
        text: paper.parts.find((p) => p.id === t.partId)?.text ?? "",
        itemId: t.primary[0]!,
      })),
  );
}

/**
 * Applies the student's answers to guessed tags (#539, ADR-0151) and
 * recomputes each paper's gaps and item shares. Returns false and changes
 * nothing when an answer names a part that is not a guess, repeats a part,
 * or names an item not in `known`.
 */
export function applyGuessAnswers(
  papers: (ReviewedPaper & { unmapped: string[]; itemShares: Record<string, number> })[],
  answers: GuessAnswer[],
  known: ReadonlySet<string>,
): boolean {
  const seen = new Set<string>();
  const targets = answers.map(({ fileName, partId, itemId }) => {
    const key = JSON.stringify([fileName, partId]);
    const tag = papers
      .find((p) => p.fileName === fileName)
      ?.tags.find((t) => t.partId === partId && t.guessed);
    if (!tag || seen.has(key) || (itemId !== null && !known.has(itemId))) return null;
    seen.add(key);
    return { tag, itemId };
  });
  if (targets.some((t) => t === null)) return false;
  for (const { tag, itemId } of targets as { tag: PartTags; itemId: string | null }[]) {
    delete tag.guessed;
    tag.primary = itemId === null ? [] : [itemId];
    tag.secondary = tag.secondary.filter((s) => s !== itemId);
  }
  for (const paper of papers) {
    paper.unmapped = paper.tags.filter((t) => t.primary.length === 0).map((t) => t.partId);
    paper.itemShares = itemSharesFrom(paper.parts, paper.tags);
  }
  return true;
}
