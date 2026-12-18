# Recording a generated question for the ability update

When showing a generated question, call `store.addGeneratedQuestion(learnerId, { spec, difficulty })` with a [QuestionSpec](../queue/types.ts) and its [C4](../../../../docs/parameters.md#c4) estimate in logits. Pass `null` when the estimate is missing. Zero is a valid estimate. Use the returned question ID when [recording the attempt](README.md). The save registers the rubric in the same transaction, so use `rubricParts(learnerId, questionId)` to look up its IDs for marking.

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

The read follows the same order as `attempts(learnerId)`, including chat answers. Use a transaction if you need a consistent snapshot across the separate calls to `partMarks`. Each projected question carries its ID, format, nullable difficulty and any structured choices. [The IRT helpers](../model/irt.ts) compute A1 from the options and read C13 from tunables. The learner's `guessing` flag is a separate observation. The store performs no updates to ability.

Use this write for a question actually shown. `TutorLog` can see its displayed text in the shared history. The unmarked chat tools still save rendered text and format only. No choice count is inferred from that text. See [proposed ADR-0093](../../../../docs/decisions/0093-question-irt-inputs.md) and [#253](https://github.com/Mosaic-Labs-Dev/vanilla/issues/253) on mixing chat and study.

## Prepared content

Questions and lessons generated ahead of time go in the [content cache](content-cache.ts) ([#150](https://github.com/Mosaic-Labs-Dev/vanilla/issues/150), [proposed ADR-0124](../../../../docs/decisions/0124-content-cache-key.md)). Build the key with `generatorVersion({ instructions, schemaVersion, model, items })` from exactly what is sent to the model, then call `cache.prepare(learnerId, key, generate)`: a hit makes no model call. `find` and `prepare` return the entry's ID, its stored difficulty and display content without the rubric, correct option or expected LaTeX; `list` returns every unshown entry for a key, to choose by difficulty, ordered by creation time to the millisecond (entries made in the same millisecond come back in no set order). When the content is shown, call `cache.show(learnerId, entryId)`. It records the question (a lesson's worded check) through `addGeneratedQuestion` with a new ID, and the entry is never served again. The marker reads `cache.answerKey(learnerId, entryId)` for the full key, including the expected LaTeX for expressions.

Pass `prompts` with the content when a [prompt file](../../prompts/README.md) wrote it: `SHORT_ANSWER_PROMPTS` for a short-answer question, `TEXT_LESSON_PROMPTS` for a lesson (`prepareShortAnswer` and `prepareTextLesson` also return them). `show` copies the list to the question row, and `cache.prompts(learnerId, entryId)` and `store.questionPrompts(learnerId, questionId)` read it back. Content that no prompt file wrote stores `null` ([#595](https://github.com/Mosaic-Labs-Dev/vanilla/issues/595)).
