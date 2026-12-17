import { describe, expect, it } from "vitest";
import {
  DEFAULT_OPTIONS,
  chanceCorrect,
  hopsFrom,
  loadTunables,
  pickNext,
  scoreCandidates,
  settingsFromTunables,
} from "../src/index.js";
import type {
  CourseItem,
  ItemBelief,
  PickContext,
  SelectorOptions,
  SelectorSettings,
} from "../src/index.js";

const NOW = new Date(Date.UTC(2026, 11, 1, 9));
const days = (n: number) => new Date(NOW.getTime() + n * 24 * 60 * 60 * 1000);

function item(id: string, extra: Partial<CourseItem> = {}): CourseItem {
  return { id, marks: 1, difficulty: 0, prerequisites: [], dependents: [], ...extra };
}

const taught = (mean = 0, uncertainty = 0.5): ItemBelief => ({
  ability: { mean, uncertainty },
  taught: true,
});

let settings: SelectorSettings;
async function ctx(
  items: CourseItem[],
  beliefs: Record<string, ItemBelief>,
  options: Partial<SelectorOptions> = {},
  extra: Partial<PickContext> = {},
): Promise<PickContext> {
  settings ??= settingsFromTunables(await loadTunables());
  return {
    now: NOW,
    examDate: days(21),
    items: new Map(items.map((i) => [i.id, i])),
    beliefs: new Map(Object.entries(beliefs)),
    speedFactor: 1,
    focus: { gain: 1, accuracy: 1 },
    settings,
    options: { ...DEFAULT_OPTIONS, sampling: "mean", ...options },
    random: Math.random,
    ...extra,
  };
}

