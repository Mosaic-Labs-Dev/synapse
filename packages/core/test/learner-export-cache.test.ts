import { describe, expect, it } from "vitest";
import {
  ContentCache,
  type ContentKey,
  exportLearner,
  generatorVersion,
  importLearner,
  type LessonSpec,
  openDatabase,
  type QuestionSpec,
  TutorLog,
} from "../src/index.js";

// Cached questions and lessons belong to their learner and travel with an export (#590, #150).

const version = generatorVersion({
  instructions: "Write one question.",
  schemaVersion: 1,
  model: "model-a",
  items: [{ id: "a", label: "A" }],
});

const choice = {
  version: 1,
  format: "multiple-choice",
  answerType: "single-choice",
  prompt: "Which is right?",
  itemIds: ["a", "b"],
  options: ["One", "Two"],
  correctOption: 1,
  rubric: [
    { itemId: "a", marks: 1, criteria: "Pick two." },
    { itemId: "b", marks: 1, criteria: "Pick two." },
  ],
} satisfies QuestionSpec;

const lesson = {
  version: 1,
  format: "text",
  itemId: "a",
  prerequisites: { required: [], anyOf: [] },
  learnTogether: [],
  text: "Add the four equal sides.",
  check: {
    version: 1,
    format: "free-text",
    answerType: "text",
    prompt: "What is the perimeter of a square with side 2 m?",
    itemIds: ["a"],
    rubric: [{ itemId: "a", marks: 1, criteria: "Give 8 m." }],
  },
} satisfies LessonSpec;

const questionKey = {
  kind: "question",
  itemIds: ["a", "b"],
  format: "multiple-choice",
  origin: { type: "generated" },
  generatorVersion: version,
} satisfies ContentKey;

const lessonKey = {
  kind: "lesson",
  itemIds: ["a"],
  format: "text",
  origin: { type: "generated" },
  generatorVersion: version,
} satisfies ContentKey;

describe("exporting a learner with cached content", () => {
  it("round-trips unshown and shown entries with their full spec", () => {
    const source = openDatabase(":memory:");
    const learner = new TutorLog(source).localLearner();
    const cache = new ContentCache(source);
    const unshown = cache.put(learner, questionKey, {
      kind: "question",
      spec: choice,
      difficulty: 0.5,
    });
    const shown = cache.put(learner, lessonKey, { kind: "lesson", spec: lesson, difficulty: null });
    cache.show(learner, shown);

    const exported = exportLearner(source, learner);
    expect(exported.tables.content_cache).toHaveLength(2);

    const target = openDatabase(":memory:");
    importLearner(target, JSON.parse(JSON.stringify(exported)));
    const imported = new ContentCache(target);
    expect(imported.list(learner, questionKey)).toEqual(cache.list(learner, questionKey));
    expect(imported.answerKey(learner, unshown)).toEqual({
      rubric: choice.rubric,
      correctOption: 1,
    });
    // A shown entry stays shown, so it is never served again after import.
    expect(imported.list(learner, lessonKey)).toEqual([]);
    expect(imported.answerKey(learner, shown)).toEqual(cache.answerKey(learner, shown));
    expect(target.prepare("SELECT * FROM content_cache ORDER BY id").all()).toEqual(
      source.prepare("SELECT * FROM content_cache ORDER BY id").all(),
    );
  });
});
