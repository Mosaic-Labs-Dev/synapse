# ADR-0097: Explain missed rubric parts after marking

- **Status:** Proposed (pending human review in [#310](https://github.com/Mosaic-Labs-Dev/vanilla/issues/310))
- **Date:** 2026-12-16
- **Deciders:** Pending review
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None added. Uses [A10](../parameters.md#a10).

## Context

[ADR-0039](0039-per-item-marking.md) ties each mark and misconception to an item.
The [marking result](0074-marking-result.md) can already give immediate feedback
such as “Incorrect.” [#163](https://github.com/Mosaic-Labs-Dev/vanilla/issues/163)
asks for an explanation of what the answer missed and why, including when code
marked the answer.

## Decision

We will offer `generateFeedback(llm, question, answer, result)` in
[shared core](0064-share-everything-thin-platform-adapters.md). Call it after
marking with the same question and answer. Supply text including any units,
or a number. For a question with options, a number is the zero-based choice
index under [A12](../parameters.md#a12). The model receives the selected text
alongside the options. The caller keeps the attempt identity.

After validating the result against the question, ask the
[student's model](0016-extraction-on-students-own-model.md) to compare the answer
with each missed part's criteria and address any recorded misconception. Group
all parts below full credit in one request. Skip the call for a perfect result.

Require one non-blank explanation per requested item. Match by exact `itemId`
and replace only its `feedback` in a copy of the marking result. Keep full-credit
parts intact. Reject extra fields, duplicate items and changes to the set of items.
Validate the result with the same [schema](../../packages/core/src/marking/result.ts).

## Alternatives considered

- Combining the prompts would save a request for free text. Programmatic markers
  would still need their own explanation step.
- Rewriting feedback on every part would cost a request even for a perfect answer
  and could displace useful feedback the marker already supplied.

## Consequences

The extra request can add latency and cost. The amount is **unverified**.
[completeJson](../../packages/core/src/llm/json.ts) can retry an invalid reply.
If generation fails, the caller still has the original verdicts. Avoid logging
model errors or replies that might contain the student's answer.

The ID and field checks run on parsed JSON. If an object repeats a key such as
`itemId`, the shared parser keeps only its last value. An explanation could
reach the wrong item. [#337](https://github.com/Mosaic-Labs-Dev/vanilla/issues/337)
tracks detection in the parser. Duplicate items in the parsed array fail validation.

A valid explanation can still misread the answer, repeat a mistaken diagnosis or
follow an instruction in the answer. Accuracy, useful detail and effects on
learning are **unverified** here. [#309](https://github.com/Mosaic-Labs-Dev/vanilla/issues/309)
tracks the evidence needed. We set no length or reading level. Retrieval of
lecture passages remains separate under [ADR-0026](0026-embeddings-shortlist-then-llm-judge.md).

## Sources

- [#310](https://github.com/Mosaic-Labs-Dev/vanilla/issues/310) records the scope
  and alternatives. The separate step and its API are design judgements.
- Van der Kleij, Feskens & Eggen (2015). [Effects of feedback in a computer-based
  learning environment on students' learning outcomes](https://doi.org/10.3102/0034654314564881).
  *Review of Educational Research*, 85(4). The [issue review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/163)
  cites the abstract's comparison of elaborated feedback with verdicts. Full text
  and applicability to generated explanations are **unverified**.
