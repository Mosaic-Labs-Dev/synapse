import { z } from "zod";
import { ItemId } from "../map/types.js";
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
  })
  .transform(({ misconception, ...mark }) => ({
    ...mark,
    // Model replies may use null for no diagnosis. Keep one representation in core.
    ...(misconception == null ? {} : { misconception }),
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

  return z.strictObject({
    parts: z.array(ItemMark).refine(coversItemsOnce, "Expected one mark per rubric item"),
  });
}

export type MarkingResult = z.infer<ReturnType<typeof markingResultSchema>>;
