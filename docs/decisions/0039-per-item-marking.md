# ADR-0039: Mark each item within an answer separately

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C5](../parameters.md#c5)

## Context

A question can test several items ([ADR-0027](0027-generate-questions-from-chosen-items.md)). If a wrong answer pushed every tagged item down, we would punish items the student got right. Free-text answers show where the student went wrong.

## Decision

- **Every generated question carries a rubric with one part per item** it tests.
- Free-text answers are **marked per part**: correct parts move their items **up**, wrong parts move their items **down**. An answer never moves everything the same way.
- **Misconceptions are recorded per item** (what the student got wrong, not just that they got it wrong), and they shape the next question or explanation for that item.

## Alternatives considered

- **One mark for the whole answer:** simple, but can't tell which item failed.
- **Single-item questions only:** clean evidence, but slow coverage.

## Consequences

- Rubric writing becomes part of question generation.
- Per-part marking is an LLM judgement ([C5](../parameters.md#c5)), so it can be wrong. How much to trust it is [ADR-0043](0043-scale-updates-by-marking-confidence.md) (Proposed).

## Sources

- Tatsuoka (1983), the Q-matrix and diagnosing misconceptions from item responses. https://doi.org/10.1111/j.1745-3984.1983.tb00212.x
- Per-part updating: team judgement, no source.
