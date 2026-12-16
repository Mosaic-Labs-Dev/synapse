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

The queue supplies storage metadata. Files from the [previous schema](https://github.com/Mosaic-Labs-Dev/vanilla/blob/34c84cd/packages/core/src/queue/types.ts) have neither `version` nor `answerType`. Keep those records intact, including extra keys, empty rubrics and absent choice fields. Reading an old record does not certify it for marking. Validate new specs strictly and reject unsupported versions.

Chat accepts a spec object or plain text. Reject JSON objects encoded as strings before display or storage. The server returns and logs just the question text and any numbered choices as the displayed prompt ([ADR-0014](0014-confidence-signals.md)). It records the format separately.

**MCP clients may show the full tool arguments before the call.** The [MCP tools specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2025-11-25/server/tools.mdx#L517-L522) recommends this. A spec contains the key and rubric. When those must stay hidden, send only the plain question and choices. The [tool descriptions and instructions](../../packages/mcp/src/tutor-tools.ts) warn callers. Client display behaviour has not been tested in a live host.

A structured reply matches the latest question with the same displayed text and format. Plain replies and `previousAnswer` use the displayed text. A plain reply can also name only the stem of the most recently shown multiple-choice question. The log recognises the boundary before the numbered choices. Use the full displayed text if the options themselves contain numbered lists.

## Alternatives considered

- Require a spec for every chat question. This would require old clients to supply tags and marks that they may lack.
- Allow any combination of fields and leave validation to consumers. This would repeat the checks across hosts and allow inconsistent choices or missing rubric parts.

## Consequences

The [chat log](../../packages/core/src/db/tutor-log.ts) alone cannot reconstruct a full marking rubric. [Question storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/150) and [the new tool sequence](https://github.com/Mosaic-Labs-Dev/vanilla/issues/142) remain separate. Structural checks cannot verify that an author chose the right tags or kept the solution out of the stem. [#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154) covers generated content checks.

## Sources

- [Review findings and reproductions](https://github.com/Mosaic-Labs-Dev/vanilla/pull/226#pullrequestreview-6363594263), [chat tests](../../packages/mcp/test/server.test.ts) and [file compatibility test](../../packages/core/test/store.test.ts).
- [Question contract and review criteria, #153](https://github.com/Mosaic-Labs-Dev/vanilla/issues/153).
- [Original storage fields and option indexing](https://github.com/Mosaic-Labs-Dev/vanilla/blob/7b2efad/packages/core/src/queue/types.ts) and [guessing floor A1](../parameters.md#a1).
- Versioning and chat compatibility are design judgements under [#224](https://github.com/Mosaic-Labs-Dev/vanilla/issues/224).
