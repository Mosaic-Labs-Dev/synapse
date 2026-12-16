import { describe, expect, it } from "vitest";
import {
  completeJson,
  emptyStudentData,
  FakeLlm,
  MemoryStore,
  Question,
  QuestionQueue,
  QuestionSpec,
  questionForChat,
} from "../src/index.js";

const working = { itemId: "area", criteria: "Multiply the side lengths", marks: 2 };
const unit = { itemId: "unit", criteria: "Give square metres", marks: 1 };

const written = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "What is the area of a square of side 3 m? Include the unit.",
  itemIds: ["area", "unit"],
  rubric: [unit, working],
} satisfies QuestionSpec;

const choice = {
  ...written,
  format: "multiple-choice",
  answerType: "single-choice",
  options: ["3 m", "6 m²", "9 m²"],
  correctOption: 2,
} satisfies QuestionSpec;
const metadata = { id: "q", createdAt: "2026-12-16T00:00:00Z", difficulty: null };

describe("QuestionSpec", () => {
  it("binds parts by item ID, independently of order, for either format", () => {
    expect(QuestionSpec.parse(written)).toStrictEqual(written);
    expect(QuestionSpec.parse(choice)).toStrictEqual(choice);
    const first = { ...choice, options: ["9 m²", "3 m"], correctOption: 0 };
    expect(QuestionSpec.parse(first)).toStrictEqual(first);
    expect(Question.parse({ ...metadata, ...choice })).toStrictEqual({ ...metadata, ...choice });
  });

  it.each([
    { version: undefined },
    { version: 2 },
    { version: "1" },
    { prompt: "  " },
    { format: "other" },
    { answerType: undefined },
    { answerType: "single-choice" },
    { options: ["one", "two"] },
    { correctOption: 0 },
    { itemIds: [] },
    { itemIds: ["area", "area"] },
    { itemIds: ["  "], rubric: [{ ...unit, itemId: "  " }] },
    { rubric: [] },
    { rubric: [unit] },
    { rubric: [unit, unit] },
    { rubric: [unit, { ...working, itemId: "unrelated" }] },
    { rubric: [unit, working, { ...working, itemId: "extra" }] },
    { rubric: [unit, { ...working, marks: 0 }] },
    { rubric: [unit, { ...working, marks: Infinity }] },
    { rubric: [unit, { ...working, criteria: "\t" }] },
    { rubric: [unit, { ...working, unexpected: true }] },
  ])("rejects malformed free-text specs %o", (change) => {
    const invalid = { ...written, ...change };
    expect(QuestionSpec.safeParse(invalid).success).toBe(false);
    expect(QuestionQueue.safeParse([{ ...metadata, ...invalid }]).success).toBe(false);
  });

  it.each([
    { answerType: "text" },
    { options: undefined },
    { options: [] },
    { options: ["9 m²"], correctOption: 0 },
    { options: ["a", "b", " a "] },
    { options: ["a", "", "b"] },
    { correctOption: undefined },
    { correctOption: -1 },
    { correctOption: 0.5 },
    { correctOption: 3 },
  ])("rejects incompatible choices %o", (change) => {
    const invalid = { ...choice, ...change };
    expect(QuestionSpec.safeParse(invalid).success).toBe(false);
    expect(Question.safeParse({ ...metadata, ...invalid }).success).toBe(false);
  });

  it("lets a generator retry a missing rubric part", async () => {
    const llm = new FakeLlm([
      JSON.stringify({ ...written, rubric: [unit] }),
      JSON.stringify(written),
    ]);
    const result = await completeJson(llm, { messages: [] }, QuestionSpec);
    expect(result).toStrictEqual(written);
    expect(llm.requests[1]?.messages.at(-1)?.content).toContain("one rubric part per item");
  });

  it("keeps earlier questions and new specs side by side without changing either", async () => {
    const store = new MemoryStore();
    const data = emptyStudentData("student");
    const { version: _version, answerType: _answer, ...earlier } = written;
    data.queue.push({ ...metadata, ...earlier }, { ...metadata, ...choice, id: "q2" });
    await store.save(data);
    expect((await store.load("student"))?.queue).toStrictEqual(data.queue);
    expect(QuestionQueue.safeParse([{ ...metadata, ...earlier, version: 1 }]).success).toBe(false);
    expect(QuestionQueue.safeParse([{ ...metadata, ...earlier, version: 2 }]).success).toBe(false);
    expect(QuestionQueue.safeParse([choice]).success).toBe(false);
    expect(Question.safeParse({ ...metadata, ...earlier, rubric: [unit] }).success).toBe(false);
    expect(Question.safeParse({ ...metadata, ...earlier, format: "multiple-choice" }).success).toBe(
      false,
    );
  });

  it("preserves untagged legacy entries but rejects a partially tagged record", () => {
    const { version, answerType, ...legacy } = choice;
    const old = { ...metadata, ...legacy, rubric: [] };
    expect(QuestionQueue.parse([old])).toStrictEqual([old]);
    expect(Question.safeParse(old).success).toBe(false);
    expect(QuestionSpec.safeParse(legacy).success).toBe(false);
    // With a complete rubric, either missing tag alone must still fail.
    for (const partial of [
      { ...legacy, version },
      { ...legacy, answerType },
    ]) {
      expect(QuestionSpec.safeParse(partial).success).toBe(false);
      expect(QuestionQueue.safeParse([{ ...metadata, ...partial }]).success).toBe(false);
    }
  });

  it("requires item tags even on an unversioned queue entry", () => {
    const { version: _version, answerType: _answer, itemIds: _ids, ...untagged } = written;
    expect(QuestionQueue.safeParse([{ ...metadata, ...untagged }]).success).toBe(false);
    expect(QuestionSpec.safeParse({ ...written, itemIds: undefined }).success).toBe(false);
  });

  it("keeps prompt text and formatting without copying marking fields", () => {
    expect(questionForChat(written.prompt)).toStrictEqual({ prompt: written.prompt });
    expect(questionForChat(written)).toStrictEqual({ format: "free-text", prompt: written.prompt });
    expect(questionForChat(choice)).toStrictEqual({
      format: "multiple-choice",
      prompt: written.prompt + "\n1. 3 m\n2. 6 m²\n3. 9 m²",
    });
  });
});
