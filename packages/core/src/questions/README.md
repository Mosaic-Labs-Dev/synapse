# Checking generated questions

Use the checked path in [shared core](question-review.ts) before presenting a generated
question. Supply the selected map items, the student's model for each call and
the [review store](../db/README.md#question-reviews) for this learner.

```ts
const reviews = new QuestionReviews(db, learnerId);
const result = await generateCheckedShortAnswer(author, reviewer, items, reviews);
if (result.status === "ready") {
  // Keep the full spec private for marking. Send only the visible text.
  const { prompt } = questionForChat(result.question);
}
```

For an existing v1 draft, including a lesson's `check`, use
`reviewQuestion(reviewer, items, draft, reviews)`. Invalid selections, malformed
specs and mismatched IDs throw before review. The reviewer checks answerability,
answer disclosure, the rubric and whether answering needs all and only the chosen
items. For single choice the reviewer gets the options and rubric without the
answer index. Only one supported option matching the key passes. The rubric may
still suggest the answer. Core also applies the chat [marking field check](../queue/types.ts)
to the prompt and choices even if the reviewer approves. This catches exposed
`rubric` and `correctOption` properties. It cannot rule out answers written in
prose. Check [marker eligibility](../../../../docs/decisions/0084-choice-marking.md) separately.

For delayed replies, `prepareQuestionReview(items, draft, reviews)` builds
`request` without calling the model. Send it unchanged. The model must copy
the opaque `requestId` into its reply. Call `finish(replyText)` once, or
`finish(null)` if unavailable. It records the outcome against the original
snapshot and rejects replies with missing or mismatched IDs.

The awaited path uses the existing JSON correction for malformed replies.
A parsed verdict with an explicit false check or a conflicting choice list
drops the draft even if extra fields make the reply invalid. There is no
regeneration. Dropped results contain only a status, review ID and fixed
reasons. A write failure throws. Withhold the question in either case.

The [review criteria](../../../../docs/decisions/0131-question-review.md) are
team judgement. [Accuracy is unverified](https://github.com/Mosaic-Labs-Dev/vanilla/issues/525).
The same model can repeat its mistake. A pass still needs the separate
[map check](../../../../docs/decisions/0027-generate-questions-from-chosen-items.md).
Neither path records a displayed question, answer or ability update.

## Short-answer drafts

Call `generateShortAnswer(llm, items)` from `@vanilla/core` with the student's model
and the map items chosen for this question. The result is a free-text
[`QuestionSpec`](../queue/types.ts) draft with `answerType: "text"`. Its `prompt` is for the learner.
Keep the rubric with the marker. The full draft and any rejected model reply can
contain the answer.

The request includes each item's ID, label and any available subtopic, source quote
and example question. Empty selections, blank IDs or labels and repeated IDs fail
before a model call. A reply must use exactly those IDs, each with one positive-mark
rubric part. Match parts by `itemId` even when the model changes their order.
[`completeJson`](../llm/json.ts) asks for a correction after a malformed or mismatched
reply and throws `LlmOutputError` if the correction also fails.

Keep this raw authoring result private. Use the checked path above before display.

See [ADR-0039](../../../../docs/decisions/0039-per-item-marking.md) for per-item marking
and [proposed ADR-0080](../../../../docs/decisions/0080-question-spec.md) for the authoring fields.

## Text lessons

After selecting a text lesson, call `generateTextLesson(llm, map, itemId)`.
The item must have a source quote, file name and pages. The lesson request
includes that evidence and the IDs and labels of direct prerequisites and
learn-together partners. A separate short-answer request tests only the
selected item. The check requires a text answer, even though expression
questions share the same format. Both calls use the existing JSON correction path. A failure
throws without returning an incomplete lesson.

For clients that deliver replies later, `prepareTextLesson(map, itemId)` builds
the same two requests without calling a model. Send its `lesson` and `check`
requests separately. Call `parse(lessonReply, checkReply)` on that prepared
object with the two reply strings. Parsing validates both against the original
selection. It throws on the first invalid reply and makes no requests.

`LessonSpec` validates the private draft's structure. Use
`lessonSpecSchema(map, itemId).parse(draft)` to check its links against the
current map as well. Members of each `prerequisites.anyOf` group are
alternatives. Every `prerequisites.required` item is assumed known. The
`learnTogether` list contains partners introduced alongside the target.

Use spaces for indentation and double literal backslashes in JSON. The
lesson text, embedded prompt and rubric criteria preserve LF and CRLF but
reject other Unicode control characters. A single backslash before a maths
command can decode to a tab or form feed. A mistaken line feed can still
look like a valid newline. See [ADR-0118](../../../../docs/decisions/0118-lesson-prose.md)
and the [escape examples](../../../../docs/research/101-lesson-escapes.md).
Source quotes and standalone question generation are unchanged.

Keep the draft and model replies private. Review the lesson
([#404](https://github.com/Mosaic-Labs-Dev/vanilla/issues/404)) and question
with `reviewQuestion(reviewer, [item], lesson.check, reviews)` before display.
Withhold the lesson and its check if either review fails.
Only `text` and `check.prompt` are intended for the learner before an attempt.
The caller handles delivery, recording and selection. See
[proposed ADR-0103](../../../../docs/decisions/0103-text-lesson.md).

## Reviewing a lesson against its source

Call `generateCheckedTextLesson(llm, map, itemId, reviews, learnerId)` instead of
`generateTextLesson` to draft and review in one go. A third request sends the
item's ID, label, source quote and source pointer with the lesson text. The
check and its rubric are not sent; [#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154)
reviews questions. The reviewer returns `supported`, or `unsupported` with
each problem's claim and reason.

The result is `{ status: "ready", lesson, review }` or
`{ status: "dropped", itemId, review }`. A dropped lesson is not returned, so
it cannot be shown by mistake. The checked path records each verdict in
`reviews` (a `LessonReviews` instance). Read the stored reasons with
`list(learnerId, itemId?)`. Nothing regenerates automatically: the caller can
choose another format for the item or try again.

`prepareLessonReview(map, lesson)` builds the same request without I/O, for
clients that deliver replies later. Its `parse(reply)` validates the verdict.
`reviewTextLesson(llm, map, lesson)` reviews an existing draft. Both first
check the lesson against the current map and require the item's source quote.

The reviewer is a model and can be wrong in both directions. How often is
**unverified**. A pass means only that the model found no conflict with the
quote; the quote is a short extract, not the full pages. See
[proposed ADR-0103](../../../../docs/decisions/0103-text-lesson.md#review-before-display).

## Past papers in practice

Practice (`openPractice`) asks [`planPastPaperQuestion`](past-paper-questions.ts)
how to write each question before any model call: an isomorph of a past-paper part
(#100), a question with past-paper parts as style examples (#158), or the plain
generator. Only papers the student allowed for direct practice are used. A route
runs only when every check it needs is available, and its question is dropped for
the plain generator when a check fails or the paper's choice changed meanwhile.
While C31, C107 and C115 are TBD and the tag and difficulty checks aren't built,
the plain generator is used. See the
[research note](../../../../docs/research/100-past-paper-questions.md).
