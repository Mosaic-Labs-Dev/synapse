# Marking a free-text answer

Call `markFreeText(llm, question, answer)` from `@vanilla/core` with the student's
[model client](../../../../docs/decisions/0016-extraction-on-students-own-model.md),
a free-text [QuestionSpec](../queue/types.ts) and the original answer. Pass the
authored question without queue metadata. The caller keeps the question and
attempt IDs.

The marker checks the question and non-blank answer before calling the model.
It sends the question prompt, fixed rubric and answer together. Read each
returned part by `itemId`, since the order may differ from the rubric.
A `score` of 0.5 on a part worth four marks means two marks. Each part also
carries feedback, the marker's own `markingConfidence`, and a misconception
when the marker identifies one. See [ADR-0039](../../../../docs/decisions/0039-per-item-marking.md)
and the [result contract](../../../../docs/decisions/0074-marking-result.md).

The reply must contain one JSON object, optionally wrapped in a single
triple-backtick fence with or without a `json` label. Prose or a second block
outside the object makes the reply ambiguous. For example, a model might
quote a grade from the student's answer before giving its own grade
([#410](https://github.com/Mosaic-Labs-Dev/vanilla/issues/410)). Backticks
inside feedback or other JSON strings are preserved.

[completeJson](../llm/json.ts) requests one correction for an ambiguous or
invalid reply. If that fails, handle `LlmOutputError` without awarding a
score or logging the raw reply, which may include the student's words.
The schema checks coverage and field types. A single valid result can still
give the wrong mark or follow an instruction embedded in the answer.

For a contested answer, a fresh call with the same inputs yields a separate
assessment. The request omits the earlier verdict. The same model may repeat
its error. The caller decides how to handle the disagreement
([#146](https://github.com/Mosaic-Labs-Dev/vanilla/issues/146)).
Neither agreement nor stated confidence establishes accuracy
([#164](https://github.com/Mosaic-Labs-Dev/vanilla/issues/164),
[#255](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255)).
The marker leaves the proposed [confidence weight](../../../../docs/parameters.md#c29)
unset and makes no ability or memory update.

Each part may also carry `retrieval` (`recalled`, `slip`, `recall-failure` or
`unknown`) and, for a step done correctly with an earlier wrong value,
`carriedFrom` naming that earlier item. Store them with the attempt as
`stepEvidence` so a replay grades each step on its own
([ADR-0159](../../../../docs/decisions/0159-diagnose-the-faulty-step-only.md)).
Give such a step its full mark: a verdict never changes a mark. A reply whose
`carriedFrom` does not name an earlier item (in rubric order) that is a slip or
recall failure, or whose step is not marked in full, is invalid and asked again. A missing `retrieval` reads as unknown.