describe("selector score (ADR-0051)", () => {
  it("returns candidates best first, score = marks gained / minutes", async () => {
    const c = await ctx([item("a"), item("b", { marks: 3 })], { a: taught(), b: taught() });
    const scored = scoreCandidates(c);
    for (let i = 1; i < scored.length; i++) {
      expect(scored[i - 1]!.score).toBeGreaterThanOrEqual(scored[i]!.score);
    }
    for (const cand of scored) expect(cand.score).toBeCloseTo(cand.marksGained / cand.minutes, 12);
    expect(pickNext(c)!.itemId).toBe("b");
  });

  it("offers lessons for untaught items and questions for taught ones", async () => {
    const c = await ctx([item("new"), item("old")], {
      new: { ability: { mean: 0, uncertainty: 1.5 }, taught: false },
      old: taught(),
    });
    const scored = scoreCandidates(c);
    expect(scored.filter((s) => s.itemId === "new").every((s) => s.lessonFormat)).toBe(true);
    expect(scored.filter((s) => s.itemId === "old").some((s) => s.lessonFormat)).toBe(false);
  });

  it("values a review of a fading memory, and less once it is fresh", async () => {
    settings ??= settingsFromTunables(await loadTunables());
    const fsrs = settings.fsrs;
    const learned = fsrs.review(undefined, "good", days(-10), 0.9);
    const fresh = fsrs.review(undefined, "good", NOW, 0.9);
    const c = await ctx(
      [item("fading"), item("fresh")],
      { fading: { ...taught(2), memory: learned }, fresh: { ...taught(2), memory: fresh } },
      { projection: "v0" },
    );
    const best = (id: string) => scoreCandidates(c).find((s) => s.itemId === id)!;
    expect(best("fading").marksGained).toBeGreaterThan(0);
    expect(best("fading").marksGained).toBeGreaterThan(best("fresh").marksGained);
  });

  it("projection version 1 expects planned reviews to keep recall up", async () => {
    settings ??= settingsFromTunables(await loadTunables());
    const memory = settings.fsrs.review(undefined, "good", days(-2), 0.9);
    const beliefs = { a: { ...taught(2), memory } };
    const v0 = scoreCandidates(await ctx([item("a")], beliefs, { projection: "v0" }))[0]!;
    const v1 = scoreCandidates(await ctx([item("a")], beliefs, { projection: "v1" }))[0]!;
    expect(v0.marksGained).not.toBeCloseTo(v1.marksGained, 6);
  });

  it("credits a prerequisite for the marks it unlocks (ADR-0052)", async () => {
    const items = [
      item("base", { marks: 0.1, dependents: ["app"] }),
      item("app", { marks: 5, prerequisites: [{ itemId: "base" }] }),
    ];
    const beliefs = { base: taught(-0.5), app: taught(1) };
    const withCredit = scoreCandidates(await ctx(items, beliefs)).find((s) => s.itemId === "base")!;
    const without = scoreCandidates(await ctx(items, beliefs, { prerequisiteCredit: false })).find(
      (s) => s.itemId === "base",
    )!;
    expect(withCredit.marksGained).toBeGreaterThan(without.marksGained * 5);
  });

  it("skips items whose prerequisites are very unlikely to be known (C39)", async () => {
    const items = [
      item("base", { dependents: ["app"] }),
      item("app", { prerequisites: [{ itemId: "base" }] }),
    ];
    const c = await ctx(items, { base: taught(-6, 0.1), app: taught() });
    expect(scoreCandidates(c).some((s) => s.itemId === "app")).toBe(false);
  });

  it("treats an OR group as needing any one alternative (A8)", async () => {
    const make = (group?: string) => [
      item("x", { dependents: ["app"] }),
      item("y", { dependents: ["app"] }),
      item("app", {
        marks: 5,
        prerequisites: [
          { itemId: "x", ...(group ? { anyOfGroup: group } : {}) },
          { itemId: "y", ...(group ? { anyOfGroup: group } : {}) },
        ],
      }),
    ];
    const beliefs = { x: taught(0), y: taught(0), app: taught(0) };
    const and = scoreCandidates(await ctx(make(), beliefs)).find((s) => s.itemId === "app")!;
    const or = scoreCandidates(await ctx(make("g"), beliefs)).find((s) => s.itemId === "app")!;
    expect(or.marksGained).toBeGreaterThan(and.marksGained);
  });

  it("adds re-orientation time for distant items (ADR-0065)", async () => {
    const items = [
      item("a", { dependents: ["b"] }),
      item("b", { prerequisites: [{ itemId: "a" }] }),
      item("far"),
    ];
    const map = new Map(items.map((i) => [i.id, i]));
    const hops = hopsFrom("a", map, 3);
    expect(hops.get("b")).toBe(1);
    expect(hops.has("far")).toBe(false);
    const c = await ctx(
      items,
      { a: taught(), b: taught(), far: taught() },
      {},
      {
        hopsFromPrevious: hops,
      },
    );
    const worded = (id: string) =>
      scoreCandidates(c).find((s) => s.itemId === id && s.questionFormat === "worded")!;
    expect(worded("far").minutes - worded("b").minutes).toBeCloseTo(2 * settings.minutesPerHop, 9);
  });

  it("samples abilities with Thompson sampling, reproducibly from the seed", async () => {
    const seeded = (seed: number) => () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const items = [item("a"), item("b")];
    const beliefs = { a: taught(0, 1.5), b: taught(0, 1.5) };
    const first = await ctx(items, beliefs, { sampling: "thompson" }, { random: seeded(7) });
    const again = await ctx(items, beliefs, { sampling: "thompson" }, { random: seeded(7) });
    expect(scoreCandidates(first)).toEqual(scoreCandidates(again));
  });

  it("lower focus lowers the learning gain (ADR-0060)", async () => {
    const items = [item("a")];
    const beliefs = { a: taught(0) };
    const fresh = scoreCandidates(await ctx(items, beliefs))[0]!;
    const tired = scoreCandidates(
      await ctx(items, beliefs, {}, { focus: { gain: 0.5, accuracy: 1 } }),
    )[0]!;
    expect(tired.marksGained).toBeLessThan(fresh.marksGained);
  });
});

describe("first answer after a lesson (#228)", () => {
  it("uses the taught ability for the chance of a right answer", async () => {
    const c = await ctx([item("new")], {
      new: { ability: { mean: 0, uncertainty: 1.5 }, taught: false },
    });
    const before = chanceCorrect(0, {
      difficulty: 0,
      discrimination: c.settings.discrimination,
      guessing: 0,
    });
    const lessons = scoreCandidates(c).filter((s) => s.lessonFormat);
    expect(lessons.length).toBeGreaterThan(0);
    for (const lesson of lessons) expect(lesson.chanceRightNow).toBeGreaterThan(before);
  });
});
