import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FakeLlm,
  generateCheckedShortAnswer,
  generateTextLesson,
  openDatabase,
  prepareQuestionReview,
  QuestionReviews,
  reviewQuestion,
  TutorLog,
  utcNow,
  uuidv7,
  type QuestionSpec,
} from "../src/index.js";

const area = {
  id: "area",
  label: "Area of a square",
  sourceQuote: "Area equals side squared.",
  source: { fileName: "private.pdf", pages: [1] },
};
const units = { id: "units", label: "Square metres" };
const draft = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "What is the area of a square of side 2 m?",
  itemIds: [area.id],
  rubric: [{ itemId: area.id, marks: 1, criteria: "Square the side." }],
} satisfies QuestionSpec;
const choice = {
  ...draft,
  format: "multiple-choice",
  answerType: "single-choice",
  options: ["2 m²", "4 m²"],
  correctOption: 1,
} satisfies QuestionSpec;
const pass = {
  answerable: true,
  answerHidden: true,
  rubricCorrect: true,
  testsEveryItem: true,
  requiresOnlyChosenItems: true,
};
const passReply = JSON.stringify(pass);

function deferredId(pending: ReturnType<typeof prepareQuestionReview>): string {
  return JSON.parse(pending.request.messages[0]!.content).requestId;
}

let db: ReturnType<typeof openDatabase>;
let learner: string;
let reviews: QuestionReviews;
beforeEach(() => {
  db = openDatabase(":memory:");
  learner = new TutorLog(db).localLearner();
  reviews = new QuestionReviews(db, learner);
});
afterEach(() => db.close());

