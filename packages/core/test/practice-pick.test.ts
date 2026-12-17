import { expect, it } from "vitest";
import {
  loadTunables,
  pickPracticeItem,
  practiceBeliefs,
  practiceCourse,
  type PracticeTurn,
  type SelectionLogEntry,
} from "../src/index.js";

// cos(2π · 0.75) = 0, so every Thompson draw sits at the mean.
const atMean = () => 0.75;
const now = new Date("2027-01-10T09:00:00Z");
const items = [{ id: "area" }, { id: "volume" }];

function turn(itemId: string, score: number, minutesAgo = 5): PracticeTurn {
  return {
    itemId,
    score,
    question: { id: `q-${itemId}-${score}`, format: "free-text", difficulty: 0 },
    answeredAt: new Date(now.getTime() - minutesAgo * 60_000),
  };
}

it("gives every item equal marks before any past paper and links prerequisites", () => {
  const course = practiceCourse(items, [{ from: "area", to: "volume" }]);
  expect(course.get("area")).toMatchObject({ marks: 0.5, difficulty: 0, dependents: ["volume"] });
  expect(course.get("volume")!.prerequisites).toEqual([{ itemId: "area" }]);
});

it("starts memory only on a fully right answer and marks attempted items as taught", async () => {
  const tunables = await loadTunables();
  const course = practiceCourse(items, []);
  const beliefs = practiceBeliefs(course, [turn("area", 1), turn("volume", 0.5)], tunables);
  expect(beliefs.get("area")).toMatchObject({ taught: true, memory: expect.any(Object) });
  expect(beliefs.get("volume")!.taught).toBe(true);
  expect(beliefs.get("volume")!.memory).toBeUndefined();
});

it("raises ability after a right answer and lowers it after a wrong one", async () => {
  const tunables = await loadTunables();
  const course = practiceCourse(items, []);
  const right = practiceBeliefs(course, [turn("area", 1)], tunables).get("area")!;
  const wrong = practiceBeliefs(course, [turn("area", 0)], tunables).get("area")!;
  expect(right.ability.mean).toBeGreaterThan(wrong.ability.mean);
});

it("rejects history for an item outside the course", async () => {
  const tunables = await loadTunables();
  expect(() => practiceBeliefs(practiceCourse(items, []), [turn("other", 1)], tunables)).toThrow();
});

it("moves on from an item just answered fully right", async () => {
  const tunables = await loadTunables();
  const pick = pickPracticeItem({
    items,
    edges: [],
    history: [turn("area", 1, 1)],
    tunables,
    now,
    examDate: new Date("2027-06-01T09:00:00Z"),
    random: atMean,
  });
  expect(pick?.itemId).toBe("volume");
});

it("picks without an exam date and returns nothing for an empty course", async () => {
  const tunables = await loadTunables();
  const input = { edges: [], history: [], tunables, now, random: atMean };
  expect(pickPracticeItem({ ...input, items })?.itemId).toMatch(/area|volume/u);
  expect(pickPracticeItem({ ...input, items: [] })).toBeUndefined();
});

it("gives the first turn on an item the lesson gain rather than the practice step", async () => {
  const tunables = await loadTunables();
  const course = practiceCourse(items, []);
  const once = practiceBeliefs(course, [turn("area", 0.5)], tunables).get("area")!;
  const twice = practiceBeliefs(course, [turn("area", 0.5), turn("area", 0.5)], tunables).get(
    "area",
  )!;
  expect(once.taught).toBe(true);
  expect(twice.ability.mean).not.toBe(once.ability.mean);
});

it("weights items by tagged past papers on top of the even prior", () => {
  const even = practiceCourse(items, []);
  expect(even.get("area")!.marks).toBe(even.get("volume")!.marks);
  const weighted = practiceCourse(items, [], [{ area: 1 }], 1);
  // κ = 1 paper split evenly, plus one paper all on area: 1.5 / 2 against 0.5 / 2.
  expect(weighted.get("area")!.marks).toBeCloseTo(0.75);
  expect(weighted.get("volume")!.marks).toBeCloseTo(0.25);
  // Shares for items outside the course are ignored.
  expect(practiceCourse(items, [], [{ other: 1 }], 1).get("area")!.marks).toBeCloseTo(0.5);
});

it("ranks items only over the formats marked practice can show", async () => {
  const tunables = await loadTunables();
  const entries: SelectionLogEntry[] = [];
  const pick = pickPracticeItem({
    items,
    edges: [],
    history: [turn("area", 0.5)],
    tunables,
    now,
    random: atMean,
    log: (entry) => entries.push(entry),
  });
  const candidates = entries[0]!.candidates;
  // One candidate per item: no video, drawing or worked-example pairs.
  expect(candidates).toHaveLength(items.length);
  for (const c of candidates) {
    expect(c.questionFormat).toBe("worded");
    expect(c.lessonFormat === undefined || c.lessonFormat === "text").toBe(true);
  }
  expect(pick).toEqual(candidates[0]);
});
