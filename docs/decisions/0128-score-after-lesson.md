# ADR-0128: Score the first answer after a lesson at the taught ability

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None (uses [B9](../parameters.md#b9), [B20](../parameters.md#b20))

## Context

An untaught item is taught first and then asked ([ADR-0065](0065-teaching-and-switching-cost-time.md)). #228 found three places where the order was wrong or unrecorded:

- The selector computed the chance of a right answer after a lesson, which drives the re-teach minutes, at the ability from before the lesson.
- The simulator's belief update scored that answer against the ability from before the lesson ([ADR-0071](0071-ability-update-moment-matching.md)), then added the lesson gain. A right answer looked more surprising than it should, so the estimate rose too far, and a wrong one fell too little.
- ADR-0065 says a question that comes with a lesson raises ability by the lesson gain "instead of" the step δ. The simulated student got both, while the selector's belief got only the lesson gain.

[B20](../parameters.md#b20) is to be fitted from how answers change after lessons. That needs the answer scored after the gain, so the two effects can be told apart.

## Decision

We will (proposed):

- Compute a lesson candidate's chance of a right answer at the taught ability, θ plus the lesson gain.
- In the belief update, add the lesson gain to the prior mean first, then score the answer against that prior. A practice question without a lesson is unchanged: it's scored first and δ is added after it.
- Follow ADR-0065 in the simulated student too: after a lesson, the lesson gain replaces δ for that question.

The production update (#165) should use the same order.

## Alternatives considered

- **Keep the order and record why:** treats the lesson and the question as one event scored before teaching. Not picked: the question is asked after the lesson, and the order biases the update and B20's fit.
- **Give the simulated student both the lesson gain and δ:** possible if practice after a lesson teaches on top of the lesson. Not picked because it contradicts the accepted ADR-0065, and the selector's model doesn't assume it. A change would need a new ADR with evidence.

## Consequences

- Lessons now look slightly cheaper to the selector, because fewer re-teach minutes are expected after them. Simulated students learn a little less from lesson questions than before, so earlier simulator results that involve lessons are not directly comparable.
- Rollback: revert the three changes in one reviewed PR (`score.ts` lesson candidates, `abilityAfterAnswer` and the truth model's lesson branch in `packages/sim/src/simulate.ts`).

## Sources

- Issue #228 and its two red-team reviews, which checked the code at `0aa43a3`.
- ADR-0065 for "instead of δ". The order itself is team judgement, no source.
