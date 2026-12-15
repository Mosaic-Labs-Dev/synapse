# ADR-0015: Optional one-tap "I'm guessing" toggle

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0014](0014-confidence-signals.md) drops the confidence question after every answer and reads guesses from timing. Timing can't catch a slow guess.

## Decision (proposed)

Offer an **optional** one-tap toggle the student can press when they know they are guessing. It is never required. A flagged correct answer counts for little, as with a rapid guess.

## Alternatives considered

- **No toggle:** simplest; slow guesses go undetected.
- **Mandatory confidence rating:** rejected in [ADR-0014](0014-confidence-signals.md).

## Consequences

- One more control in the widget.
- Some students will never use it, so the model can't depend on it.

## Sources

- Team judgement, no source. Whether students use such a toggle honestly is **unverified**.
