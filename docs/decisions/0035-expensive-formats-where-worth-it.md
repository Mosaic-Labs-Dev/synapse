# ADR-0035: Use expensive formats only where they are worth it

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C25](../parameters.md#c25)

## Context

Even with "Full" lessons chosen ([ADR-0033](0033-onboarding-lesson-richness.md)), a video for every item would drain the student's plan and take time.

## Decision (proposed)

The selector uses expensive formats only where they are worth it: **high-mark items the student is struggling with** ([C25](../parameters.md#c25)). The cost of a format counts against it in the selector, like time does in marks per minute.

## Alternatives considered

- **Use the richest allowed format every time:** wasteful.

## Consequences

- The selector needs a cost per format.

## Sources

- Team judgement, no source.
