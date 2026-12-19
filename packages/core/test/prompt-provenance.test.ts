// Each generated question and lesson records the prompt files that wrote it (#595).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadPrompt, PROMPTS_DIR } from "../src/prompts/prompts.js";
import { prepareShortAnswer } from "../src/questions/short-answer.js";
import { AttemptStore } from "../src/db/attempt-store.js";
import {
  ContentCache,
  type ContentKey,
  type CourseMap,
  type LessonSpec,
  openDatabase,
  prepareTextLesson,
  PromptRefs,
  type QuestionSpec,
  SHORT_ANSWER_PROMPTS,
  TEXT_LESSON_PROMPTS,
  TutorLog,
} from "../src/index.js";

const item = {
  id: "a",
  label: "Perimeter of a square",
  sourceQuote: "A square has four equal sides.",
  source: { fileName: "geometry.pdf", pages: [3] },
};

const check = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "What is the perimeter of a square with side 2 m?",
  itemIds: ["a"],
  rubric: [{ itemId: "a", marks: 1, criteria: "Give 8 m." }],
} satisfies QuestionSpec;

const lesson = {
  version: 1,
  format: "text",
  itemId: "a",
  prerequisites: { required: [], anyOf: [] },
  learnTogether: [],
  text: "Add the four equal sides.",
  check,
} satisfies LessonSpec;

function key(kind: "question" | "lesson", format: string): ContentKey {
  return {
    kind,
    itemIds: ["a"],
    format,
    origin: { type: "generated" },
    generatorVersion: "sha256:test",
  };
}

function setup() {
  const db = openDatabase(":memory:");
  const learner = new TutorLog(db).localLearner();
  return { learner, cache: new ContentCache(db), attempts: new AttemptStore(db) };
}

describe("prompt references", () => {
  it("name the files each generator sends", () => {
    expect(SHORT_ANSWER_PROMPTS).toEqual([{ name: "short-answer", version: 1 }]);
    expect(TEXT_LESSON_PROMPTS).toEqual([
      { name: "text-lesson", version: 1 },
      { name: "short-answer", version: 1 },
    ]);
    const short = prepareShortAnswer([item]);
    expect(short.prompts).toEqual(SHORT_ANSWER_PROMPTS);
    expect(short.request.system).toBe(loadPrompt("short-answer", 1).text);

    const map: CourseMap = { items: [item], edges: [], learnTogether: [] };
    const prepared = prepareTextLesson(map, item.id);
    expect(prepared.prompts).toEqual(TEXT_LESSON_PROMPTS);
    const [lessonRef, checkRef] = prepared.prompts;
    expect(prepared.lesson.system).toBe(loadPrompt(lessonRef!.name, lessonRef!.version).text);
    expect(prepared.check.system).toBe(loadPrompt(checkRef!.name, checkRef!.version).text);
  });

  it("reject empty, duplicate and malformed lists", () => {
    expect(() => PromptRefs.parse([])).toThrow();
    const ref = { name: "short-answer", version: 1 };
    expect(() => PromptRefs.parse([ref, ref])).toThrow(/distinct/);
    expect(() => PromptRefs.parse([{ name: "../x", version: 1 }])).toThrow();
    expect(() => PromptRefs.parse([{ name: "x", version: 0 }])).toThrow();
    expect(() => PromptRefs.parse([{ name: "x", version: 1, text: "t" }])).toThrow();
  });
});

describe("stored content", () => {
  it("keeps a question's prompts in the cache and on the question row it shows", () => {
    const { learner, cache, attempts } = setup();
    const id = cache.put(learner, key("question", "free-text"), {
      kind: "question",
      spec: check,
      difficulty: null,
      prompts: [...SHORT_ANSWER_PROMPTS],
    });
    expect(cache.prompts(learner, id)).toEqual(SHORT_ANSWER_PROMPTS);
    const { questionId } = cache.show(learner, id);
    expect(attempts.questionPrompts(learner, questionId)).toEqual(SHORT_ANSWER_PROMPTS);
  });

  it("keeps both of a lesson's prompts on its worded check", () => {
    const { learner, cache, attempts } = setup();
    const id = cache.put(learner, key("lesson", "text"), {
      kind: "lesson",
      spec: lesson,
      difficulty: null,
      prompts: [...TEXT_LESSON_PROMPTS],
    });
    const { questionId } = cache.show(learner, id);
    expect(attempts.questionPrompts(learner, questionId)).toEqual(TEXT_LESSON_PROMPTS);
  });

  it("records null for content that came from no prompt file", () => {
    const { learner, cache, attempts } = setup();
    const id = cache.put(learner, key("question", "free-text"), {
      kind: "question",
      spec: check,
      difficulty: 0,
    });
    expect(cache.prompts(learner, id)).toBeNull();
    expect(attempts.questionPrompts(learner, cache.show(learner, id).questionId)).toBeNull();
    const direct = attempts.addGeneratedQuestion(learner, { spec: check, difficulty: null });
    expect(attempts.questionPrompts(learner, direct)).toBeNull();
  });

  it("rejects an invalid prompt list before storing", () => {
    const { learner, cache } = setup();
    expect(() =>
      cache.put(learner, key("question", "free-text"), {
        kind: "question",
        spec: check,
        difficulty: null,
        prompts: [],
      }),
    ).toThrow();
    expect(cache.list(learner, key("question", "free-text"))).toEqual([]);
  });

  it("fails for an unknown question or entry", () => {
    const { learner, cache, attempts } = setup();
    expect(() => attempts.questionPrompts(learner, "missing")).toThrow(/No question/);
    expect(() => cache.prompts(learner, "missing")).toThrow(/No entry/);
  });
});

// A stored question names a prompt file by name and version. Every released
// prompt has a snapshot, so a snapshot without its file means a stored
// question can no longer be traced to its text.
describe("released prompt files", () => {
  const snapshots = readFileSync(
    join(import.meta.dirname, "__snapshots__", "prompts.test.ts.snap"),
    "utf8",
  );
  const released = [...snapshots.matchAll(/^exports\[`prompt files > (\S+\.v\d+\.txt) matches/gm)]
    .map((match) => match[1]!)
    .sort();
  const present = new Set(readdirSync(PROMPTS_DIR));

  it("are found in the snapshots", () => {
    expect(released).toContain("short-answer.v1.txt");
    expect(released).toContain("text-lesson.v1.txt");
  });

  it.each(released)("%s is still in the prompts folder", (file) => {
    expect(present.has(file)).toBe(true);
  });

  it("include every prompt a generator refers to", () => {
    for (const { name, version } of [...SHORT_ANSWER_PROMPTS, ...TEXT_LESSON_PROMPTS]) {
      expect(released).toContain(`${name}.v${version}.txt`);
    }
  });
});
