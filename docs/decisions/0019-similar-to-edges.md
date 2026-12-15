# ADR-0019: "Similar to" edges, and merging later when items behave as one

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Cautious merging ([ADR-0018](0018-merge-cautiously.md)) leaves near-duplicates. They are not prerequisites of each other, so the prerequisite web has no way to say they are close.

## Decision (proposed)

- Add a **"similar to"** edge type, set when the judge says two items are similar but not the same ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)).
- If the student's answers show two similar items **behave as one** (they are always right or wrong together), merge them later.

## Alternatives considered

- **Leave near-duplicates unlinked:** progress on one tells us nothing about the other.

## Consequences

- A second edge type the student model must handle.
- "Behave as one" needs a rule and a threshold, not yet set.

## Sources

- Team judgement, no source.
