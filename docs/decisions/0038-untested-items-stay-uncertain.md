# ADR-0038: Untested items stay uncertain until they are asked about

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Answers nudge neighbouring items through prerequisite links and the topic layer ([ADR-0010](0010-student-model-irt.md), [ADR-0024](0024-local-background-propagation.md)). That could make an item look known without ever being tested. With fine-grained items ([ADR-0009](0009-map-prerequisite-web.md)) there will be a lot to cover.

## Decision

- Nudges from neighbouring items only set a **starting guess**. An item we haven't tested **stays uncertain** until it is actually asked about ([ADR-0011](0011-uncertainty-tracking.md)).
- **Coverage comes from the selector, not a separate rule.** An uncertain item that carries marks is worth testing, so the selector gets to untested items on its own.
- **A question can cover several items** where that helps ([ADR-0027](0027-generate-questions-from-chosen-items.md)).

## Alternatives considered

- **Trust inferred estimates:** fewer questions, but a student could reach the exam with items never checked.
- **A separate rule that every item must be tested:** duplicates what the uncertainty term already does.

## Consequences

- Relies on uncertainty being tracked properly; see [ADR-0011](0011-uncertainty-tracking.md).

## Sources

- Team judgement, no source.
