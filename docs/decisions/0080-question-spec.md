# ADR-0080: Share a versioned question specification

- **Status:** Proposed (pending human review in [#224](https://github.com/Mosaic-Labs-Dev/vanilla/issues/224))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A12](../parameters.md#a12)

## Context

The [queue](../../packages/core/src/queue/types.ts) holds authored content alongside an ID, time and difficulty estimate. The [chat tools](../../packages/mcp/src/tutor-tools.ts) also accept plain questions that have no tags or marks. [ADR-0027](0027-generate-questions-from-chosen-items.md) ties generation to chosen items. [ADR-0039](0039-per-item-marking.md) requires a rubric part for each item.

## Decision

We will validate authored questions with a strict `QuestionSpec` in [shared core](0064-share-everything-thin-platform-adapters.md). Version 1 uses `prompt` for the stem, distinct `itemIds` and one positive-mark rubric part per item, in any order. The existing `free-text` format takes a `text` answer. The `multiple-choice` format takes a `single-choice` answer and requires distinct options with a valid zero-based answer index.

The queue supplies storage metadata. It can read earlier records without assigning a synthetic version. An explicit unknown version fails validation. Chat accepts a spec or the original string and records the displayed text with the format. Only the prompt and choices go to the learner before their attempt ([ADR-0014](0014-confidence-signals.md)).

A structured reply matches the latest question with the same displayed text and format. Plain replies and `previousAnswer` carry no format, so they match the latest displayed text. This keeps [identical prompts in different formats](https://github.com/Mosaic-Labs-Dev/vanilla/pull/226#issuecomment-7756087657) from losing an answer during duplicate detection.

## Alternatives considered

- Require a spec for every chat question. This would require old clients to supply tags and marks that they may lack.
- Allow any combination of fields and leave validation to consumers. This would repeat the checks across hosts and allow inconsistent choices or missing rubric parts.

## Consequences

The [chat log](../../packages/core/src/db/tutor-log.ts) alone cannot reconstruct a full marking rubric. [Question storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/150) and [the new tool sequence](https://github.com/Mosaic-Labs-Dev/vanilla/issues/142) remain separate. Structural checks cannot verify that an author chose the right tags or kept the solution out of the stem. [#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154) covers generated content checks.

## Sources

- [Question contract and review criteria, #153](https://github.com/Mosaic-Labs-Dev/vanilla/issues/153).
- [Original storage fields and option indexing](https://github.com/Mosaic-Labs-Dev/vanilla/blob/7b2efad/packages/core/src/queue/types.ts) and [guessing floor A1](../parameters.md#a1).
- Versioning and chat compatibility are design judgements under [#224](https://github.com/Mosaic-Labs-Dev/vanilla/issues/224).
