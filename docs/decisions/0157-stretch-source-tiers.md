# ADR-0157: A stretch question's source decides when it may be offered

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** vishnu72-dev
- **Supersedes:** None. Builds on [ADR-0152](0152-keep-off-syllabus-paper-parts.md), which keeps off-syllabus exam parts and flags them.
- **Superseded by:** None
- **Parameters:** [C109](../parameters.md#c109) (unchanged, TBD), [C110](../parameters.md#c110) (new, TBD)

## Context

[ADR-0152](0152-keep-off-syllabus-paper-parts.md) keeps exam parts that match no topic and treats them as stretch questions, but leaves open when to offer one. Offering a question beyond the syllabus to a student who has not yet mastered the syllabus costs marks per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)). How trustworthy a question's source is, and how close it is to the course, decide how soon it is worth asking. The maintainer decided the tiers below on 2026-12-18.

## Decision

1. **Tier A, stretch on prerequisites.** The course's own past papers, specimen papers and examiner reports, and course or teacher-written questions (problem sets, supervisions, mocks). Offered only once the prerequisite topics the part builds on are mastered. A part's prerequisites are its secondary topic tags. A tier A part with none recorded waits for the same condition as tier B.
2. **Tier B.** Reading-list textbooks and questions from anywhere else. Offered only once all main syllabus content is mastered and stable.
3. **No tier, no stretch.** AI-generated or unsourced questions are never a stretch source.
4. **Mastery threshold ([C110](../parameters.md#c110)).** A topic is mastered when it has a memory (a clear unaided recall has started one) and its chance of a fully right answer now, ability times recall, reaches C110. While C110 is TBD nothing is mastered, so no stretch is offered. The rule lives in one function, `isMastered` in `packages/core/src/model/mastery.ts`, so it can follow the algorithms as they change.
5. **Mastery is a label only.** Selection never reads it. A mastered topic is scored and served like any other.
6. **Frequency stays [C109](../parameters.md#c109).** While it is unset or 0, stretch is off.
7. **Marks.** A stretch answer is stored like any other, with its source tier in `stretch_turns`. It names no topic, so the replay leaves it out and no topic's estimate changes.

Past papers extracted today are tier A, recorded in `paper_parts.source_tier`. Nothing yet produces tier B parts.

## Alternatives

- **One gate for every source:** treats a textbook question like a past paper the course set.
- **Several mastery values per tier:** more values with no evidence behind them.

## Consequences

- Review evidence is not yet stored (#244), so no replayed memory starts and nothing counts as mastered through the apps until it is.
- A stretch part has no mark scheme, so its answer is marked on its own reasoning.

## Rollback

Revert the PR. The migration adds a column and a table that nothing else reads.
