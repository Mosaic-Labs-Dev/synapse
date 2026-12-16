# ADR-0108: Keep ink transitions optional

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** A26 proposed

## Context

[Motion helpers](https://github.com/Mosaic-Labs-Dev/vanilla/issues/123) belong in [shared UI](0064-share-everything-thin-platform-adapters.md). In the [light theme](0100-light-theme.md), the ink can change shade as soon as the student points to a link. Keyboard focus, the next action and the content must always be available immediately.

## Proposal

Use opt-in CSS classes for ink and border colour. Apply final styles independently. Enable transitions only under `prefers-reduced-motion: no-preference`. Keep reduced motion and unknown media support static. Never wait for animation events.
