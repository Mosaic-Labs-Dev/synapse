// Isomorphs of past-paper parts (#100, ADR-0044): the same structure and items
// in a new setting, so a paper saved for timed conditions stays unseen.
//
// This module drafts an isomorph from the source part's own wording and runs
// the checks against it. The tag check after generation (ADR-0027) and the
// difficulty check (C32, #401) have no method yet, and the wording check
// (C31, #400) has no validated bound, so every draft is withheld until all
// three are supplied: nothing here marks an isomorph ready on its own.

import { z } from "zod";
import type { StoredPaper, StoredPaperPart } from "../db/map-store.js";
import { completeJson } from "../llm/json.js";
import type { LlmClient, LlmRequest } from "../llm/llm.js";
import type { Item } from "../map/types.js";
import { loadPrompt, promptRef, type PromptRef } from "../prompts/prompts.js";
import type { QuestionSpec } from "../queue/types.js";
import { questionSelection } from "./short-answer.js";

// The prompt text is in packages/core/prompts/isomorph.v1.txt.
const PROMPT = loadPrompt("isomorph", 1);

/** The prompt behind an isomorph. Store it with the question (#595). */
export const ISOMORPH_PROMPTS: readonly PromptRef[] = [promptRef(PROMPT)];

export type IsomorphDraft = Extract<QuestionSpec, { answerType: "text" }>;

/** The source part an isomorph is drafted from. */
export interface IsomorphSource {
  /** The part's own wording from the paper. */
  fullText: string;
  /** Marks printed on the part, or null if none are printed. */
  marks: number | null;
}

/** A stored part as an isomorph source; null when its own wording wasn't kept. */
export function isomorphSource(part: StoredPaperPart): IsomorphSource | null {
  return part.fullText === null ? null : { fullText: part.fullText, marks: part.marks };
}

/**
 * Whether a paper's original parts may be shown in practice (ADR-0044): only
 * when the student allowed direct practice. Timed and unset papers are not.
 */
export function mayShowOriginal(paper: Pick<StoredPaper, "reservation">): boolean {
  return paper.reservation === "practice";
}

/**
 * The request and reply schema for an isomorph of `source` that tests the
 * part's primary items. The reply uses exactly those items, one rubric part
 * each (ADR-0039), with marks adding up to the printed marks when printed.
 */
export function prepareIsomorph(source: IsomorphSource, primaryItems: readonly Item[]) {
  if (source.fullText.trim() === "") throw new Error("Expected the source part's wording");
  if (source.marks !== null && !(source.marks > 0)) {
    throw new Error("Expected positive printed marks or null");
  }
  const { selected, schema } = questionSelection(primaryItems);
  const draft = schema
    .refine((q) => q.answerType === "text", "Expected a free-text question with a text answer")
    .refine(
      (q) => source.marks === null || sameTotal(q.rubric, source.marks),
      `Expected rubric marks adding up to the printed ${source.marks}`,
    ) as unknown as z.ZodType<IsomorphDraft>;
  const request: LlmRequest = {
    system: PROMPT.text,
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          part: source.fullText,
          printedMarks: source.marks,
          items: selected,
        }),
      },
    ],
  };
  return { request, schema: draft, prompts: [...ISOMORPH_PROMPTS] };
}

/** Private draft only: run checkIsomorph before showing it. */
export async function generateIsomorph(
  llm: LlmClient,
  source: IsomorphSource,
  primaryItems: readonly Item[],
): Promise<IsomorphDraft> {
  const { request, schema } = prepareIsomorph(source, primaryItems);
  return completeJson(llm, request, schema);
}

/** One of ADR-0044's checks against the original. */
export type IsomorphCheck = (draft: IsomorphDraft, source: IsomorphSource) => Promise<boolean>;

export interface IsomorphChecks {
  /**
   * The draft needs the source part's primary items and nothing else: the
   * check after generation (ADR-0027). Not built yet.
   */
  tags?: IsomorphCheck;
  /** No shared wording with the original (C31). Not built yet: see #400. */
  wording?: IsomorphCheck;
  /** Comparable demands to the original (C32). Not built yet: see #401. */
  difficulty?: IsomorphCheck;
}

export type IsomorphVerdict =
  | { status: "ready"; draft: IsomorphDraft }
  | { status: "withheld"; reasons: IsomorphWithheldReason[] };

export type IsomorphWithheldReason =
  | "tag check unavailable"
  | "tags differ from the original"
  | "wording check unavailable"
  | "wording overlaps the original"
  | "difficulty check unavailable"
  | "difficulty differs from the original";

/**
 * Runs the tag check (ADR-0027) and ADR-0044's wording and difficulty checks.
 * A missing check withholds the draft, like a failed one: unresolved cases
 * are withheld.
 */
export async function checkIsomorph(
  draft: IsomorphDraft,
  source: IsomorphSource,
  checks: IsomorphChecks,
): Promise<IsomorphVerdict> {
  const reasons: IsomorphWithheldReason[] = [];
  if (!checks.tags) reasons.push("tag check unavailable");
  else if (!(await checks.tags(draft, source))) reasons.push("tags differ from the original");
  if (!checks.wording) reasons.push("wording check unavailable");
  else if (!(await checks.wording(draft, source))) reasons.push("wording overlaps the original");
  if (!checks.difficulty) reasons.push("difficulty check unavailable");
  else if (!(await checks.difficulty(draft, source))) {
    reasons.push("difficulty differs from the original");
  }
  return reasons.length === 0 ? { status: "ready", draft } : { status: "withheld", reasons };
}

// Printed marks can be halves; compare in hundredths to avoid float drift.
function sameTotal(rubric: readonly { marks: number }[], marks: number): boolean {
  const total = rubric.reduce((sum, part) => sum + part.marks, 0);
  return Math.round(total * 100) === Math.round(marks * 100);
}
