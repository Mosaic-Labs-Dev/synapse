# ADR-0041: Multi-item questions to confirm, single-item questions to diagnose

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

A question covering several items ([ADR-0027](0027-generate-questions-from-chosen-items.md)) confirms all of them at once when answered correctly. When answered wrongly, even with per-item marking ([ADR-0039](0039-per-item-marking.md)), it is harder to tell which item failed, especially for multiple choice.

## Decision (proposed)

- Use **multi-item questions** where the student **probably knows** the items, to confirm several quickly.
- Use **single-item questions to diagnose**, when an item is shaky or the student just got something wrong.

## Alternatives considered

- **Always single-item:** clean but slow.
- **Always multi-item:** fast, but weak diagnosis.

## Consequences

- The selector needs the item estimates to choose the question type.

## Sources

- Team judgement, no source.
