# ADR-0072: Working choices in the first selector code

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B3](../parameters.md#b3), [B6](../parameters.md#b6), [B7](../parameters.md#b7), [B13](../parameters.md#b13), [B14](../parameters.md#b14), [B15](../parameters.md#b15), [B16](../parameters.md#b16), [B17](../parameters.md#b17), [B18](../parameters.md#b18), [B19](../parameters.md#b19), [C37](../parameters.md#c37), [C39](../parameters.md#c39), [C59](../parameters.md#c59), [C60](../parameters.md#c60)

## Context

[ADR-0051](0051-score-by-change-in-exam-day-marks.md), [0052](0052-prerequisites-carry-value.md), [0053](0053-pick-by-sampling-uncertainty.md), [0058](0058-expected-time-per-question.md), [0065](0065-teaching-and-switching-cost-time.md) and [0066](0066-prior-learning-gain-per-format.md) are accepted as v1, pending the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)). Writing the code needed some details they leave open. This ADR records them so the simulator tests what we actually built. Each is team judgement unless a source is given.

## Decision

We will build the selector in `packages/core/src/selector/score.ts` as pure functions over plain inputs, shared by the app and the simulator, with these choices:

- **Never-taught items are always offered with a lesson** (any of the five lesson formats), followed by a worded question. Taught items are offered as questions in the five practice formats.
- **An item with no FSRS memory yet** is valued as if its memory starts now with a correct answer, both when asked and when not, so only the ability gain differs.
- **Reviews of learned items** change only the FSRS memory, as ADR-0051 says. The format then affects only time, not the gain.
- **Projection version 1 ([C37](../parameters.md#c37))** assumes every planned review succeeds, and plans an overdue item for tomorrow at the earliest, so asking now is compared with asking a day later. Before a planner exists, test the existing 0.9 assumption for hypothetical reviews. It gives one [B6 stability interval](../../packages/core/src/model/fsrs.ts) before rounding. Propose sourcing this option from C37 in `tunables.yaml` when wired. It sets no real review date or learner target ([B7](../parameters.md#b7)). Keep the simulator's due-only threshold separate. A future planner could supply feasible item dates in its place.
- **Prerequisites ([A8](../parameters.md#a8))** use the direct prerequisites' own exam-day chances (ability × recall), one level deep, consistent with [C38](../parameters.md#c38).
- **Guardrail ([C39](../parameters.md#c39))** uses the same combination with chances right now, at 0.05.
- **Map hops ([C58](../parameters.md#c58))** go through prerequisite links in either direction; "similar to" links were dropped ([ADR-0019](0019-similar-to-edges.md)).
- **Multiple choice** is assumed to have four options (guessing floor 0.25, [A1](../parameters.md#a1)) until the question exists.
- **Focus ([ADR-0060](0060-detect-fatigue-from-own-baseline.md))** enters as two multipliers the pacing code supplies: one on learning gains, one on the chance of a right answer.
- **Starting values** for the times and slopes are guesses (B3, B17, B18, B19, C59), set so the code can run; the simulator and each student's own data replace them.
- **Switches** for each rule the simulator compares: sampling or point estimates, projection version 0 or 1, prerequisite credit on or off, teaching and switching costs on or off, and per-format gains on or off.

### Pacing (`packages/core/src/selector/pacing.ts`)

- **Focus** falls as exp(−minutes ÷ τ_work) while working and recovers towards 1 as 1 − (lost) × exp(−minutes ÷ τ_rest) in a break ([B14](../parameters.md#b14), [B15](../parameters.md#b15)). Lost focus lowers the gain by its full share and the chance right by half ([B16](../parameters.md#b16)). All guesses.
- **Break or carry on** compares the learning over one default stretch ([C52](../parameters.md#c52), 25 + 5 minutes), counting the break minutes, with learning per minute proportional to the gain multiplier.
- **Expected study time** counts each day from tomorrow to the day before the exam at the usual minutes ([B13](../parameters.md#b13), 45 a day, a guess) times the ramp ([C60](../parameters.md#c60)).
- **Worth of a minute ([A7](../parameters.md#a7))** ranks each item's best candidate and takes the score where the expected minutes run out; 0 if everything fits. This ignores later reviews of the same item, a simplification.
- For now the planner predicts focus from time alone; reading it from answers ([C50](../parameters.md#c50), [C51](../parameters.md#c51)) is later work.

## Alternatives considered

- **Branching over success and failure for every planned review in version 1:** more faithful, but the number of paths doubles per review. Kept simple until the simulator shows it matters.
- **Letting a never-taught item be asked without a lesson:** ADR-0065 counts teaching time for any never-taught item, so we don't.

## Consequences

- The simulator can run every rule in ADR-0055 from one code path.
- Version 1 may undervalue early reviews, because it assumes the planned later review always succeeds. [The sensitivity study](../research/284-planned-retention.md) found both gains and losses against version 0. It cannot isolate the cause. Selection of a projection for release remains open ([review #391](https://github.com/Mosaic-Labs-Dev/vanilla/issues/391)).
- Every number here is a guess the simulator should stress.

## Sources

- [Projection study, sources and limits](../research/284-planned-retention.md). Using stability as a reference is team judgement, **unverified**.
- Other working choices are team judgement. The underlying evidence is in the ADRs linked above.
