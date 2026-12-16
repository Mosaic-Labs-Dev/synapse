import type { Ability } from "./learner/types.js";
import { STARTING_ABILITY_MEAN } from "./model/irt.js";

type Candidate = {
  item: { id: string };
  visits: number;
  lastVisit: number;
  lastScore: number | undefined;
  ability: Ability;
};

// For a normal posterior this orders the chance of being above the prior
// centre (A9) without assuming a question difficulty or a mastery threshold.
function evidence({ mean, uncertainty }: Ability) {
  const change = mean - STARTING_ABILITY_MEAN;
  // With B1 set to zero the update leaves the prior exactly unchanged.
  return change === 0 ? 0 : change / uncertainty;
}

/** Order fresh study proposals only. Scheduled cards keep their own priority. */
export function studyOrder(
  history: readonly { itemId: string; score: number }[],
  eligibleCount: number,
  ready: ReadonlySet<string>,
  deferred: ReadonlySet<string>,
) {
  const last = history.at(-1);
  const before = history.at(-2);
  const rotate =
    last && last.score < 1 && before?.itemId === last.itemId && before.score < 1
      ? last.itemId
      : undefined;

  // Readiness and weak areas are preferences. After more than a course's
  // worth of other assessments, even a cyclic dependency gets a turn.
  const waiting = (entry: Candidate) => history.length - entry.lastVisit > eligibleCount;
  return (a: Candidate, b: Candidate) =>
    Number(deferred.has(a.item.id)) - Number(deferred.has(b.item.id)) ||
    Number(a.item.id === rotate) - Number(b.item.id === rotate) ||
    Number(waiting(b)) - Number(waiting(a)) ||
    // More than one target can age into this set during a reteaching
    // pair. Serving a newly overdue prerequisite first can starve the
    // original dependent indefinitely if every recheck also fails.
    (waiting(a) && waiting(b) ? a.lastVisit - b.lastVisit : 0) ||
    Number(ready.has(b.item.id)) - Number(ready.has(a.item.id)) ||
    Number(a.lastScore === 1) - Number(b.lastScore === 1) ||
    a.visits - b.visits ||
    evidence(a.ability) - evidence(b.ability) ||
    b.ability.uncertainty - a.ability.uncertainty;
}
