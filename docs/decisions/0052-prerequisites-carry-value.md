# ADR-0052: Prerequisites carry value in the score, not a hard gate

- **Status:** Accepted as the first version, pending validation in the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A8](../parameters.md#a8), [C1](../parameters.md#c1), [C38](../parameters.md#c38), [C39](../parameters.md#c39)

## Context

The map is a web of prerequisites with AND/OR groups ([ADR-0009](0009-map-prerequisite-web.md)). A common way to use it is a hard gate: an item can't be asked until its prerequisites are "mastered". A gate is all or nothing. It ignores partial knowledge, needs a mastery cut-off, and never credits a prerequisite for the marks it unlocks. The scoring rule in [ADR-0051](0051-score-by-change-in-exam-day-marks.md) needs prerequisites expressed as probabilities instead.

## Decision

- **An item's exam-day chance includes its prerequisites' exam-day chances ([A8](../parameters.md#a8)).** For an AND group, multiply the prerequisites' chances. For an OR group, use 1 − the product of (1 − each chance). On the exam, an application question needs its prerequisites recalled on the same day.
- **A prerequisite gets credit for the marks it unlocks.** Its score adds w_j × the change in P_j(exam) for each item j that depends on it. For now only direct dependents count ([C38](../parameters.md#c38)).
- **No mastery gate.** An item is never blocked just because a prerequisite is below a cut-off. A low prerequisite chance already lowers the item's own score and raises the prerequisite's.
- **One guardrail.** Skip an item whose prerequisites are very unlikely to be known ([C39](../parameters.md#c39)), so the student isn't shown questions they can't start. This is a safety limit, not the main mechanism.

## Alternatives considered

- **Hard gate at a mastery cut-off:** needs a guessed cut-off, blocks items the student may partly know, and can't trade a cheap prerequisite against an expensive dependent.
- **Ignore prerequisites in the score and rely on ability nudges ([ADR-0024](0024-local-background-propagation.md)):** the nudges move estimates, but they don't make the selector see that teaching a prerequisite unlocks marks elsewhere.
- **Credit every downstream item, however far:** gives hub items huge scores from long chains of weak links. Direct dependents are the cautious start.

## Consequences

- The selector naturally teaches foundations when many marks depend on them, and skips them when they don't.
- **Risk of double counting.** [ADR-0010](0010-student-model-irt.md) already adjusts an item's starting ability by its prerequisites. Multiplying again by prerequisite chances may count the same weakness twice. The simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) must check this before the rule ships.
- The product rule assumes prerequisites are forgotten independently. That is **unverified**.

## Sources

- Doignon & Falmagne (1985). Spaces for the assessment of knowledge. *International Journal of Man-Machine Studies*, 23(2), 175–196. https://doi.org/10.1016/S0020-7373(85)80031-6 (AND/OR prerequisite structures)
- Crediting prerequisites with downstream marks follows from the objective in [ADR-0003](0003-objective-exam-marks-per-minute.md). The product and OR formulas, the one-hop limit and the guardrail are team judgement, no source.
