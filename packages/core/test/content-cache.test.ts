import { describe, expect, it, vi } from "vitest";
import {
  AttemptStore,
  ContentCache,
  type ContentKey,
  generatorVersion,
  type LessonSpec,
  type NumericalRule,
  openDatabase,
  type QuestionSpec,
  TutorLog,
} from "../src/index.js";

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
  itemIds: ["b", "a"],
  options: ["One", "Two"],
  correctOption: 1,
  rubric: [
    { itemId: "a", marks: 1, criteria: "Pick two." },
    { itemId: "b", marks: 1, criteria: "Pick two." },
  ],
} satisfies QuestionSpec;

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

const key = {
  kind: "question",
  itemIds: ["a", "b", "a"],
  format: "multiple-choice",
  origin: { type: "generated" },
  generatorVersion: version,
} satisfies ContentKey;

function setup() {
  const db = openDatabase(":memory:");
  const log = new TutorLog(db);
  const learner = log.localLearner();
  const other = addLearner(db);
  return { db, log, learner, other, cache: new ContentCache(db) };
}

function addLearner(db: ReturnType<typeof openDatabase>) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    id,
    now,
    now,
  );
  return id;
}

describe("ContentCache", () => {
  it("keeps the expression key private and returns it to the marker after display", () => {
    const { cache, learner } = setup();
    const spec = {
      ...check,
      answerType: "expression",
      expectedLatex: "4 \\times 2",
    } satisfies QuestionSpec;
    const expressionKey = { ...key, format: spec.format, itemIds: spec.itemIds };
    const id = cache.put(learner, expressionKey, { kind: "question", spec, difficulty: null });
    expect(cache.find(learner, expressionKey)?.display).not.toHaveProperty(
      "question.expectedLatex",
    );
    expect(cache.show(learner, id).display).not.toHaveProperty("question.expectedLatex");
    expect(cache.answerKey(learner, id)).toEqual({
      rubric: spec.rubric,
      expectedLatex: spec.expectedLatex,
    });
  });

  it("keeps each numerical rule private and in the stored rubric after display (#750)", () => {
    const { db, cache, learner } = setup();
    const rule = {
      source: "Derived: 4 × 2 m",
      value: { equals: "8" },
      precision: null,
      unit: { kind: "required", symbol: "m", conversions: [], acceptSiPrefixes: false },
    } satisfies NumericalRule;
    const spec = {
      ...check,
      itemIds: ["a", "b"],
      answerType: "numerical",
      rubric: [
        { itemId: "a", marks: 1, criteria: "Give 8 m.", numerical: rule },
        { itemId: "b", marks: 1, criteria: "Show the sum." },
      ],
    } satisfies QuestionSpec;
    const numericalKey = { ...key, format: spec.format, itemIds: spec.itemIds };
    const id = cache.put(learner, numericalKey, { kind: "question", spec, difficulty: null });
    expect(JSON.stringify(cache.find(learner, numericalKey)?.display)).not.toMatch(
      /"(?:numerical|rubric)":/,
    );
    const { questionId, display } = cache.show(learner, id);
    expect(display).toEqual({
      kind: "question",
      question: {
        version: 1,
        answerType: "numerical",
        format: "free-text",
        prompt: spec.prompt,
        itemIds: spec.itemIds,
      },
    });
    expect(cache.answerKey(learner, id)).toEqual({ rubric: spec.rubric });
    const parts = new AttemptStore(db).rubricParts(learner, questionId);
    expect(parts.map(({ id: _, ...part }) => part)).toStrictEqual(spec.rubric);
  });

  it("makes no model call on a hit", async () => {
    const { cache, learner } = setup();
    const generate = vi.fn(async () => ({
      kind: "question" as const,
      spec: choice,
      difficulty: 0,
    }));
    const first = await cache.prepare(learner, key, generate);
    const second = await cache.prepare(learner, { ...key, itemIds: ["b", "a"] }, generate);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(second.id).toBe(first.id);
  });

  it("misses when any key part changes", () => {
    const { cache, learner } = setup();
    cache.put(learner, key, { kind: "question", spec: choice, difficulty: null });
    expect(cache.find(learner, key)).toBeDefined();
    const changes: ContentKey[] = [
      { ...key, itemIds: ["a"] },
      { ...key, format: "free-text" },
      { ...key, origin: { type: "isomorph", paperPartId: "2024-q1a" } },
      {
        ...key,
        generatorVersion: generatorVersion({
          instructions: "Write one question.",
          schemaVersion: 1,
          model: "model-b",
          items: [{ id: "a", label: "A" }],
        }),
      },
      { ...key, kind: "lesson" },
    ];
    for (const changed of changes) expect(cache.find(learner, changed)).toBeUndefined();
  });

  it("changes the generator version with instructions, schema, model or item content", () => {
    const base = {
      instructions: "Write one question.",
      schemaVersion: 1,
      model: "model-a",
      items: [{ id: "a", label: "A" }],
    };
    const variants = [
      { ...base, instructions: "Write two questions." },
      { ...base, schemaVersion: 2 },
      { ...base, model: "model-b" },
      { ...base, items: [{ id: "a", label: "A, revised" }] },
    ];
    for (const variant of variants) expect(generatorVersion(variant)).not.toBe(version);
    expect(generatorVersion({ ...base })).toBe(version);
  });

  it("keeps learners apart", () => {
    const { cache, learner, other } = setup();
    const id = cache.put(learner, key, { kind: "question", spec: choice, difficulty: null });
    expect(cache.find(other, key)).toBeUndefined();
    expect(() => cache.show(other, id)).toThrow(/this learner/);
    expect(() => cache.answerKey(other, id)).toThrow(/this learner/);
  });

  it("deletes entries with their learner", () => {
    const { db, cache, learner, log } = setup();
    const id = cache.put(learner, key, { kind: "question", spec: choice, difficulty: null });
    cache.show(learner, id);
    cache.put(learner, key, { kind: "question", spec: choice, difficulty: null });
    log.deleteLearner(learner);
    expect(db.prepare("SELECT count(*) AS n FROM content_cache").get()).toEqual({ n: 0 });
  });

  it("records a new question ID when shown and never serves the entry again", () => {
    const { db, cache, learner } = setup();
    const id = cache.put(learner, key, { kind: "question", spec: choice, difficulty: 0.5 });
    const { questionId } = cache.show(learner, id);
    expect(questionId).not.toBe(id);
    expect(
      db.prepare("SELECT difficulty, source FROM questions WHERE id = ?").get(questionId),
    ).toEqual({
      difficulty: 0.5,
      source: "generated",
    });
    expect(cache.find(learner, key)).toBeUndefined();
    expect(() => cache.show(learner, id)).toThrow(/unshown/);

    const second = cache.put(learner, key, { kind: "question", spec: choice, difficulty: 0.5 });
    expect(cache.show(learner, second).questionId).not.toBe(questionId);
  });

  it("does not collide an isomorph with a generated question for the same items", () => {
    const { cache, learner } = setup();
    const isomorph: ContentKey = { ...key, origin: { type: "isomorph", paperPartId: "2024-q1a" } };
    const generated = cache.put(learner, key, { kind: "question", spec: choice, difficulty: null });
    const copy = cache.put(learner, isomorph, { kind: "question", spec: choice, difficulty: null });
    expect(cache.find(learner, key)?.id).toBe(generated);
    expect(cache.find(learner, isomorph)?.id).toBe(copy);
    expect(
      cache.find(learner, { ...isomorph, origin: { type: "isomorph", paperPartId: "q2" } }),
    ).toBe(undefined);
  });

  it("returns each entry's difficulty and lists unshown entries for a key", () => {
    const { cache, learner } = setup();
    const easy = cache.put(learner, key, { kind: "question", spec: choice, difficulty: -1 });
    const hard = cache.put(learner, key, { kind: "question", spec: choice, difficulty: 1.5 });
    // Both entries may share a millisecond, so their order in `list` isn't fixed.
    const listed = cache.list(learner, key).map(({ id, difficulty }) => ({ id, difficulty }));
    expect(listed).toHaveLength(2);
    expect(listed).toEqual(
      expect.arrayContaining([
        { id: easy, difficulty: -1 },
        { id: hard, difficulty: 1.5 },
      ]),
    );
    expect(cache.find(learner, key)).toMatchObject(listed[0]!);
    cache.show(learner, hard);
    expect(cache.list(learner, key).map(({ id }) => id)).toEqual([easy]);
  });

  it("generates once when two prepare calls for one key overlap (#604)", async () => {
    const { cache, learner } = setup();
    let calls = 0;
    let release = () => {};
    const generate = () => {
      calls++;
      return new Promise<{ kind: "question"; spec: QuestionSpec; difficulty: number }>(
        (resolve) => {
          release = () => resolve({ kind: "question", spec: choice, difficulty: 0 });
        },
      );
    };
    const first = cache.prepare(learner, key, generate);
    const second = cache.prepare(learner, { ...key, itemIds: ["b", "a"] }, generate);
    release();
    const [a, b] = await Promise.all([first, second]);
    expect(calls).toBe(1);
    expect(b).toBe(a);
    expect(cache.list(learner, key).map(({ id }) => id)).toEqual([a.id]);
  });

  it("generates again after an overlapping generation fails", async () => {
    const { cache, learner } = setup();
    let calls = 0;
    const failing = () => {
      calls++;
      return Promise.reject(new Error("model down"));
    };
    const first = cache.prepare(learner, key, failing);
    const second = cache.prepare(learner, key, failing);
    await expect(first).rejects.toThrow("model down");
    await expect(second).rejects.toThrow("model down");
    expect(calls).toBe(1);
    const entry = await cache.prepare(learner, key, async () => ({
      kind: "question",
      spec: choice,
      difficulty: 0,
    }));
    expect(cache.list(learner, key).map(({ id }) => id)).toEqual([entry.id]);
  });

  it("does not share a generation between learners", async () => {
    const { cache, learner, other } = setup();
    let calls = 0;
    const generate = async () => {
      calls++;
      return { kind: "question" as const, spec: choice, difficulty: 0 };
    };
    const [a, b] = await Promise.all([
      cache.prepare(learner, key, generate),
      cache.prepare(other, key, generate),
    ]);
    expect(calls).toBe(2);
    expect(a.id).not.toBe(b.id);
  });

  it("leaves the answer key out of the display read", () => {
    const { cache, learner } = setup();
    const id = cache.put(learner, key, { kind: "question", spec: choice, difficulty: null });
    const hit = cache.find(learner, key)!;
    expect(JSON.stringify(hit.display)).not.toMatch(/rubric|correctOption|Pick two/);
    expect(hit.display).toEqual({
      kind: "question",
      question: {
        version: 1,
        format: "multiple-choice",
        answerType: "single-choice",
        prompt: "Which is right?",
        itemIds: ["b", "a"],
        options: ["One", "Two"],
      },
    });
    expect(JSON.stringify(cache.show(learner, id).display)).not.toMatch(/rubric|correctOption/);
    expect(cache.answerKey(learner, id)).toEqual({ rubric: choice.rubric, correctOption: 1 });
  });

  it("stores a lesson and records its check when shown", () => {
    const { db, cache, learner } = setup();
    const lessonKey: ContentKey = { ...key, kind: "lesson", itemIds: ["a"], format: "text" };
    const id = cache.put(learner, lessonKey, { kind: "lesson", spec: lesson, difficulty: null });
    const hit = cache.find(learner, lessonKey)!;
    expect(JSON.stringify(hit.display)).not.toMatch(/rubric|Give 8 m/);
    expect(hit.display).toEqual({
      kind: "lesson",
      lesson: {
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
          prompt: check.prompt,
          itemIds: ["a"],
        },
      },
    });
    const { questionId } = cache.show(learner, id);
    expect(db.prepare("SELECT prompt FROM questions WHERE id = ?").get(questionId)).toEqual({
      prompt: check.prompt,
    });
    expect(cache.answerKey(learner, id)).toEqual({ rubric: check.rubric });
  });

  it("refuses content that doesn't match its key", () => {
    const { cache, learner } = setup();
    expect(() =>
      cache.put(
        learner,
        { ...key, itemIds: ["a"] },
        { kind: "question", spec: choice, difficulty: 0 },
      ),
    ).toThrow(/items/);
    expect(() =>
      cache.put(
        learner,
        { ...key, format: "free-text" },
        { kind: "question", spec: choice, difficulty: 0 },
      ),
    ).toThrow(/format/);
  });

  it("rolls back a failed show", () => {
    const { db, cache, learner } = setup();
    const id = cache.put(learner, key, { kind: "question", spec: choice, difficulty: null });
    db.prepare("UPDATE content_cache SET spec = '{}' WHERE id = ?").run(id);
    expect(() => cache.show(learner, id)).toThrow();
    expect(db.prepare("SELECT count(*) AS n FROM questions").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT shown_at FROM content_cache WHERE id = ?").get(id)).toEqual({
      shown_at: null,
    });
  });

  it("creates STRICT tables", () => {
    const { db } = setup();
    const sql = (
      db.prepare("SELECT sql FROM sqlite_master WHERE name = 'content_cache'").get() as {
        sql: string;
      }
    ).sql;
    expect(sql).toMatch(/\)\s*STRICT$/);
  });
});
