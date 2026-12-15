# ADR-0018: Merge items cautiously

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C20](../parameters.md#c20)

## Context

When a new lecture adds an item that may already exist, we must decide whether to merge it. Merging two different ideas wrongly combines the student's progress on both. Failing to merge creates a duplicate and splits their progress.

## Decision

Merge **cautiously**: only when the judge says the two items are the same ([C20](../parameters.md#c20)). Every merge is logged and can be undone.

Duplicates are the cheaper mistake. Near-duplicates usually end up linked or close together on the map anyway, so their progress still informs each other through propagation ([ADR-0024](0024-local-background-propagation.md)).

## Alternatives considered

- **Merge eagerly:** a tidier map, but wrong merges are hard to spot and corrupt the student's history.

## Consequences

- Some duplicates will remain, as separate items. A "similar to" link for them was considered and dropped for v1 ([ADR-0019](0019-similar-to-edges.md), Rejected).

## Sources

- Izgorodin (2026). Merge without measure: entity resolution and deduplication in six agent-memory systems. https://arxiv.org/abs/2612.15556 (merging on similarity alone over-merges; keep merges reversible)
- Which mistake is worse: team judgement, no source.
