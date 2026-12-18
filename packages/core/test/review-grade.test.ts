import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  Fsrs,
  FsrsStates,
  applyReview,
  gradeReview,
  loadTunables,
  openDatabase,
  practiceBeliefs,
  practiceCourse,
  replayMemory,
  utcNow,
  uuidv7,
  type PracticeTurn,
  type ReviewEvidence,
  type ReviewTurn,
} from "../src/index.js";

const GOOD: ReviewEvidence = { mark: 1, retrieval: "recalled", help: "none" };
const AGAIN: ReviewEvidence = { mark: 0, retrieval: "failed" };
const START = Date.UTC(2026, 0, 1, 9);
const at = (days: number) => new Date(START + days * 24 * 60 * 60 * 1000);
const DIGEST = "course-a";

async function setup() {
  const tunables = await loadTunables();
  return { tunables, fsrs: Fsrs.fromTunables(tunables), retention: tunables.number("B7") };
}

function learner(db: DatabaseSync) {
  const id = uuidv7();
  const now = utcNow();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    id,
    now,
    now,
  );
  return id;
}

describe("gradeReview (ADR-0077)", () => {
  it("grades clear unaided recall Good and clear failure Again", () => {
    expect(gradeReview(GOOD)).toEqual({ kind: "graded", grade: "good" });
    expect(gradeReview(AGAIN)).toEqual({ kind: "graded", grade: "again" });
  });

  it("counts failure despite help, a guess or a contested mark as Again", () => {
    for (const extra of [{ help: "given" }, { guessed: true }, { contested: true }] as const)
      expect(gradeReview({ ...AGAIN, ...extra })).toEqual({ kind: "graded", grade: "again" });
  });

  it.each([
    ["missing-mark", { retrieval: "recalled", help: "none" }],
    ["contested-mark", { ...GOOD, contested: true }],
    ["guess", { ...GOOD, guessed: true }],
    ["aided-success", { ...GOOD, help: "given" }],
    ["help-unknown", { mark: 1, retrieval: "recalled" }],
    ["no-retrieval-verdict", { mark: 1, help: "none" }],
    ["ambiguous", { mark: 0.5, retrieval: "unclear", help: "none" }],
  ] as [string, ReviewEvidence][])("defers: %s", (reason, evidence) => {
    expect(gradeReview(evidence)).toEqual({ kind: "deferred", reason });
  });

  it("never reads a missing flag as no help or no guess", () => {
    expect(gradeReview({ mark: 1, retrieval: "recalled", guessed: false }).kind).toBe("deferred");
    expect(gradeReview({ mark: 1, retrieval: "recalled", help: "none" }).kind).toBe("graded");
  });

  it("does not need a duration or confidence for a clear verdict", () => {
    expect(gradeReview(GOOD)).toEqual({ kind: "graded", grade: "good" });
  });
});

describe("applyReview", () => {
  it("matches hand-computed py-fsrs v6.3.4 values for Good, a same-day repeat, Good and Again", async () => {
    const { fsrs, retention } = await setup();
    const steps: [ReviewEvidence, number, number, number][] = [
      [GOOD, 0, 2.3065, 2.118103970459016],
      [GOOD, 0.01, 2.3065, 2.111214235785395],
      [GOOD, 3, 10.971048263078135, 2.1043313908464483],
      [GOOD, 12, 41.49648649080033, 2.0974554287524403],
      [AGAIN, 40, 2.695788981026927, 7.387715706030851],
    ];
    let state;
    for (const [evidence, day, stability, difficulty] of steps) {
      const out = applyReview(fsrs, state, evidence, at(day), retention);
      if (out.kind !== "reviewed") throw new Error("expected a review");
      state = out.state;
      expect(state.stability).toBeCloseTo(stability, 9);
      expect(state.difficulty).toBeCloseTo(difficulty, 9);
    }
  });

  it("leaves stability, difficulty and lastReview unchanged when deferred", async () => {
    const { fsrs, retention } = await setup();
    const first = applyReview(fsrs, undefined, GOOD, at(0), retention);
    if (first.kind !== "reviewed") throw new Error("expected a review");
    const out = applyReview(fsrs, first.state, { ...GOOD, help: "given" }, at(5), retention);
    expect(out).toEqual({ kind: "deferred", reason: "aided-success", state: first.state });
  });

  it("starts no memory on Again or a deferral before the first clear recall (C43)", async () => {
    const { fsrs, retention } = await setup();
    expect(applyReview(fsrs, undefined, AGAIN, at(0), retention)).toEqual({ kind: "no-memory" });
    expect(applyReview(fsrs, undefined, { ...GOOD, guessed: true }, at(0), retention)).toEqual({
      kind: "deferred",
      reason: "guess",
      state: undefined,
    });
  });

  it("sets due from the B7 retention it is given, not a literal", async () => {
    const { fsrs } = await setup();
    const a = applyReview(fsrs, undefined, GOOD, at(0), 0.9);
    const b = applyReview(fsrs, undefined, GOOD, at(0), 0.7);
    if (a.kind !== "reviewed" || b.kind !== "reviewed") throw new Error("expected reviews");
    expect(b.state.due > a.state.due).toBe(true);
  });
});

