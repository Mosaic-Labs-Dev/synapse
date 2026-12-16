// The Map: a prerequisite web of testable items (ADR-0009).
//
// Shapes are defined as zod schemas so the same definition gives us both the
// TypeScript type and a runtime check when data is read back from storage.

import { z } from "zod";
import { PaperStyle } from "../extraction/past-papers.js";
import { Recall } from "../recall.js";

/** Stable ID of an item. IDs never change once created (ADR-0008). */
export const ItemId = z.string().min(1);
export type ItemId = z.infer<typeof ItemId>;

/**
 * Where an item came from: the file and the pages it was extracted from
 * (ADR-0050 step 2).
 */
export const SourcePointer = z.object({
  fileName: z.string().min(1),
  /** Page numbers, counting from 1. */
  pages: z.array(z.number().int().positive()).min(1),
});
export type SourcePointer = z.infer<typeof SourcePointer>;

/** One testable item in the map. */
export const Item = z.object({
  id: ItemId,
  /** Short human-readable name, such as "Marginal product of labour". */
  label: z.string().min(1),
  // No item type (fact, method or application): ADR-0050 step 2 replaces that
  // part of ADR-0009, since the selector picks the question format.
  /** Optional, page-checked target for a recall exercise. Other formats remain available. */
  recall: Recall.optional().catch(undefined),
  /** Topic the item belongs to, used by the IRT topic layer (ADR-0010). */
  topicId: z.string().optional(),
  /** Group names from broad to specific, excluding the item's own label. */
  topicPath: z.array(z.string().trim().min(1)).min(1).optional(),
  /** Form cues from uploaded past-paper questions mapped to this item. */
  paperStyle: z.array(PaperStyle).optional(),
  /**
   * The named idea the item is part of, such as "the discrimination coefficient".
   * Items are atomic; a subtopic groups the items that test different parts of
   * one idea (ADR-0050 step 2).
   */
  subtopic: z.string().optional(),
  /** The passage in the student's upload the item was extracted from. */
  sourceQuote: z.string().optional(),
  /** A page-checked description of a relevant visual, possibly model-transcribed. */
  visualQuote: z.string().optional(),
  /** The file and pages the item was extracted from. */
  source: SourcePointer.optional(),
  /** One question that tests only this item; enforces the granularity rule (ADR-0009). */
  exampleQuestion: z.string().optional(),
});
export type Item = z.infer<typeof Item>;

/**
 * Whether a prerequisite link was stated in the source or inferred by the model.
 * Inferred is the default and is not penalised; stated links get a boost (ADR-0017).
 */
export const EdgeSource = z.enum(["stated", "inferred"]);
export type EdgeSource = z.infer<typeof EdgeSource>;

/** A direct prerequisite: you need `from` to do `to` (ADR-0009). */
export const Edge = z.object({
  from: ItemId,
  to: ItemId,
  /** How sure we are the link is real, from 0 to 1. */
  confidence: z.number().min(0).max(1),
  source: EdgeSource,
  /**
   * Edges into the same `to` item that share an `anyOfGroup` are alternatives:
   * the student needs one of them, not all (the "either-or groups" in ADR-0009).
   * Edges without a group are all required.
   */
  anyOfGroup: z.string().optional(),
  /** The model was unsure about this link: kept, but flagged for review. */
  ambiguous: z.boolean().optional(),
});
export type Edge = z.infer<typeof Edge>;

/**
 * Items that need each other, so have no order between them. They stay
 * separate and are tracked separately, but are introduced side by side
 * (ADR-0050 step 5). This is not a prerequisite link.
 */
export const LearnTogether = z.object({
  itemIds: z.array(ItemId).min(2),
});
export type LearnTogether = z.infer<typeof LearnTogether>;

/** The whole map for one student. */
export const CourseMap = z.object({
  items: z.array(Item),
  edges: z.array(Edge),
  learnTogether: z.array(LearnTogether).default([]),
});
export type CourseMap = z.infer<typeof CourseMap>;

export function emptyMap(): CourseMap {
  return { items: [], edges: [], learnTogether: [] };
}
