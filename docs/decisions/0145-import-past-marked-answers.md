# ADR-0145: Import past marked answers as completed practice turns

- **Status:** Proposed
- **Date:** 2026-12-17
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

A learner often has marked work from before they used the app: supervision answers, past-paper attempts, mock exams. Without it the student model starts every item from the prior and the selector teaches what the learner already knows.

## Decision proposed

1. The MCP tool `list_topics` returns the course items (id, label, subtopic).
2. The chat model reads the old work, matches each question part to one item, marks it against that item's passage (keeping a marker's written score when there is one) and calls `record_past_attempt` once per part with the question, the answer, the score (0 to 1), its marking confidence, feedback and the day it was answered.
3. Core stores each part as a completed practice turn: a question whose prompt is the question as set, a one-part rubric on the item's passage, and the marked answer. The day answered goes in a new `answered_at` column on `practice_questions` (migration 0018), read as midnight UTC; `created_at` stays the time the row was written. Response time is unknown and stays null.
4. Practice history is read in order of the time answered (`answered_at`, else the answer's `created_at`), so imported and live answers replay together in date order through `practiceBeliefs` ([ADR-0142](0142-marked-practice-uses-the-selector.md)). Live answers are written in time order, so their order does not change.
5. A brief that is waiting for an answer is left in place.

## Alternatives

- **Rewrite `answers.created_at` to the day answered:** no migration, but the row would no longer say when it was written.
- **A separate table of prior evidence:** keeps imports apart, but every reader of practice history would need to merge two sources.

## Consequences

Imported answers count exactly like answers given in the app, including toward FSRS memory, so the selector moves on from items the work shows are known. The day answered has no time of day, so two imports from the same day replay in the order they were recorded. Marks are the chat model's or the original marker's and carry the marking confidence given.
