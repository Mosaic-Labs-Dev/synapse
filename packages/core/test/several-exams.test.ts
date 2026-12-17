import { describe, expect, it } from "vitest";
import {
  DEFAULT_OPTIONS,
  activeExams,
  examTerms,
  loadTunables,
  scoreCandidates,
  settingsFromTunables,
} from "../src/index.js";
import type { CourseItem, ExamTerm, ItemBelief, PickContext } from "../src/index.js";

// ADR-0056: with several exams, an item's value is the sum over exams of
// importance x its marks on that exam x its chance on that exam's date.

const NOW = new Date(Date.UTC(2026, 11, 1, 9));
const days = (n: number) => new Date(NOW.getTime() + n * 24 * 60 * 60 * 1000);

function item(id: string, extra: Partial<CourseItem> = {}): CourseItem {
  return { id, marks: 1, difficulty: 0, prerequisites: [], dependents: [], ...extra };
}
const taught = (mean = 0): ItemBelief => ({ ability: { mean, uncertainty: 0.5 }, taught: true });

async function ctx(
  items: CourseItem[],
  beliefs: Record<string, ItemBelief>,
  extra: Partial<PickContext> = {},
): Promise<PickContext> {
  const settings = settingsFromTunables(await loadTunables());
  return {
    now: NOW,
    examDate: days(21),
    items: new Map(items.map((i) => [i.id, i])),
    beliefs: new Map(Object.entries(beliefs)),
    speedFactor: 1,
    focus: { gain: 1, accuracy: 1 },
    settings,
    options: { ...DEFAULT_OPTIONS, sampling: "mean" },
    random: Math.random,
    ...extra,
  };
}

const marksOf = (c: PickContext, id: string, format = "worded") =>
  scoreCandidates(c).find((s) => s.itemId === id && s.questionFormat === format)!;

describe("several exams (ADR-0056)", () => {
  it("one exam with importance 1 scores the same as the single exam date", async () => {
    const items = [item("a", { marks: 2 }), item("b")];
    const beliefs = { a: taught(), b: taught(1) };
    const single = scoreCandidates(await ctx(items, beliefs));
    const listed = scoreCandidates(
      await ctx(items, beliefs, { exams: [{ date: days(21), importance: 1 }] }),
    );
    expect(listed).toEqual(single);
  });

  it("adds the marks gained on each exam, weighted by importance", async () => {
    const items = [item("a")];
    const beliefs = { a: taught() };
    const near = marksOf(await ctx(items, beliefs, { examDate: days(10) }), "a").marksGained;
    const far = marksOf(await ctx(items, beliefs, { examDate: days(60) }), "a").marksGained;
    const exams: ExamTerm[] = [
      { date: days(10), importance: 2 },
      { date: days(60), importance: 0.5 },
    ];
    const both = marksOf(await ctx(items, beliefs, { exams }), "a").marksGained;
    expect(both).toBeCloseTo(2 * near + 0.5 * far, 12);
  });

  it("uses each exam's own marks; an item not on an exam earns nothing there", async () => {
    const items = [item("shared"), item("onlyA"), item("onlyB")];
    const beliefs = { shared: taught(), onlyA: taught(), onlyB: taught() };
    const exams: ExamTerm[] = [
      {
        date: days(20),
        importance: 1,
        marks: new Map([
          ["shared", 1],
          ["onlyA", 1],
        ]),
      },
      {
        date: days(20),
        importance: 1,
        marks: new Map([
          ["shared", 1],
          ["onlyB", 1],
        ]),
      },
    ];
    const c = await ctx(items, beliefs, { exams });
    const shared = marksOf(c, "shared").marksGained;
    const onlyA = marksOf(c, "onlyA").marksGained;
    expect(onlyA).toBeGreaterThan(0);
    expect(marksOf(c, "onlyB").marksGained).toBeCloseTo(onlyA, 12);
    // Shared material earns credit from both exams.
    expect(shared).toBeCloseTo(2 * onlyA, 12);
    expect(scoreCandidates(c)[0]!.itemId).toBe("shared");
  });

  it("raising one exam's importance moves its items up", async () => {
    const items = [item("x"), item("y")];
    const beliefs = { x: taught(), y: taught() };
    const exams = (vx: number, vy: number): ExamTerm[] => [
      { date: days(20), importance: vx, marks: new Map([["x", 1]]) },
      { date: days(20), importance: vy, marks: new Map([["y", 1]]) },
    ];
    expect(scoreCandidates(await ctx(items, beliefs, { exams: exams(3, 1) }))[0]!.itemId).toBe("x");
    expect(scoreCandidates(await ctx(items, beliefs, { exams: exams(1, 3) }))[0]!.itemId).toBe("y");
  });

  it("drops an exam once its date has passed", async () => {
    const items = [item("a")];
    const beliefs = { a: taught() };
    const onlyFuture = marksOf(
      await ctx(items, beliefs, { exams: [{ date: days(30), importance: 1 }] }),
      "a",
    ).marksGained;
    const withPast = marksOf(
      await ctx(items, beliefs, {
        exams: [
          { date: days(-1), importance: 5 },
          { date: days(30), importance: 1 },
        ],
      }),
      "a",
    ).marksGained;
    expect(withPast).toBeCloseTo(onlyFuture, 12);
    const allPast = await ctx(items, beliefs, { exams: [{ date: days(-1), importance: 1 }] });
    expect(activeExams(allPast)).toEqual([]);
    expect(scoreCandidates(allPast).every((s) => s.marksGained === 0)).toBe(true);
  });

  it("credits a prerequisite for what it unlocks on the exam that tests its dependent", async () => {
    const items = [
      item("base", { dependents: ["app"] }),
      item("app", { prerequisites: [{ itemId: "base" }] }),
    ];
    const beliefs = { base: taught(-0.5), app: taught(1) };
    const testsApp: ExamTerm = { date: days(20), importance: 1, marks: new Map([["app", 1]]) };
    const testsNothing: ExamTerm = { date: days(20), importance: 1, marks: new Map() };
    const credited = marksOf(await ctx(items, beliefs, { exams: [testsApp] }), "base").marksGained;
    const none = marksOf(await ctx(items, beliefs, { exams: [testsNothing] }), "base").marksGained;
    expect(credited).toBeGreaterThan(0);
    expect(none).toBe(0);
  });
});

describe("examTerms", () => {
  it("fills the default importance from C45 and keeps a given one", async () => {
    const tunables = await loadTunables();
    const terms = examTerms([{ date: days(5) }, { date: days(9), importance: 0.3 }], tunables);
    expect(terms[0]!.importance).toBe(tunables.number("C45"));
    expect(terms[1]!.importance).toBe(0.3);
  });

  it("rejects a negative importance or an invalid date", async () => {
    const tunables = await loadTunables();
    expect(() => examTerms([{ date: days(5), importance: -1 }], tunables)).toThrow(RangeError);
    expect(() => examTerms([{ date: new Date("nope") }], tunables)).toThrow(RangeError);
  });
});
