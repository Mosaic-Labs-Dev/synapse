# Recording a study attempt

Use `AttemptStore` from `@synapse/core` with the same `openDatabase` connection as `TutorLog`. Pass the current learner ID to every call.

1. Call `startSession(learnerId)` to get the session ID. `sessions(learnerId)` shows a null end time while the session is open.
2. For an existing question, register each [rubric part](../queue/types.ts) once with `addRubricPart(learnerId, questionId, part)`. Use `rubricParts(learnerId, questionId)` to look up each item's part ID. Two questions can test the same item with different criteria.
3. Call `addAttempt(learnerId, { sessionId, questionId, response, partMarks })` once per submission. Each entry in `partMarks` identifies its `rubricPartId` and `score` (share earned). It can also carry `markingConfidence`, `feedback` and a `misconception`. The answer and its parts save together. A repeated submission gets a new ID even when the response text is identical.
4. Use `attempts(learnerId)` for the history, including chat answers, and `partMarks(learnerId, answerId)` for one answer's results. Call `endSession(learnerId, sessionId)` when study ends.

On the answer, supply only observed `responseTimeMs`, `marks` (awarded points), `markingConfidence` and `guessing`. Missing fields read back as null. The store does not calculate totals, infer timings or apply a confidence weight. See [A11](../../../../docs/parameters.md#a11) for units and [ADR-0076](../../../../docs/decisions/0076-attempt-ownership.md) for migration and rollback.

## Recording a generated question for the ability update

When showing a generated question, call `store.addGeneratedQuestion(learnerId, { spec, difficulty })` with a [QuestionSpec](../queue/types.ts) and its [C4](../../../../docs/parameters.md#c4) estimate in logits. Pass `null` when the estimate is missing. Zero is a valid estimate. Use the returned question ID in step 3. The save registers the rubric in the same transaction, so skip the inserts in step 2 and use `rubricParts` to get the IDs for marking.

For [#165](https://github.com/Mosaic-Labs-Dev/vanilla/issues/165), the read side looks like this.

```ts
for (const { id, question } of store.attemptsWithQuestions(learnerId)) {
  const parts = store.partMarks(learnerId, id);
  if (parts.length === 0) continue;
  if (question.difficulty === null) {
    // Record the missing C4 before skipping this attempt.
    continue;
  }
  const params = questionParams(question, tunables);
  // Use the same params for each part's score, with that item's own prior.
}
```

The query returns attempts in `(created_at, id)` order. It includes chat answers. Each projected question carries its ID, format, nullable difficulty and any structured choices. [The IRT helpers](../model/irt.ts) compute A1 from the options and read C13 from tunables. The learner's `guessing` flag is a separate observation. The store performs no updates to ability.

Use this write for a question actually shown. `TutorLog` can see its displayed text in the shared history. The unmarked chat tools still save rendered text and format only. No choice count is inferred from that text. See [proposed ADR-0093](../../../../docs/decisions/0093-question-irt-inputs.md) and [#253](https://github.com/Mosaic-Labs-Dev/vanilla/issues/253) on mixing chat and study.
