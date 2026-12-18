import { expect, it } from "vitest";
import {
  Fsrs,
  gradeReview,
  loadTunables,
  practiceCourse,
  replayPractice,
  type PracticeTurn,
} from "../src/index.js";

const t0 = new Date("2027-01-10T09:00:00Z");
const day = (n: number) => new Date(t0.getTime() + n * 86_400_000);
const items = [{ id: "area" }, { id: "volume" }];
const course = practiceCourse(items, []);

function turn(over: Partial<PracticeTurn> & { itemId?: string } = {}): PracticeTurn {
  return {
    itemId: "area",
    score: 1,
    question: { id: "q", format: "free-text", difficulty: 0 },
    answeredAt: t0,
    ...over,
  };
}
const recalled = { retrieval: "recalled", helped: false } as const;

it("grades only clear evidence and names every deferral", () => {
  expect(gradeReview({ retrieval: "recalled", helped: false })).toEqual({ grade: "good" });
  expect(gradeReview({ retrieval: "recalled" }).deferred).toBe("help-unknown");
  expect(gradeReview({ retrieval: "failed" })).toEqual({ grade: "again" });
  expect(gradeReview({ retrieval: "failed", helped: true })).toEqual({ grade: "again" });
  expect(gradeReview({ retrieval: "failed", guessed: true })).toEqual({ grade: "again" });
  expect(gradeReview(undefined).deferred).toBe("no-retrieval-evidence");
  expect(gradeReview({ helped: false }).deferred).toBe("no-retrieval-evidence");
  expect(gradeReview({ retrieval: "recalled", helped: true }).deferred).toBe("assisted-success");
  expect(gradeReview({ retrieval: "recalled", helped: false, guessed: true }).deferred).toBe(
    "guessed-response",
  );
  expect(gradeReview({ retrieval: "recalled", helped: false, contested: true }).deferred).toBe(
    "contested-mark",
  );
});

it("does not read a missing guess flag as a guess, nor a missing help flag as no help", async () => {
  const tunables = await loadTunables();
  const known = replayPractice(course, [turn({ evidence: recalled })], tunables);
  expect(known.beliefs.get("area")!.memory).toBeDefined();
  expect(known.deferred).toEqual([]);
  // Recalled with help not known is not independent recall: no Good, no memory.
  const unknown = replayPractice(course, [turn({ evidence: { retrieval: "recalled" } })], tunables);
  expect(unknown.beliefs.get("area")!.memory).toBeUndefined();
  expect(unknown.deferred).toEqual([{ turn: 0, itemId: "area", reason: "help-unknown" }]);
});

it("defers a review without evidence and records why, leaving memory unchanged", async () => {
  const tunables = await loadTunables();
  const fsrs = Fsrs.fromTunables(tunables);
  const first = turn({ evidence: recalled });
  const start = replayPractice(course, [first], tunables).beliefs.get("area")!.memory!;
  for (const evidence of [
    undefined,
    { retrieval: "recalled", helped: true } as const,
    { retrieval: "recalled", helped: false, guessed: true } as const,
  ]) {
    const r = replayPractice(
      course,
      [first, turn({ answeredAt: day(3), evidence, score: evidence ? 1 : 0.5 })],
      tunables,
    );
    expect(r.beliefs.get("area")!.memory).toEqual(start);
    expect(r.deferred).toHaveLength(1);
    expect(r.deferred[0]).toMatchObject({ turn: 1, itemId: "area" });
  }
  expect(start).toEqual(fsrs.review(undefined, "good", t0, tunables.number("B7")));
});

it("applies Good and Again with the B6 weights at each answer time", async () => {
  const tunables = await loadTunables();
  const fsrs = Fsrs.fromTunables(tunables);
  const retention = tunables.number("B7");
  const r = replayPractice(
    course,
    [
      turn({ evidence: recalled }),
      turn({ answeredAt: day(2), score: 0, evidence: { retrieval: "failed" } }),
      turn({ answeredAt: day(5), evidence: recalled }),
    ],
    tunables,
  );
  let m = fsrs.review(undefined, "good", t0, retention);
  m = fsrs.review(m, "again", day(2), retention);
  m = fsrs.review(m, "good", day(5), retention);
  expect(r.beliefs.get("area")!.memory).toEqual(m);
});

it("counts a failure despite help once, and a same-day repeat as its own review", async () => {
  const tunables = await loadTunables();
  const fsrs = Fsrs.fromTunables(tunables);
  const retention = tunables.number("B7");
  const failed = { retrieval: "failed", helped: true } as const;
  const sameDay = new Date(t0.getTime() + 3_600_000);
  const r = replayPractice(
    course,
    [turn({ evidence: recalled }), turn({ answeredAt: sameDay, score: 0, evidence: failed })],
    tunables,
  );
  const m = fsrs.review(fsrs.review(undefined, "good", t0, retention), "again", sameDay, retention);
  expect(r.beliefs.get("area")!.memory).toEqual(m);
  expect(r.deferred).toEqual([]);
});

it("starts no memory before the first clear recall", async () => {
  const tunables = await loadTunables();
  const r = replayPractice(
    course,
    [turn({ score: 0, evidence: { retrieval: "failed" } }), turn({ answeredAt: day(1) })],
    tunables,
  );
  expect(r.beliefs.get("area")!.memory).toBeUndefined();
});

it("skips a turn with no part mark instead of scoring it 0", async () => {
  const tunables = await loadTunables();
  const base = replayPractice(course, [], tunables).beliefs.get("area")!;
  const r = replayPractice(course, [turn({ score: null, evidence: recalled })], tunables);
  expect(r.beliefs.get("area")).toEqual(base);
  expect(r.skipped).toEqual([{ turn: 0, itemId: "area", reason: "no-part-mark" }]);
});

it("skips a turn on a question with no difficulty estimate, without throwing", async () => {
  const tunables = await loadTunables();
  const ok = turn({ answeredAt: day(1) });
  const alone = replayPractice(course, [ok], tunables).beliefs.get("area")!;
  const r = replayPractice(
    course,
    [turn({ question: { id: "q0", format: "free-text", difficulty: null } }), ok],
    tunables,
  );
  expect(r.skipped).toEqual([{ turn: 0, itemId: "area", reason: "no-difficulty" }]);
  expect(r.beliefs.get("area")).toEqual(alone);
});

it("updates each item separately and keeps other items untouched", async () => {
  const tunables = await loadTunables();
  const r = replayPractice(
    course,
    [turn({ evidence: recalled }), turn({ itemId: "volume", score: 0 })],
    tunables,
  );
  expect(r.beliefs.get("area")!.memory).toBeDefined();
  expect(r.beliefs.get("volume")!.memory).toBeUndefined();
  expect(r.beliefs.get("area")!.ability.mean).toBeGreaterThan(
    r.beliefs.get("volume")!.ability.mean,
  );
});

it("gives the same state every time the stored history is replayed", async () => {
  const tunables = await loadTunables();
  const history = [
    turn({ evidence: recalled }),
    turn({ answeredAt: day(1), evidence: { retrieval: "failed" }, score: 0 }),
    turn({ answeredAt: day(2) }),
  ];
  const a = replayPractice(course, history, tunables);
  const b = replayPractice(course, history, tunables);
  expect(a).toEqual(b);
});
