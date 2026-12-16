// Diagnostics for simulator experiments. No placement stopping rule is set here.

/** Binary log loss in nats. Pass the forecast made before seeing this answer. */
export function answerLoss(probability: number, correct: boolean): number {
  if (!(probability >= 0 && probability <= 1)) throw new RangeError("Invalid probability");
  return correct ? -Math.log(probability) : -Math.log1p(-probability);
}

/**
 * Questions until the map's remaining variance first reaches a caller-supplied
 * fraction of its initial value. One observation after each question. A run
 * that never reaches the target is censored, even if it used the full budget.
 */
export function placementLength(remaining: readonly number[], target: number): number | null {
  if (!(target >= 0 && target < 1)) throw new RangeError("Expected a fraction in [0, 1)");
  const index = remaining.findIndex((fraction) => fraction <= target);
  return index < 0 ? null : index + 1;
}