describe("stored FSRS state", () => {
  const turns: ReviewTurn[] = [
    { itemId: "a", answeredAt: at(0), evidence: AGAIN },
    { itemId: "a", answeredAt: at(0.5), evidence: GOOD },
    { itemId: "b", answeredAt: at(1), evidence: GOOD },
    { itemId: "a", answeredAt: at(2), evidence: { ...GOOD, help: "given" } },
    { itemId: "a", answeredAt: at(4), evidence: { ...AGAIN, help: "given" } },
    { itemId: "b", answeredAt: at(4), evidence: GOOD },
  ];

  it("gives live updates the same state as a replay", async () => {
    const { fsrs, retention } = await setup();
    const db = openDatabase(":memory:");
    const id = learner(db);
    const store = new FsrsStates(db);
    for (const t of turns)
      store.review(id, DIGEST, t.itemId, t.evidence, t.answeredAt, fsrs, retention);
    const live = store.load(id, DIGEST);
    const replay = replayMemory(fsrs, turns, retention);
    expect(live).toEqual(replay.states);
    expect(store.deferrals(id, DIGEST, "a").map((d) => d.reason)).toEqual(["aided-success"]);

    const rebuilt = store.rebuild(id, DIGEST, turns, fsrs, retention);
    expect(rebuilt).toEqual(live);
    expect(store.load(id, DIGEST)).toEqual(live);
    expect(store.deferrals(id, DIGEST, "a")).toHaveLength(1);
  });

  it("updates each item of a multi-item answer separately", async () => {
    const { fsrs, retention } = await setup();
    const db = openDatabase(":memory:");
    const id = learner(db);
    const store = new FsrsStates(db);
    store.review(id, DIGEST, "a", GOOD, at(0), fsrs, retention);
    store.review(id, DIGEST, "b", AGAIN, at(0), fsrs, retention);
    expect([...store.load(id, DIGEST).keys()]).toEqual(["a"]);
  });

  it("counts a failure despite help once", async () => {
    const { fsrs, retention } = await setup();
    const db = openDatabase(":memory:");
    const id = learner(db);
    const store = new FsrsStates(db);
    store.review(id, DIGEST, "a", GOOD, at(0), fsrs, retention);
    store.review(id, DIGEST, "a", { ...AGAIN, help: "given" }, at(3), fsrs, retention);
    const once = store.load(id, DIGEST).get("a");
    const first = applyReview(fsrs, undefined, GOOD, at(0), retention);
    if (first.kind !== "reviewed") throw new Error("expected a review");
    const second = applyReview(fsrs, first.state, AGAIN, at(3), retention);
    if (second.kind !== "reviewed") throw new Error("expected a review");
    expect(once).toEqual(second.state);
    expect(store.deferrals(id, DIGEST, "a")).toEqual([]);
  });

  it("keeps learners and courses apart", async () => {
    const { fsrs, retention } = await setup();
    const db = openDatabase(":memory:");
    const one = learner(db);
    const two = learner(db);
    const store = new FsrsStates(db);
    store.review(one, DIGEST, "a", GOOD, at(0), fsrs, retention);
    store.review(one, DIGEST, "a", { ...GOOD, guessed: true }, at(1), fsrs, retention);
    expect(store.load(two, DIGEST).size).toBe(0);
    expect(store.load(one, "course-b").size).toBe(0);
    expect(store.deferrals(two, DIGEST, "a")).toEqual([]);
    store.rebuild(two, DIGEST, [], fsrs, retention);
    expect(store.load(one, DIGEST).size).toBe(1);
    expect(store.deferrals(one, DIGEST, "a")).toHaveLength(1);
  });
});

describe("practiceBeliefs with review evidence", () => {
  const question = { id: "q", format: "free-text", difficulty: 0 } as PracticeTurn["question"];
  const turn = (days: number, evidence?: ReviewEvidence, score = 1): PracticeTurn => ({
    itemId: "a",
    score,
    question,
    answeredAt: at(days),
    ...(evidence ? { evidence } : {}),
  });

  it("follows B24: a full score with help starts no memory, clear recall starts one", async () => {
    const { tunables } = await setup();
    const course = practiceCourse([{ id: "a" }], []);
    const aided = practiceBeliefs(course, [turn(0, { ...GOOD, help: "given" })], tunables);
    expect(aided.get("a")!.memory).toBeUndefined();
    const clear = practiceBeliefs(
      course,
      [turn(0, { ...GOOD, help: "given" }), turn(1, GOOD)],
      tunables,
    );
    expect(clear.get("a")!.memory?.lastReview).toBe(at(1).toISOString());
  });

  it("keeps the earlier replay for turns with no evidence", async () => {
    const { tunables } = await setup();
    const course = practiceCourse([{ id: "a" }], []);
    expect(practiceBeliefs(course, [turn(0)], tunables).get("a")!.memory).toBeDefined();
  });
});
