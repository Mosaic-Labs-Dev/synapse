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

We will validate authored questions with a strict `QuestionSpec` in [shared core](0064-share-everything-thin-platform-adapters.md). Version 1 uses `prompt` for the stem, distinct `itemIds` and one positive-mark rubric part per item, in any order. The `answerType` tells the client how to collect an answer.

| Format | Answer type | Additional author fields |
| --- | --- | --- |
| `free-text` | `text` | None |
| `free-text` | `expression` | `expectedLatex`, a nonblank string containing the answer key |
| `multiple-choice` | `single-choice` | Distinct options and a valid zero-based answer index |

For [#98](https://github.com/Mosaic-Labs-Dev/vanilla/issues/98), keep both worded answers under the same format and [learning gain](0066-prior-learning-gain-per-format.md). The [short-answer generator](../../packages/core/src/questions/short-answer.ts) and [text marker](../../packages/core/src/marking/free-text.ts) accept only `text`. `QuestionSpec` in `@synapse/core` preserves the author's LaTeX without checking syntax or equivalence.

For a learner response, `parseExpressionAnswer(latex)` from `@synapse/core/expression` returns `{ latex, mathJson }` or throws if parsing fails. [ADR-0107](0107-expression-input.md) covers the learner's input under [#399](https://github.com/Mosaic-Labs-Dev/vanilla/issues/399). [#105](https://github.com/Mosaic-Labs-Dev/vanilla/issues/105) investigates expression marking.

The queue supplies storage metadata. Files from the [previous schema](https://github.com/Mosaic-Labs-Dev/vanilla/blob/34c84cd/packages/core/src/queue/types.ts) have neither `version` nor `answerType`. Keep those records intact, including extra keys, empty rubrics and absent choice fields. Even the old schema requires a nonempty list of item IDs.

[Whole-file saves](../../packages/core/src/store/json-file-store.ts) use the same compatibility check as reads. With both tags absent, a new entry can look like an old one. Authors must validate new content with `QuestionSpec` before queuing it. A single missing tag or an unsupported version fails validation even in a [mixed queue](../../packages/core/test/question-spec.test.ts). Loading or saving a queue does not certify its contents for marking.

Chat accepts a spec object or plain text. The server returns and logs just the question text and any numbered choices as the displayed prompt ([ADR-0014](0014-confidence-signals.md)). It records the format separately.

Both [chat tools](../../packages/mcp/src/tutor-tools.ts) check the question before saving anything, including a previous answer or a note.

- Reject a complete JSON object sent as plain text. Supply the object directly if its contents may be visible to the client.
- Reject displayed text containing a quoted `rubric`, `correctOption` or `expectedLatex` property followed by a colon, including in the stem or choices of a structured question. Check for those names even in code fences, arrays, quoted JSON and incomplete fragments. Also catch bare names after an opening brace or comma in object-like text. The check recognises [JSON escapes](https://www.rfc-editor.org/rfc/rfc8259#section-7) without rewriting the displayed text.
- Ordinary code such as `What is the key in {"x":1}?` remains usable. A legitimate example using `{"rubric":null}` is ambiguous and will be rejected. Rename the example field. The guard cannot identify arbitrary encodings, misspelled properties or a solution in prose. Authors must keep solutions out of visible text. Existing history stays unchanged.

**MCP clients may show the full tool arguments before the call.** The [MCP tools specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2025-11-25/server/tools.mdx#L517-L522) recommends this. A spec contains the key and rubric. When those must stay hidden, send only the plain question and choices. The [tool descriptions and instructions](../../packages/mcp/src/tutor-tools.ts) warn callers. Client display behaviour has not been tested in a live host.

A structured reply matches the latest question with the same displayed text and format. Plain replies and `previousAnswer` use the displayed text. The [stem shortcut](../../packages/core/src/db/tutor-log.ts) applies only when the last question was logged as `multiple-choice` from a structured spec. Use the full displayed text if options contain numbered lists. A plain question with numbered choices is logged as `free-text`. Repeat its full text in `record_answer`. Sending just the stem can match another question with that text or create a separate one.

## Alternatives considered

- Require a spec for every chat question. This would require old clients to supply tags and marks that they may lack.
- Allow any combination of fields and leave validation to consumers. This would repeat the checks across hosts and allow inconsistent choices or missing rubric parts.

## Consequences

A version 1 queue record preserves the expression key. The [stored question projection](../../packages/core/src/db/stored-question.ts) omits it. The [chat log](../../packages/core/src/db/tutor-log.ts) alone cannot reconstruct a full marking rubric or distinguish text and expression questions with identical prompts. Older consumers that accept only `text` and `single-choice` need an update before receiving expression specs.

[Question storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/150) and [the new tool sequence](https://github.com/Mosaic-Labs-Dev/vanilla/issues/142) remain separate. Structural checks cannot verify that an author chose the right tags or kept the solution out of the stem. [#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154) covers generated content checks.

## Sources

- [Wrapped question reproductions, #262](https://github.com/Mosaic-Labs-Dev/vanilla/issues/262) and the [text boundary under review, #224](https://github.com/Mosaic-Labs-Dev/vanilla/issues/224).
- [Review findings and reproductions](https://github.com/Mosaic-Labs-Dev/vanilla/pull/226#pullrequestreview-6363594263), [chat tests](../../packages/mcp/test/server.test.ts) and [file compatibility test](../../packages/core/test/store.test.ts).
- [Question contract and review criteria, #153](https://github.com/Mosaic-Labs-Dev/vanilla/issues/153).
- [Original storage fields and option indexing](https://github.com/Mosaic-Labs-Dev/vanilla/blob/7b2efad/packages/core/src/queue/types.ts) and [guessing floor A1](../parameters.md#a1).
- Versioning and chat compatibility are design judgements under [#224](https://github.com/Mosaic-Labs-Dev/vanilla/issues/224).
