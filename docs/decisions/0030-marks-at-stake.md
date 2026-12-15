# ADR-0030: Marks at stake: chance of appearing × marks, with a floor for every syllabus item

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** in part, [ADR-0059](0059-topic-weights-bayesian-update.md) (marks at stake become expected marks from the topic-weight model; the floor is dropped)
- **Parameters:** [C10](../parameters.md#c10)

## Context

The objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) needs the marks at stake for each item. This is an estimate, not a known value. A question that has never been asked before can still come up.

## Decision

- **Marks at stake = P(the item appears) × marks if it does**, both derived from the item weights ([ADR-0021](0021-item-weight-sources-year-aware.md)).
- **Every item on the syllabus gets a floor** on P(appears) ([C10](../parameters.md#c10)), however rarely it has come up, so a never-asked item is never worth zero.
- **Understanding is the insurance** against unseen questions. New exam questions usually combine familiar items in new ways, so items with many dependants on the map, and practice applying items together, pay off. The selector rewards what an item unlocks on the map.

## Alternatives considered

- **Weight by past frequency only:** an item never asked would never be studied.
- **Equal weights:** ignores strong evidence about what gets examined.

## Consequences

- The floor is a guess. Too high and rare items crowd out common ones; too low and surprises cost marks.

## Sources

- Team judgement, no source.
