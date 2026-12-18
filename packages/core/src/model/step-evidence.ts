// Per-step retrieval evidence (ADR-0159, #244). A question can test several
// topics, one per marked step. Each step carries its own verdict, so a wrong
// step lowers confidence in its own topic only. No value here is a tuned
// number: the rules only choose which existing update applies to a step.

import { z } from "zod";
import { gradeReview, type DeferralReason, type ReviewEvidence } from "./review-grade.js";

/** Bump when the mapping from stored evidence to an update changes. */
export const STEP_RULE_VERSION = "adr-0159/1";

/**
 * What a step shows about retrieval. `slip`: the learner knew it and made an
 * error (an arithmetic slip). `unknown` is not a negative observation.
 */
export const RETRIEVAL_VERDICTS = ["recalled", "slip", "recall-failure", "unknown"] as const;
export const RetrievalVerdict = z.enum(RETRIEVAL_VERDICTS);
export type RetrievalVerdict = z.infer<typeof RetrievalVerdict>;

export const HelpOrigin = z.enum(["hint", "lesson"]);
/**
 * Who or what raised a guess flag. `answer` is the answer-level flag copied to
 * a step that had none of its own. A rapid-guess threshold is #168's.
 */
export const GuessOrigin = z.enum(["learner", "marker", "response-time", "answer"]);

/** Evidence for one marked step, as supplied when the attempt is stored. */
export const StepEvidenceInput = z
  .strictObject({
    rubricPartId: z.string(),
    verdict: RetrievalVerdict,
    source: z.enum(["marker", "code"]).default("marker"),
    /** Help (a hint or lesson) came before this step. Absent: not known. */
    helped: z.boolean().optional(),
    helpOrigin: HelpOrigin.optional(),
    /** The step was a guess. Absent: not known. */
    guessed: z.boolean().optional(),
    guessOrigin: GuessOrigin.optional(),
    /** The earlier step whose wrong value this step used correctly. */
    carriedFromRubricPartId: z.string().optional(),
  })
  .refine((e) => e.helpOrigin === undefined || e.helped === true, "A help origin needs helped")
  .refine((e) => (e.guessed === undefined) === (e.guessOrigin === undefined), {
    message: "A guess signal and its origin go together",
  })
  .refine(
    (e) =>
      e.carriedFromRubricPartId === undefined ||
      (e.verdict === "recalled" && e.carriedFromRubricPartId !== e.rubricPartId),
    "A followed-through step is recalled and follows a different step",
  );
export type StepEvidenceInput = z.input<typeof StepEvidenceInput>;

/** A stored step, as read back. Legacy answers have none. */
export interface StepEvidence {
  rubricPartId: string;
  itemId: string;
  verdict: RetrievalVerdict;
  source: "marker" | "code";
  helped: boolean | null;
  helpOrigin: "hint" | "lesson" | null;
  guessed: boolean | null;
  guessOrigin: "learner" | "marker" | "response-time" | "answer" | null;
  carriedFromRubricPartId: string | null;
  /** Why the review grade was withheld when this step was stored. A contest is read live. */
  deferralReason: DeferralReason | null;
  ruleVersion: string;
}

type Graded = Pick<StepEvidence, "verdict" | "helped" | "guessed" | "carriedFromRubricPartId">;

/**
 * The input the review grade (ADR-0077) reads for a step. Unknown stays
 * absent, so it is deferred rather than read as a failure. A missing help or
 * guess flag stays absent too.
 */
export function reviewEvidenceOf(step: Graded | undefined, contested = false): ReviewEvidence {
  const evidence: ReviewEvidence = {};
  if (step) {
    if (step.verdict === "recalled") evidence.retrieval = "recalled";
    else if (step.verdict === "recall-failure") evidence.retrieval = "failed";
    else if (step.verdict === "slip") evidence.retrieval = "slipped";
    if (step.helped !== null && step.helped !== undefined) evidence.helped = step.helped;
    if (step.guessed !== null && step.guessed !== undefined) evidence.guessed = step.guessed;
    if (step.carriedFromRubricPartId) evidence.followedThrough = true;
  }
  if (contested) evidence.contested = true;
  return evidence;
}

/** Why a step's review is withheld at write time, or null when it is graded. */
export function deferralOf(step: Graded): DeferralReason | null {
  return gradeReview(reviewEvidenceOf(step)).deferred ?? null;
}

/**
 * Whether a step is reported as done correctly with an earlier wrong value.
 * Only a report: the step's mark is never rewritten by a verdict. A marker
 * that finds the step right marks it in full (ADR-0159).
 */
export function isFollowedThrough(evidence: ReviewEvidence | undefined): boolean {
  return evidence?.followedThrough === true && evidence.retrieval === "recalled";
}

/**
 * Checks the links between the steps of one answer: a followed-through step
 * must name an earlier step of the answer (steps are given in rubric order)
 * whose verdict is a slip or a recall failure. Returns a message for the
 * first fault, or undefined.
 */
export function followThroughFault(
  steps: readonly { id: string; verdict: RetrievalVerdict; carriedFrom?: string | undefined }[],
): string | undefined {
  const position = new Map(steps.map((s, index) => [s.id, index]));
  for (const [index, step] of steps.entries()) {
    if (step.carriedFrom === undefined) continue;
    const at = position.get(step.carriedFrom);
    const origin = at === undefined ? undefined : steps[at]!.verdict;
    if (origin !== "slip" && origin !== "recall-failure")
      return "A followed-through step must follow a step that was a slip or a recall failure";
    if (at! >= index) return "A followed-through step must follow an earlier step";
  }
  return undefined;
}
