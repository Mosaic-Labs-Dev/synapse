// Reviewing a saved course after it is built (#539, ADR-0151): the parts whose
// topic the model guessed, and the timed-conditions choice for each past paper
// (ADR-0044). The chat build has no review step during extraction, so the
// learner answers these afterwards. Works on the saved record's raw JSON and
// keeps every field it does not change.

import { z } from "zod";
import {
  applyGuessAnswers,
  guessedTags,
  type GuessAnswer,
  type GuessedTag,
} from "../extraction/past-papers.js";

const SavedRecord = z.looseObject({
  map: z.looseObject({
    items: z.array(z.looseObject({ id: z.string(), label: z.string() })),
  }),
  extraction: z
    .looseObject({
      files: z.array(
        z.looseObject({
          fileName: z.string(),
          kind: z.string(),
          year: z.number().nullable().optional(),
          reservation: z.enum(["timed", "practice"]).nullable().optional(),
        }),
      ),
      papers: z.array(
        z.looseObject({
          fileName: z.string(),
          parts: z.array(z.looseObject({ id: z.string(), text: z.string(), share: z.number() })),
          tags: z.array(
            z.looseObject({
              partId: z.string(),
              primary: z.array(z.string()),
              secondary: z.array(z.string()),
              guessed: z.boolean().optional(),
            }),
          ),
          unmapped: z.array(z.string()),
          itemShares: z.record(z.string(), z.number()),
        }),
      ),
    })
    .optional(),
});

export type Reservation = "timed" | "practice";

export interface CourseReview {
  guesses: GuessedTag[];
  items: { id: string; label: string }[];
  /** Each past paper and its timed-conditions choice, or null when not chosen yet. */
  papers: { fileName: string; year: number | null; reservation: Reservation | null }[];
}

export interface CourseReviewAnswers {
  tags?: GuessAnswer[];
  reservations?: { fileName: string; reservation: Reservation }[];
}

/** What is left to review in a saved record, or null if it holds no course. */
export function courseReview(raw: unknown): CourseReview | null {
  const record = SavedRecord.safeParse(raw);
  if (!record.success) return null;
  const { map, extraction } = record.data;
  return {
    guesses: guessedTags(extraction?.papers ?? []),
    items: map.items.map(({ id, label }) => ({ id, label })),
    papers: (extraction?.files ?? [])
      .filter((f) => f.kind === "past-paper")
      .map((f) => ({
        fileName: f.fileName,
        year: f.year ?? null,
        reservation: f.reservation ?? null,
      })),
  };
}

/**
 * Applies the learner's answers to a copy of the saved record. Returns the
 * updated record, or null and changes nothing when an answer does not match
 * a guessed part, an item, or a past paper.
 */
export function applyCourseReview(raw: unknown, answers: CourseReviewAnswers): unknown {
  if (!SavedRecord.safeParse(raw).data?.extraction) return null;
  // Edit a copy of the original, so fields the schema does not name survive.
  const record = structuredClone(raw) as z.infer<typeof SavedRecord>;
  const { papers, files } = record.extraction!;
  const known = new Set(record.map.items.map((i) => i.id));
  if (answers.tags?.length && !applyGuessAnswers(papers, answers.tags, known)) return null;
  for (const { fileName, reservation } of answers.reservations ?? []) {
    const file = files.find((f) => f.fileName === fileName && f.kind === "past-paper");
    if (!file) return null;
    file.reservation = reservation;
  }
  return record;
}
