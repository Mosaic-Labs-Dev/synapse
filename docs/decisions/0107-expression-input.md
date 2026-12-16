# ADR-0107: Keep expression input separate from marking

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** No new values

## Context

[Expression input #98](https://github.com/Mosaic-Labs-Dev/vanilla/issues/98) needs the student's final LaTeX and a syntax tree that preserves unsimplified work. A chat message and an editable field can expose different information. See [#399](https://github.com/Mosaic-Labs-Dev/vanilla/issues/399) for the storage options.

## Decision proposed

Keep the expected LaTeX in the authored [question](0080-question-spec.md). Keep the learner's submitted source together with raw MathJSON. Use MathLive for the standalone field and the Compute Engine parser for conversion. Scoring, algebraic equivalence and simplification checks belong to a later marker.
