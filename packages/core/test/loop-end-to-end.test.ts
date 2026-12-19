// The whole study loop with scripted model replies (#94): extract a fixture
// course, pick an item, draft a question, mark an answer, store it, reload the
// belief and check the next pick changes because of that answer.

import { afterEach, expect, it, vi } from "vitest";
import {
  emptyMap,
  emptyStudentData,
  extractMap,
  FakeLlm,
  loadTunables,
  openDatabase,
  openPractice,
  pickPracticeItem,
  practiceBeliefs,
  practiceCourse,
  practiceSnapshot,
  TutorLog,
} from "../src/index.js";
import { PracticeStore } from "../src/db/practice-store.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

const draft = (prompt: string) =>
  JSON.stringify({
    difficulty: 0,
    question: {
      version: 1,
      format: "free-text",
      answerType: "text",
      prompt,
      itemIds: ["target"],
      rubric: [{ itemId: "target", marks: 2, criteria: "Private solution" }],
    },
  });
const fullMarks = JSON.stringify({
  parts: [{ itemId: "target", score: 1, feedback: "Correct.", markingConfidence: 1 }],
});
// cos(2π · 0.75) = 0, so every Thompson draw sits at the mean.
const atMean = () => 0.75;
afterEach(() => vi.restoreAllMocks());

it("runs extract, select, ask, mark, store and update, and the update changes the next pick", async () => {
  const tunables = await loadTunables();
  const fixture = geometryCourse();
  const data = emptyStudentData("dev");
  data.map = await extractMap(fixture.llm, fixture.documents, emptyMap(), { embedder: null });
  const items = data.map.items.filter((i) => i.sourceQuote && i.source);
  expect(items.length).toBeGreaterThan(1);

  // The app samples with Math.random; pin it so the trace is repeatable.
  vi.spyOn(Math, "random").mockImplementation(atMean);
  const db = openDatabase(":memory:");
  try {
    const llm = new FakeLlm([draft("First question"), fullMarks]);
    const snapshot = practiceSnapshot(data);
    const practice = await openPractice(db, llm, tunables, async () => data, snapshot);

    // Past the opening placement check (ADR-0147), so the selector picks.
    await practice.endPlacement();
    // Select and ask.
    const question = await practice.next();
    if ("done" in question) throw new Error("Expected a question");
    expect(question.prompt).toBe("First question");

    // Mark and store.
    const result = await practice.submit(question.token, "an answer", 4000);
    expect(result.score).toBe(1);
    const store = new PracticeStore(db, new TutorLog(db).localLearner(), snapshot);
    const history = store.history();
    expect(history).toHaveLength(1);
    const asked = history[0]!.itemId;
    expect(items.map((i) => i.id)).toContain(asked);

    // Reload the belief: a fully right answer raises the asked item's ability.
    const course = practiceCourse(items, []);
    const before = practiceBeliefs(course, [], tunables).get(asked)!;
    const after = practiceBeliefs(course, history, tunables).get(asked)!;
    expect(after.ability.mean).toBeGreaterThan(before.ability.mean);
    // The store has no retrieval verdict yet (#244), so the review is deferred.
    expect(after.memory).toBeUndefined();

    // Same clock and draws: with the answer the pick moves on; without it the
    // asked item still wins.
    const now = new Date(history[0]!.answeredAt.getTime() + 60_000);
    const pick = (h: typeof history) =>
      pickPracticeItem({ items, edges: [], history: h, tunables, now, random: atMean })!.itemId;
    expect(pick([])).toBe(asked);
    expect(pick(history)).not.toBe(asked);
  } finally {
    db.close();
  }
});
