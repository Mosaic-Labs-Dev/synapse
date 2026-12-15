import type { Ability } from "../learner/types.js";
import type { Question } from "../queue/types.js";
import { NotImplementedError } from "../not-implemented.js";
import type { Tunables } from "../tunables/tunables.js";

/**
 * Updates the ability estimate and uncertainty for one item after a marked
 * answer (ADR-0010, ADR-0011). `score` is the share of the item's marks earned,
 * from 0 to 1.
 *
 * TODO(#6): choose the update rule (ADR-0011's open question), apply the
 * guessing floor per format (A1), and add the topic layer (B2).
 */
export function updateAbility(
  _prior: Ability,
  _question: Question,
  _score: number,
  _tunables: Tunables,
): Ability {
  throw new NotImplementedError("IRT ability update", 6);
}
