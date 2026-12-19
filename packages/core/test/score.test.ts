import { describe, expect, it } from "vitest";
import {
  ALL_FORMATS,
  DEFAULT_OPTIONS,
  LESSON_FORMATS,
  MARKED_PRACTICE_FORMATS,
  PRACTICE_FORMATS,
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

describe("item and format pairs (#171)", () => {
  const untaught: ItemBelief = { ability: { mean: 0, uncertainty: 1.5 }, taught: false };

  it("scores one candidate per item and format by default", async () => {
    const c = await ctx([item("new"), item("old")], { new: untaught, old: taught() });
    const scored = scoreCandidates(c);
    const lessons = scored.filter((s) => s.itemId === "new").map((s) => s.lessonFormat);
    const questions = scored.filter((s) => s.itemId === "old").map((s) => s.questionFormat);
    expect(lessons.sort()).toEqual([...LESSON_FORMATS].sort());
    expect(questions.sort()).toEqual([...PRACTICE_FORMATS].sort());
    expect(scoreCandidates({ ...c, formats: ALL_FORMATS })).toEqual(scored);
  });

  it("offers only the formats the front end can present", async () => {
    const c = await ctx([item("new"), item("old")], { new: untaught, old: taught() });
    const scored = scoreCandidates({ ...c, formats: MARKED_PRACTICE_FORMATS });
    expect(scored.map((s) => [s.itemId, s.lessonFormat, s.questionFormat])).toEqual(
      expect.arrayContaining([
        ["new", "text", "worded"],
        ["old", undefined, "worded"],
      ]),
    );
    expect(scored).toHaveLength(2);
  });

  it("scores each pair on its own, so a restriction keeps the same pair scores", async () => {
    const c = await ctx([item("new"), item("old")], { new: untaught, old: taught() });
    const all = scoreCandidates(c);
    const some = scoreCandidates({
      ...c,
      formats: { questions: ["multiple-choice", "card"], lessons: ["worked-example"] },
    });
    for (const pair of some) {
      const same = all.find(
        (s) =>
          s.itemId === pair.itemId &&
          s.questionFormat === pair.questionFormat &&
          s.lessonFormat === pair.lessonFormat,
      );
      expect(same).toEqual(pair);
    }
    expect(some.map((s) => s.lessonFormat ?? s.questionFormat).sort()).toEqual(
      ["card", "multiple-choice", "worked-example"].sort(),
    );
  });

  it("picks the item whose best offered pair scores highest", async () => {
    const c = await ctx([item("new"), item("old")], { new: untaught, old: taught() });
    const formats = {
      questions: ["open-ended", "drawing"],
      lessons: ["faded-worked-example"],
    } as const;
    const best = scoreCandidates({ ...c, formats })[0]!;
    expect(pickNext({ ...c, formats })).toEqual(best);
    const expected = scoreCandidates(c)
      .filter((s) =>
        s.lessonFormat
          ? s.lessonFormat === "faded-worked-example"
          : formats.questions.some((q) => q === s.questionFormat),
      )
      .sort((a, b) => b.score - a.score)[0];
    expect(best).toEqual(expected);
  });

  it("leaves untaught items out when no lesson format can be shown", async () => {
    const c = await ctx([item("new"), item("old")], { new: untaught, old: taught() });
    const scored = scoreCandidates({ ...c, formats: { questions: ["worded"], lessons: [] } });
    expect(scored.map((s) => s.itemId)).toEqual(["old"]);
  });
});
