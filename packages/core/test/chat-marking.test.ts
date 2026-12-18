import { describe, expect, it } from "vitest";
import {
  AttemptStore,
  markInCode,
  type NumericalRule,
  openDatabase,
  type QuestionSpec,
  questionForChat,
  TutorLog,
} from "../src/index.js";

const area = { itemId: "area", criteria: "Multiply the side lengths", marks: 2 };
const choice = {
  version: 1,
  format: "multiple-choice",
  answerType: "single-choice",
  prompt: "What is the area of a square of side 3 m?",
  itemIds: ["area"],
  rubric: [area],
  options: ["6 m²", "9 m²", "12 m"],
  correctOption: 1,
  misconceptions: ["Adds the sides instead of multiplying", null, null],
} satisfies QuestionSpec;

const rule = {
  source: "Derived: 3 m × 3 m",
  value: { equals: "9" },
  precision: null,
  unit: { kind: "required", symbol: "m²", conversions: [], acceptSiPrefixes: false },
} satisfies NumericalRule;
const numerical = {
  version: 1,
  format: "free-text",
  answerType: "numerical",
  prompt: "Find the area of a square of side 3 m.",
  itemIds: ["area"],
  rubric: [{ ...area, numerical: rule }],
} satisfies QuestionSpec;

function setup() {
  const db = openDatabase(":memory:");
  const log = new TutorLog(db);
  const learner = log.localLearner();
  const marks = () =>
    db
      .prepare(
        `SELECT a.response, a.marks, q.format, q.options, p.score, p.misconception
         FROM answers a JOIN questions q ON q.id = a.question_id
         LEFT JOIN answer_part_marks p ON p.answer_id = a.id ORDER BY a.id`,
      )
      .all();
  return { db, log, learner, marks };
}

describe("markInCode", () => {
  it("marks a pick and returns the picked distractor's misconception", () => {
    expect(markInCode(choice, { response: "6 m²", selectedOption: 0 })).toStrictEqual({
      status: "marked",
      result: {
        parts: [
          {
            itemId: "area",
            score: 0,
            markingConfidence: 1,
            feedback: "Incorrect.",
            misconception: "Adds the sides instead of multiplying",
          },
        ],
      },
    });
  });

  it("marks a numerical answer by its rule and defers one it cannot read", () => {
    expect(markInCode(numerical, { response: "9 m²" })).toMatchObject({
      status: "marked",
      result: { parts: [{ itemId: "area", score: 1 }] },
    });
    expect(markInCode(numerical, { response: "nine" })).toMatchObject({
      status: "not-auto-markable",
    });
    const { numerical: _, ...withoutRule } = numerical.rubric[0]!;
    expect(markInCode({ ...numerical, rubric: [withoutRule] }, { response: "9 m²" })).toMatchObject(
      { status: "not-auto-markable" },
    );
  });

  it("leaves worded answers, an unknown pick and several items to the model marker", () => {
    const { misconceptions: _, ...plain } = choice;
    const text = { ...numerical, answerType: "text", rubric: [area] } satisfies QuestionSpec;
    expect(markInCode(text, { response: "9" }).status).toBe("not-auto-markable");
    expect(markInCode(choice, { response: "9 m²" }).status).toBe("not-auto-markable");
    const two = {
      ...plain,
      itemIds: ["area", "units"],
      rubric: [area, { itemId: "units", criteria: "Square metres", marks: 1 }],
    };
    expect(markInCode(two, { response: "9 m²", selectedOption: 1 }).status).toBe(
      "not-auto-markable",
    );
    expect(() => markInCode(choice, { response: "?", selectedOption: 3 })).toThrow(RangeError);
    expect(() => markInCode(numerical, { response: "9 m²", selectedOption: 0 })).toThrow();
  });
});

describe("TutorLog.recordMark", () => {
  it("stores the mark and misconception against the plain question shown", () => {
    const { db, log, learner, marks } = setup();
    log.askQuestion(learner, { question: questionForChat(choice).prompt });
    const outcome = log.recordMark(learner, choice, { response: "6 m²", selectedOption: 0 });
    expect(outcome).toMatchObject({ status: "marked" });
    expect(marks()).toEqual([
      {
        response: "6 m²",
        marks: 0,
        format: "multiple-choice",
        options: JSON.stringify(choice.options),
        score: 0,
        misconception: "Adds the sides instead of multiplying",
      },
    ]);
    const questionId = (outcome as { questionId: string }).questionId;
    expect(new AttemptStore(db).rubricParts(learner, questionId)).toMatchObject([area]);
    expect(log.answers(learner)).toMatchObject([{ answer: "6 m²" }]);
    expect(log.recordMark(learner, choice, { response: "6 m²", selectedOption: 0 })).toEqual({
      status: "already-saved",
    });
    expect(marks()).toHaveLength(1);
  });

  it("keeps a numerical rule with the stored rubric and awards the part's marks", () => {
    const { db, log, learner, marks } = setup();
    log.askQuestion(learner, { question: numerical.prompt });
    const outcome = log.recordMark(learner, numerical, { response: "9 m²" });
    expect(outcome).toMatchObject({ status: "marked" });
    expect(marks()).toMatchObject([
      { marks: 2, format: "free-text", score: 1, misconception: null },
    ]);
    const questionId = (outcome as { questionId: string }).questionId;
    expect(new AttemptStore(db).rubricParts(learner, questionId)).toMatchObject([
      { ...area, numerical: rule },
    ]);
  });

  it("saves nothing when code cannot mark or the question was not the last shown", () => {
    const { log, learner, marks } = setup();
    log.askQuestion(learner, { question: "Something else?" });
    expect(log.recordMark(learner, choice, { response: "9 m²", selectedOption: 1 })).toMatchObject({
      status: "not-auto-markable",
      reason: expect.stringMatching(/last question shown/),
    });
    log.askQuestion(learner, { question: numerical.prompt });
    expect(log.recordMark(learner, numerical, { response: "about nine" }).status).toBe(
      "not-auto-markable",
    );
    expect(marks()).toEqual([]);
  });

  it("refuses a changed rubric for a question already marked", () => {
    const { log, learner, marks } = setup();
    log.askQuestion(learner, { question: questionForChat(choice).prompt });
    log.recordMark(learner, choice, { response: "6 m²", selectedOption: 0 });
    const changed = { ...choice, rubric: [{ ...area, marks: 3 }] };
    expect(() => log.recordMark(learner, changed, { response: "9 m²", selectedOption: 1 })).toThrow(
      /rubric differs/,
    );
    expect(marks()).toHaveLength(1);
  });
});

describe("TutorLog.recordMark after a plain chat answer (ADR-0135)", () => {
  it("marks a question whose earlier chat answer was saved ungraded", () => {
    const { log, learner, marks } = setup();
    log.askQuestion(learner, { question: questionForChat(choice).prompt });
    log.addAnswer(learner, questionForChat(choice).prompt, "not sure");
    // The rubric is frozen once an answer exists, so the first mark cannot add it.
    const outcome = log.recordMark(learner, choice, { response: "9 m²", selectedOption: 1 });
    expect(outcome).toMatchObject({ status: "marked" });
    expect(marks().filter((row) => (row as { score: unknown }).score !== null)).toHaveLength(1);
  });
});
