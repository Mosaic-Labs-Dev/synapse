# Short-answer questions

Call `generateShortAnswer(llm, items)` from `@synapse/core` with the student's model
and the map items chosen for this question. The result is a free-text
[`QuestionSpec`](../queue/types.ts) draft. Its `prompt` is for the learner.
Keep the rubric with the marker. The full draft and any rejected model reply can
contain the answer.

The request includes each item's ID, label and any available subtopic, source quote
and example question. Empty selections, blank IDs or labels and repeated IDs fail
before a model call. A reply must use exactly those IDs, each with one positive-mark
rubric part. Match parts by `itemId` even when the model changes their order.
[`completeJson`](../llm/json.ts) asks for a correction after a malformed or mismatched
reply and throws `LlmOutputError` if the correction also fails.

A structurally valid draft can still ask about the wrong concept, reveal an answer
or contain a bad marking criterion. [Content review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154)
and the subsequent map check in [ADR-0027](../../../../docs/decisions/0027-generate-questions-from-chosen-items.md)
remain separate. Generation alone neither publishes a question nor updates the learner.

See [ADR-0039](../../../../docs/decisions/0039-per-item-marking.md) for per-item marking
and [proposed ADR-0080](../../../../docs/decisions/0080-question-spec.md) for the authoring fields.