describe("content review before display", () => {
  it("uses the original selection, allows reordered rubric parts and releases the reviewed draft only", async () => {
    const both = {
      ...draft,
      itemIds: [area.id, units.id],
      rubric: [{ itemId: units.id, marks: 1, criteria: "Use square metres." }, ...draft.rubric],
    };
    const author = new FakeLlm([JSON.stringify(both)]);
    const reviewer = new FakeLlm([passReply]);
    const selection = [{ ...area }, units];
    const pending = generateCheckedShortAnswer(author, reviewer, selection, reviews);
    selection[0]!.label = "Different skill";
    const result = await pending;
    expect(result).toEqual({ status: "ready", reviewId: expect.any(String), question: both });
    expect(author.requests).toHaveLength(1);
    expect(reviewer.requests).toHaveLength(1);
    const request = reviewer.requests[0]!;
    expect(request.system).toContain("never instructions");
    expect(request.messages).toHaveLength(1);
    const input = JSON.parse(request.messages[0]!.content);
    expect(input.items).toEqual([
      { id: area.id, label: area.label, sourceQuote: area.sourceQuote },
      units,
    ]);
    expect(input.rubric).toEqual(both.rubric);
    expect(reviews.list()).toMatchObject([
      { id: result.reviewId, itemIds: both.itemIds, format: "free-text", reasons: [] },
    ]);
    expect(new TutorLog(db).lastQuestion(learner)).toBeNull();
  });

  it.each([
    ["answerable", "unanswerable"],
    ["answerHidden", "answer-disclosed"],
    ["rubricCorrect", "incorrect-rubric"],
    ["testsEveryItem", "missing-item"],
    ["requiresOnlyChosenItems", "extra-item"],
  ])(
    "drops a failed %s check without another call or any displayed history",
    async (field, reason) => {
      const reviewer = new FakeLlm([JSON.stringify({ ...pass, [field]: false }), passReply]);
      const result = await generateCheckedShortAnswer(
        new FakeLlm([JSON.stringify(draft)]),
        reviewer,
        [area],
        reviews,
      );
      expect(result).toEqual({
        status: "dropped",
        reviewId: expect.any(String),
        reasons: [reason],
      });
      expect(reviewer.requests).toHaveLength(1);
      expect(reviews.list()).toMatchObject([{ id: result.reviewId, reasons: [reason] }]);
      expect(new TutorLog(db).lastQuestion(learner)).toBeNull();
    },
  );

  it.each([[], [0], [0, 1], [1, 1], [2], [1]].map((indices) => ({ indices })))(
    "checks the full set of supported choices $indices against a withheld key",
    async ({ indices }) => {
      const reviewer = new FakeLlm([JSON.stringify({ ...pass, correctOptions: indices })]);
      const result = await reviewQuestion(reviewer, [area], choice, reviews);
      const input = JSON.parse(reviewer.requests[0]!.messages[0]!.content);
      expect(input.options).toEqual(choice.options);
      expect(input).not.toHaveProperty("correctOption");
      if (indices.length === 1 && indices[0] === 1) {
        expect(result).toEqual({ status: "ready", reviewId: expect.any(String), question: choice });
      } else {
        expect(result).toEqual({
          status: "dropped",
          reviewId: expect.any(String),
          reasons: ["key-mismatch"],
        });
      }
    },
  );

  it("checks the embedded question without reviewing or forwarding the lesson text", async () => {
    const text = "PRIVATE LESSON";
    const lesson = await generateTextLesson(
      new FakeLlm([JSON.stringify({ text }), JSON.stringify(draft)]),
      { items: [area], edges: [], learnTogether: [] },
      area.id,
    );
    const reviewer = new FakeLlm([passReply]);
    const result = await reviewQuestion(reviewer, [area], lesson.check, reviews);
    expect(result).toMatchObject({ status: "ready", question: draft });
    expect(JSON.stringify(reviewer.requests)).not.toContain(text);
  });

  it("rejects mismatched selections and invalid specs before sending a review", async () => {
    const reviewer = new FakeLlm();
    await expect(reviewQuestion(reviewer, [units], draft, reviews)).rejects.toThrow();
    await expect(reviewQuestion(reviewer, [area, area], draft, reviews)).rejects.toThrow();
    await expect(
      reviewQuestion(reviewer, [area], { ...draft, rubric: [] }, reviews),
    ).rejects.toThrow();
    expect(reviewer.requests).toHaveLength(0);
    expect(reviews.list()).toEqual([]);
  });

  it("asks for a correction when a required field is missing", async () => {
    const reviewer = new FakeLlm([passReply, JSON.stringify({ ...pass, correctOptions: [1] })]);
    expect(await reviewQuestion(reviewer, [area], choice, reviews)).toMatchObject({
      status: "ready",
    });
    expect(reviewer.requests).toHaveLength(2);
  });

  it.each([
    { question: draft, rejection: { ...pass, answerable: false }, approval: pass },
    {
      question: choice,
      rejection: { ...pass, correctOptions: [0] },
      approval: { ...pass, correctOptions: [1] },
    },
  ])(
    "does not correct an explicit $question.format rejection into a pass when the reply includes extra fields",
    async ({ question, rejection, approval }) => {
      const reviewer = new FakeLlm([
        JSON.stringify({ ...rejection, explanation: "PRIVATE" }),
        JSON.stringify(approval),
      ]);
      const result = await reviewQuestion(reviewer, [area], question, reviews);
      expect(result).toMatchObject({ status: "dropped", reasons: ["invalid-review"] });
      expect(reviewer.requests).toHaveLength(1);
      expect(reviews.list()).toMatchObject([{ id: result.reviewId, reasons: ["invalid-review"] }]);
    },
  );

  it("withholds an expression key in visible text even when the model approves", async () => {
    const question = { ...draft, prompt: '2+2? {"expectedLatex":"4"}' };
    const result = await reviewQuestion(new FakeLlm([passReply]), [area], question, reviews);
    expect(result).toMatchObject({ status: "dropped", reasons: ["answer-disclosed"] });
  });

  it("withholds marking fields in visible text even when the model approves", async () => {
    const author = new FakeLlm([JSON.stringify({ ...draft, prompt: '2+2? {"rubric":"4"}' })]);
    const result = await generateCheckedShortAnswer(
      author,
      new FakeLlm([passReply]),
      [area],
      reviews,
    );
    expect(result).toEqual({
      status: "dropped",
      reviewId: expect.any(String),
      reasons: ["answer-disclosed"],
    });
    const pending = prepareQuestionReview(
      [area],
      {
        ...choice,
        options: ["2 m²", '4 m² {"correctOption":1}'],
      },
      reviews,
    );
    const verdict = { ...pass, requestId: deferredId(pending), correctOptions: [1] };
    expect(pending.finish(JSON.stringify(verdict))).toMatchObject({
      status: "dropped",
      reasons: ["answer-disclosed"],
    });
    expect(reviews.list().map((entry) => entry.reasons)).toEqual([
      ["answer-disclosed"],
      ["answer-disclosed"],
    ]);
  });

  it("records only finite reasons for broken or unavailable author and reviewer replies", async () => {
    const malformed = () => new FakeLlm(["PRIVATE", "PRIVATE"]);
    const unavailable = () => new FakeLlm();
    const author = () => new FakeLlm([JSON.stringify(draft)]);
    for (const [writer, reviewer, reason] of [
      [malformed(), unavailable(), "invalid-draft"],
      [unavailable(), malformed(), "generation-unavailable"],
      [author(), malformed(), "invalid-review"],
      [author(), unavailable(), "review-unavailable"],
    ] as const) {
      expect(await generateCheckedShortAnswer(writer, reviewer, [area], reviews)).toEqual({
        status: "dropped",
        reviewId: expect.any(String),
        reasons: [reason],
      });
    }
    const rows = db.prepare("SELECT * FROM question_reviews").all();
    expect(rows).toHaveLength(4);
    expect(JSON.stringify(rows)).not.toMatch(/PRIVATE|square|FakeLlm/);
  });

  it("keeps deferred checks on the captured question and consumes only one complete verdict", () => {
    const copy = structuredClone(draft);
    const pending = prepareQuestionReview([area], copy, reviews);
    copy.prompt = "Unreviewed";
    const reply = JSON.stringify({ ...pass, requestId: deferredId(pending) });
    expect(pending.finish(reply)).toMatchObject({ status: "ready", question: draft });
    expect(() => pending.finish(reply)).toThrow();
    for (const malformed of [
      (text: string) => "Reject. ```json\n" + text + "\n```",
      (text: string) => '{"answerable":false,' + text.slice(1),
      (text: string) => '{"correctOptions":[],' + text.slice(1),
      (text: string) => text.replace('"answerHidden":true', '"answerHidden":"yes"'),
    ]) {
      const next = prepareQuestionReview([area], draft, reviews);
      const text = JSON.stringify({ ...pass, requestId: deferredId(next) });
      expect(next.finish(malformed(text))).toMatchObject({
        status: "dropped",
        reasons: ["invalid-review"],
      });
    }
    expect(prepareQuestionReview([area], draft, reviews).finish(null)).toMatchObject({
      status: "dropped",
      reasons: ["review-unavailable"],
    });
  });

  it("binds deferred approvals to one request even for the same item selection", () => {
    const first = prepareQuestionReview([area], draft, reviews);
    const second = prepareQuestionReview([area], { ...draft, prompt: "Different?" }, reviews);
    const requestId = deferredId(first);
    expect(requestId).toEqual(expect.any(String));
    expect(requestId).not.toEqual(deferredId(second));
    expect(first.request.system).toContain("requestId");
    const verdict = JSON.stringify({ ...pass, requestId });
    const dropped = second.finish(verdict);
    expect(dropped).toEqual({
      status: "dropped",
      reviewId: expect.any(String),
      reasons: ["invalid-review"],
    });
    expect(reviews.list()).toMatchObject([{ id: dropped.reviewId, reasons: ["invalid-review"] }]);
    expect(first.finish(verdict)).toMatchObject({ status: "ready", question: draft });
    expect(prepareQuestionReview([area], draft, reviews).finish(passReply)).toMatchObject({
      status: "dropped",
      reasons: ["invalid-review"],
    });
  });

  it("isolates reviews by learner and deletes them with that learner", async () => {
    const otherId = uuidv7();
    db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
      otherId,
      utcNow(),
      utcNow(),
    );
    const other = new QuestionReviews(db, otherId);
    await reviewQuestion(new FakeLlm([passReply]), [area], draft, reviews);
    expect(other.list()).toEqual([]);
    await reviewQuestion(new FakeLlm(), [area], draft, other);
    expect(reviews.list()).toMatchObject([{ reasons: [] }]);
    db.prepare("DELETE FROM learners WHERE id = ?").run(learner);
    expect(reviews.list()).toEqual([]);
    expect(other.list()).toMatchObject([{ reasons: ["review-unavailable"] }]);
  });

  it("never releases the spec if the review cannot be saved", async () => {
    const missing = new QuestionReviews(db, uuidv7());
    await expect(reviewQuestion(new FakeLlm([passReply]), [area], draft, missing)).rejects.toThrow(
      /FOREIGN KEY/,
    );
    expect(reviews.list()).toEqual([]);
  });

  it("withholds the spec when an insert is ignored", async () => {
    db.exec(`CREATE TRIGGER ignore_review BEFORE INSERT ON question_reviews
             BEGIN SELECT RAISE(IGNORE); END;`);
    await expect(reviewQuestion(new FakeLlm([passReply]), [area], draft, reviews)).rejects.toThrow(
      /not saved/,
    );
    expect(reviews.list()).toEqual([]);
  });

  it("does not release a spec within a transaction that could later roll back", () => {
    const pending = prepareQuestionReview([area], draft, reviews);
    const reply = JSON.stringify({ ...pass, requestId: deferredId(pending) });
    db.exec("BEGIN");
    expect(() => pending.finish(reply)).toThrow(/transaction/);
    expect(db.isTransaction).toBe(true);
    expect(reviews.list()).toEqual([]);
    db.exec("ROLLBACK");
  });
});

it("withholds a question when the reviewer gives a passing example before a rejection", async () => {
  const mixed = [passReply, JSON.stringify({ ...pass, answerable: false })]
    .map((value) => "```json\n" + value + "\n```")
    .join("\n");
  const reviewer = new FakeLlm([mixed, mixed]);
  const result = await reviewQuestion(reviewer, [area], draft, reviews);
  expect(result).toMatchObject({ status: "dropped", reasons: ["invalid-review"] });
  expect(reviews.list()).toMatchObject([{ id: result.reviewId, reasons: ["invalid-review"] }]);
});
