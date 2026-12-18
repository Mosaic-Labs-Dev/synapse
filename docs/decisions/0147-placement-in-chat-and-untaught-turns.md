# ADR-0147: Run the placement test in chat, and replay untaught turns as evidence only

- **Status:** Proposed
- **Date:** 2026-12-17
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** C6 (placement length)

## Context

The placement test ([ADR-0012](0012-placement-diagnostic.md), [ADR-0057](0057-cold-start-average-wide-uncertainty.md)) is built in core but not used. The chat study loop ([ADR-0143](0143-chat-study-one-call-per-question.md)) starts every item with a lesson, and practice replay ([ADR-0142](0142-marked-practice-uses-the-selector.md)) adds the lesson gain to the first turn on every item, including imported past work ([ADR-0145](0145-import-past-marked-answers.md)), where no lesson was given.

## Decision proposed

1. Each practice turn records how it came about (migration 0019): taught in the app (no kind), `import` or `placement`.
2. Replay adds no lesson or practice gain for an `import` or `placement` turn. Its mark still updates ability and starts or reviews memory. The first taught turn on an item gets the lesson gain.
3. A new chat course opens with the placement test: before any taught turn, the brief comes from `nextPlacementItem`, is marked `placement`, and asks without a lesson. It ends after C6 answers (imported work counts), when every item has been asked, or when the learner ends it (`endPlacement`, stored per course).
4. A brief teaches first when its item has no taught turn yet.

## Alternatives

- **Keep the lesson gain for imports:** overstates what was learned from work done before the app.
- **No placement in chat:** every item starts at the prior and is taught first, including what the learner already knows.

## Consequences

The first questions on a new course test rather than teach. A learner can skip the check in one call. Existing histories replay as before, except imported turns, which no longer add the lesson gain.
