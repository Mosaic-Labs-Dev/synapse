import { expect, it } from "vitest";
import {
  loadTunables,
  learnerBeliefs,
  pickPracticeItem,
  pickStretchPart,
  practiceBeliefs,
  practiceCourse,
  type PracticeTurn,
  type SelectionLogEntry,
  type Tunables,
  withTopicLayer,
} from "../src/index.js";

// cos(2π · 0.75) = 0, so every Thompson draw sits at the mean.
const atMean = () => 0.75;
const now = new Date("2027-01-10T09:00:00Z");
const items = [{ id: "area" }, { id: "volume" }];

const recalled = { retrieval: "recalled" } as const;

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

it("starts memory only on clear unaided recall and marks attempted items as taught", async () => {
  const tunables = await loadTunables();
  const course = practiceCourse(items, []);
  const beliefs = practiceBeliefs(
    course,
    [{ ...turn("area", 1), evidence: recalled }, turn("volume", 0.5)],
    tunables,
  );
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

// B2 and C1 are unset in tunables.yaml (#306). The values below are synthetic
// test inputs that switch the topic layer on, not proposed settings.
function withValues(tunables: Tunables, values: Record<string, number>) {
  let overrides = {};
  for (const [id, value] of Object.entries(values))
    overrides = tunables.withOverride(overrides, id, "manual", value);
  return tunables.forStudent(overrides);
}

it("leaves replayed beliefs unchanged while B2 and C1 are unset", async () => {
  const tunables = await loadTunables();
  const topical = [
    { id: "area", topicId: "shapes" },
    { id: "volume", topicId: "shapes" },
  ];
  const edges = [{ from: "area", to: "volume" }];
  const history = [turn("area", 1), turn("volume", 0.5), turn("area", 0)];
  const beliefs = practiceBeliefs(practiceCourse(topical, edges), history, tunables);
  expect(withTopicLayer(beliefs, topical, edges, history, tunables)).toEqual(beliefs);
});

it("shifts an untested item's estimate from a tested prerequisite once C1 is set", async () => {
  const defaults = await loadTunables();
  const tunables = withValues(defaults, { B2: 0.5, C1: 0.5 });
  const topical = [
    { id: "area", topicId: "rectangles" },
    { id: "volume", topicId: "cuboids" },
  ];
  const edges = [{ from: "area", to: "volume" }];
  const history = [turn("area", 1)];
  const beliefs = practiceBeliefs(practiceCourse(topical, edges), history, tunables);
  const shared = withTopicLayer(beliefs, topical, edges, history, tunables);
  const shift = beliefs.get("area")!.ability.mean - beliefs.get("volume")!.ability.mean;
  expect(shift).toBeGreaterThan(0);
  expect(shared.get("volume")!.ability.mean).toBeCloseTo(
    beliefs.get("volume")!.ability.mean + 0.5 * shift,
  );
  expect(shared.get("volume")!.taught).toBe(false);

  // The pick sees the shifted estimate: volume looks likelier to be right.
  const chance = (t: Tunables) => {
    const entries: SelectionLogEntry[] = [];
    pickPracticeItem({
      items: topical,
      edges,
      history,
      tunables: t,
      now,
      random: atMean,
      log: (e) => entries.push(e),
    });
    return entries[0]!.candidates.find((c) => c.itemId === "volume")!.chanceRightNow;
  };
  expect(chance(tunables)).toBeGreaterThan(chance(defaults));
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

const stretch = [
  { fileName: "2024.pdf", partId: "q3b" },
  { fileName: "2024.pdf", partId: "q4" },
];

it("never offers a stretch part while C109 is unset or 0", async () => {
  const tunables = await loadTunables();
  expect(tunables.sourceOf("C109")).toBe("unset");
  expect(pickStretchPart({ parts: stretch, tunables, random: () => 0 })).toBeUndefined();
  const zero = tunables.forStudent({
    C109: { manual: { value: 0, setAt: now.toISOString() } },
  });
  expect(pickStretchPart({ parts: stretch, tunables: zero, random: () => 0 })).toBeUndefined();
});

it("offers a stretch part at the set chance and only when there are parts", async () => {
  const tunables = (await loadTunables()).forStudent({
    C109: { manual: { value: 0.25, setAt: now.toISOString() } },
  });
  const draws = [0.1, 0.99];
  expect(pickStretchPart({ parts: stretch, tunables, random: () => draws.shift()! })).toEqual(
    stretch[1],
  );
  expect(pickStretchPart({ parts: stretch, tunables, random: () => 0.5 })).toBeUndefined();
  expect(pickStretchPart({ parts: [], tunables, random: () => 0 })).toBeUndefined();
});

it("leaves every item's marks and estimate unchanged by stretch parts", async () => {
  const base = await loadTunables();
  const on = base.forStudent({ C109: { manual: { value: 1, setAt: now.toISOString() } } });
  const history = [turn("area", 1)];
  const before = learnerBeliefs(items, [], history, base);
  expect(pickStretchPart({ parts: stretch, tunables: on, random: () => 0 })).toBeDefined();
  expect(learnerBeliefs(items, [], history, on)).toEqual(before);
  expect(practiceCourse(items, []).get("area")!.marks).toBe(0.5);
});
