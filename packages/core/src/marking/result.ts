import { z } from "zod";
import { ItemId } from "../map/types.js";
import { RetrievalVerdict } from "../model/step-evidence.js";
import { Question } from "../queue/types.js";

const fraction = z.number().min(0).max(1);
const text = z.string().regex(/\S/, "Expected non-blank text");

const ItemMark = z
  .strictObject({
    itemId: ItemId,
    /** Share of this part's available marks earned, as consumed by updateAbility. */
    score: fraction,
    /** The marker's confidence in its judgement. Calibration is still open (#255). */
    markingConfidence: fraction,
    /** A short verdict is sufficient for a programmatic marker (ADR-0074). */
    feedback: text,
    misconception: text.nullish(),
    /**
     * What this step shows about retrieval (ADR-0159). Absent reads as unknown.
     * `slip`: knew it and made an error. Never inferred from the feedback text.
     */
    retrieval: RetrievalVerdict.nullish(),
    /**
     * The item of an earlier step whose wrong value this step used correctly.
     * Set only when this step is right given that value (ADR-0159).
     */
    carriedFrom: ItemId.nullish(),
  })
  .transform(({ misconception, retrieval, carriedFrom, ...mark }) => ({
    ...mark,
    // Model replies may use null for no diagnosis. Keep one representation in core.
    ...(misconception == null ? {} : { misconception }),
    ...(retrieval == null ? {} : { retrieval }),
    ...(carriedFrom == null ? {} : { carriedFrom }),
  }));

// A full question can have cross-field refinements that cannot be projected with pick().
const MarkingContext = z.object({
  itemIds: Question.shape.itemIds,
  rubric: Question.shape.rubric,
});

/**
 * Bind the result to the question before asking a marker for scores (ADR-0039).
 * A faulty rubric fails here. An invalid reply fails at parse time, so completeJson
 * can ask for a correction. Match by item ID, regardless of part order.
 */
export function markingResultSchema(question: Pick<Question, "itemIds" | "rubric">) {
  const { itemIds, rubric } = MarkingContext.parse(question);
  const expected = new Set(itemIds);

  function coversItemsOnce(parts: { itemId: string }[]) {
    const remaining = new Set(expected);
    return parts.every(({ itemId }) => remaining.delete(itemId)) && remaining.size === 0;
  }

  if (
    expected.size !== itemIds.length ||
    itemIds.some((id) => !id.trim()) ||
    !coversItemsOnce(rubric)
  ) {
    throw new Error("Expected distinct question items and one rubric part per item");
  }

  // A followed-through step is right given an earlier wrong value. It must say
  // so with a recalled verdict and a full mark (a verdict never rewrites a
  // mark), and the step it follows must come earlier in the rubric and be a
  // slip or a recall failure, so only that step is faulty (ADR-0159).
  const order = new Map(rubric.map((part, index) => [part.itemId, index]));
  function followsFaultyStep(parts: z.infer<typeof ItemMark>[]) {
    const verdicts = new Map(parts.map((p) => [p.itemId, p.retrieval]));
    return parts.every(({ itemId, retrieval, score, carriedFrom }) => {
      if (carriedFrom === undefined) return true;
      const origin = verdicts.get(carriedFrom);
      return (
        retrieval === "recalled" &&
        score === 1 &&
        carriedFrom !== itemId &&
        order.get(carriedFrom)! < order.get(itemId)! &&
        (origin === "slip" || origin === "recall-failure")
      );
    });
  }

  return z.strictObject({
    parts: z
      .array(ItemMark)
      .refine(coversItemsOnce, "Expected one mark per rubric item")
      .refine(
        followsFaultyStep,
        "A carriedFrom step must be recalled with a full mark and name an earlier item that is a slip or recall-failure",
      ),
  });
}

export type MarkingResult = z.infer<ReturnType<typeof markingResultSchema>>;
