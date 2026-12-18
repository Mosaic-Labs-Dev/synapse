# ADR-0157: Offer stretch questions by source tier, behind a mastery label

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** vishnu72-dev
- **Supersedes:** None. Builds on [ADR-0152](0152-keep-off-syllabus-paper-parts.md), which keeps exam parts that match no topic and flags them as likely off syllabus.
- **Superseded by:** None
- **Parameters:** [C109](../parameters.md#c109) (unchanged), [C112](../parameters.md#c112), [C113](../parameters.md#c113), [C114](../parameters.md#c114)

## Context

[ADR-0152](0152-keep-off-syllabus-paper-parts.md) left open how, and whether, such parts are offered. The maintainer decided on 2026-12-18 that the source of a question decides how it is offered. Evidence for the bars and the mastery level is tracked in [#821](https://github.com/Mosaic-Labs-Dev/vanilla/issues/821); none exists yet, so every value below is TBD.

## Decision

A **stretch question** is an exam part or question outside the syllabus map.

1. **Tier A** is the course's own past papers, specimen papers and examiner reports, and course or teacher-written questions (problem sets, supervisions, mocks). It is treated like any other question in selection, with one extra rule: every prerequisite topic it builds on must have confidence at or above the stretch prerequisite bar ([C112](../parameters.md#c112)), set above the normal prerequisite bar and below mastery. It is **not** gated on mastery. While C112 is TBD, Tier A stretch is not offered.
2. **Tier B** is reading-list textbooks and questions from anywhere else. It is offered only once **all** main syllabus content is mastered and stable.
3. **AI-generated or unsourced questions are never a stretch source.** A part with no tier is never offered.
4. **Mastery** is the confidence and stability at which a topic counts as mastered ([C113](../parameters.md#c113), [C114](../parameters.md#c114)). Confidence is the modelled chance of a correct answer on an average-difficulty question; stability is the FSRS memory stability in days. While either is TBD, nothing counts as mastered, so Tier B is closed. Mastery is a gating and reporting label only. It never changes how selection scores or serves questions, and a mastered topic can still be served. One shared core function, `isMastered`, makes the check so it can change as the algorithms do.
5. [C109](../parameters.md#c109) (how often) still applies. While it is unset or 0, stretch is off.
6. The source tier is stored on the part (`paper_parts.source_tier`, migration 0079). Parts from uploaded past papers are Tier A. Marks on a stretch part are stored like any other answer. They have no share ([C36](../parameters.md#c36)), so they change no topic's estimate.

A Tier A part with no known prerequisites passes the prerequisite rule, because there is nothing it builds on to check. A prerequisite with no belief at all counts as not confident.

## Alternatives

- **One bar for all stretch:** would hold back the course's own papers until everything was mastered.
- **Mastery as a scoring term:** would change what is served, which the maintainer ruled out.

## Consequences

- Both apps get the same gate from the shared core. Serving a stretch part in the chat and web study loops needs the unmapped part text and a part-bound question record, which the stores do not yet carry. That wiring is separate work.
- Nothing is offered until C109, C112, C113 and C114 have values.

## Rollback

Revert this ADR's PR. The `source_tier` column is unused without the code and can stay.
