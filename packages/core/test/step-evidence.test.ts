import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  AttemptStore,
  ContestedMarks,
  exportLearner,
  Fsrs,
  gradeReview,
  learnerBeliefs,
  loadTunables,
  markNumerical,
  markingResultSchema,
  openDatabase,
  practiceCourse,
  replayPractice,
  reviewEvidenceOf,
  TutorLog,
  utcNow,
  uuidv7,
  type NumericalQuestionSpec,
  type PracticeTurn,
  type QuestionSpec,
  type StepEvidence,
} from "../src/index.js";
import { PracticeStore } from "../src/db/practice-store.js";

// A question with three steps, each testing an item in its own topic.
const spec = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt:
    "Find the volume of a cylinder of radius 3 m and height 2 m, then its mass at 1000 kg/m³.",
  itemIds: ["radius", "volume", "mass"],
  rubric: [
    { itemId: "radius", marks: 1, criteria: "Squares the radius" },
    { itemId: "volume", marks: 1, criteria: "Multiplies by pi and height" },
    { itemId: "mass", marks: 1, criteria: "Multiplies by the density" },
  ],
} satisfies QuestionSpec;

const items = [
  { id: "radius", topicId: "circles" },
  { id: "volume", topicId: "solids" },
  { id: "mass", topicId: "density" },
];

function addLearner(db: DatabaseSync) {
  const id = uuidv7();
  const now = utcNow();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    id,
    now,
    now,
  );
  return id;
}

function setup() {
  const db = openDatabase(":memory:");
  const learner = addLearner(db);
  return { db, learner, store: new AttemptStore(db) };
}

type Step = Parameters<AttemptStore["addAttempt"]>[1]["stepEvidence"] extends
  (infer S)[] | undefined
  ? S
  : never;

/** Store one answer to the three-step question; `evidence` is keyed by item. */
function answer(
  { learner, store }: ReturnType<typeof setup>,
  scores: Record<string, number>,
  evidence: Record<
    string,
    Omit<Step, "rubricPartId" | "carriedFromRubricPartId"> & { from?: string }
  >,
  extra: { responseTimeMs?: number } = {},
) {
  const questionId = store.addGeneratedQuestion(learner, { spec, difficulty: 0 });
  const parts = new Map(store.rubricParts(learner, questionId).map((p) => [p.itemId, p.id]));
  const id = store.addAttempt(learner, {
    sessionId: store.startSession(learner),
    questionId,
    response: "working",
    ...extra,
    partMarks: [...parts].map(([itemId, rubricPartId]) => ({
      rubricPartId,
      score: scores[itemId]!,
    })),
    stepEvidence: Object.entries(evidence).map(([itemId, { from, ...e }]) => ({
      ...e,
      rubricPartId: parts.get(itemId)!,
      ...(from ? { carriedFromRubricPartId: parts.get(from)! } : {}),
    })),
  });
  return { id, parts, questionId };
}

const t0 = new Date("2027-01-10T09:00:00Z");
const day = (n: number) => new Date(t0.getTime() + n * 86_400_000);
function turn(itemId: string, score: number, over: Partial<PracticeTurn> = {}): PracticeTurn {
  return {
    itemId,
    score,
    // Imported turns add no lesson gain, so only the mark moves ability.
    kind: "import",
    question: { id: "q", format: "free-text", difficulty: 0 },
    answeredAt: t0,
    ...over,
  };
}
const recalled = { retrieval: "recalled", helped: false } as const;

describe("a multi-topic question with one wrong step", () => {
  it("lowers only the faulty step's topic; the others rise", async () => {
    const tunables = await loadTunables();
    const history = [
      turn("radius", 1, { evidence: recalled }),
      turn("volume", 0, { evidence: { retrieval: "failed" } }),
      turn("mass", 1, { evidence: recalled }),
    ];
    const beliefs = learnerBeliefs(items, [], history, tunables);
    const start = learnerBeliefs(items, [], [], tunables).get("radius")!.ability.mean;
    expect(beliefs.get("radius")!.ability.mean).toBeGreaterThan(start);
    expect(beliefs.get("mass")!.ability.mean).toBeGreaterThan(start);
    expect(beliefs.get("volume")!.ability.mean).toBeLessThan(start);
    // Memory starts only for the steps recalled; the failed step has none.
    expect(beliefs.get("radius")!.memory).toBeDefined();
    expect(beliefs.get("mass")!.memory).toBeDefined();
    expect(beliefs.get("volume")!.memory).toBeUndefined();
  });
});

describe("follow-through after an early slip", () => {
  it("docks the slip's topic only and counts the later step as correct", async () => {
    const tunables = await loadTunables();
    const slip = turn("volume", 0, { evidence: { retrieval: "slipped" } });
    // The mass step used the wrong volume correctly, and was marked in full: the
    // verdict reports it but never rewrites the mark.
    const followed = turn("mass", 1, { evidence: { ...recalled, followedThrough: true } });
    const plainWrong = turn("mass", 0, { evidence: recalled });
    const replay = replayPractice(practiceCourse(items, []), [slip, followed], tunables);
    const dock = replayPractice(practiceCourse(items, []), [slip, plainWrong], tunables);
    const start = replayPractice(practiceCourse(items, []), [], tunables).beliefs.get("mass")!;

    expect(replay.followedThrough).toEqual([{ turn: 1, itemId: "mass" }]);
    expect(replay.beliefs.get("mass")!.ability.mean).toBeGreaterThan(start.ability.mean);
    expect(replay.beliefs.get("mass")!.ability.mean).toBeGreaterThan(
      dock.beliefs.get("mass")!.ability.mean,
    );
    expect(replay.beliefs.get("mass")!.memory).toBeDefined();
    // The original error is still docked.
    expect(replay.beliefs.get("volume")!.ability.mean).toBeLessThan(start.ability.mean);
    // Same as the later step being plainly correct.
    const correct = replayPractice(
      practiceCourse(items, []),
      [turn("mass", 1, { evidence: recalled })],
      tunables,
    );
    expect(replay.beliefs.get("mass")).toEqual(correct.beliefs.get("mass"));
  });

  it("stores the link, and refuses one that does not follow a faulty step", () => {
    const ctx = setup();
    const { id, parts } = answer(
      ctx,
      { radius: 1, volume: 0, mass: 1 },
      {
        radius: { verdict: "recalled" },
        volume: { verdict: "slip" },
        mass: { verdict: "recalled", from: "volume" },
      },
    );
    const steps = ctx.store.stepEvidence(ctx.learner, id);
    expect(steps.find((s) => s.itemId === "mass")).toMatchObject({
      verdict: "recalled",
      carriedFromRubricPartId: parts.get("volume"),
    });
    expect(steps.find((s) => s.itemId === "volume")!.carriedFromRubricPartId).toBeNull();

    // Following a step that was recalled is not a follow-through.
    expect(() =>
      answer(
        ctx,
        { radius: 1, volume: 1, mass: 1 },
        {
          radius: { verdict: "recalled" },
          volume: { verdict: "recalled" },
          mass: { verdict: "recalled", from: "volume" },
        },
      ),
    ).toThrow(/slip or a recall failure/);
    // A step that follows must itself be recalled, and not follow itself.
    expect(() =>
      answer(
        ctx,
        { radius: 1, volume: 0, mass: 0 },
        { volume: { verdict: "slip" }, mass: { verdict: "slip", from: "volume" } },
      ),
    ).toThrow(/recalled/);
    expect(() =>
      answer(
        ctx,
        { radius: 1, volume: 0, mass: 0 },
        { mass: { verdict: "recalled", from: "mass" } },
      ),
    ).toThrow();
    expect(ctx.db.prepare("SELECT count(*) AS n FROM answers").get()).toEqual({ n: 1 });
  });

  it("never rewrites a mark: a followed-through step must have a full mark", () => {
    const ctx = setup();
    expect(() =>
      answer(
        ctx,
        { radius: 1, volume: 0, mass: 0.5 },
        { volume: { verdict: "slip" }, mass: { verdict: "recalled", from: "volume" } },
      ),
    ).toThrow(/full mark/);
    expect(ctx.db.prepare("SELECT count(*) AS n FROM answers").get()).toEqual({ n: 0 });
  });

  it("requires the step it follows to come earlier in the rubric", () => {
    const ctx = setup();
    // Steps come in rubric order: radius is first, so it cannot follow volume.
    expect(() =>
      answer(
        ctx,
        { radius: 1, volume: 0, mass: 1 },
        { radius: { verdict: "recalled", from: "volume" }, volume: { verdict: "slip" } },
      ),
    ).toThrow(/earlier/);
    expect(ctx.db.prepare("SELECT count(*) AS n FROM answers").get()).toEqual({ n: 0 });
  });
});

describe("identical partial scores with different recall evidence", () => {
  it("gives different memory updates", async () => {
    const tunables = await loadTunables();
    const course = practiceCourse(items, []);
    const first = turn("volume", 1, { evidence: recalled });
    const after = (evidence: PracticeTurn["evidence"]) =>
      replayPractice(
        course,
        [first, turn("volume", 0.5, { answeredAt: day(4), ...(evidence ? { evidence } : {}) })],
        tunables,
      );
    const base = after(undefined);
    const good = after(recalled);
    const slip = after({ retrieval: "slipped" });
    const failed = after({ retrieval: "failed" });
    const fsrs = Fsrs.fromTunables(tunables);
    const memory = base.beliefs.get("volume")!.memory!;

    // Same mark, same ability update.
    const means = [base, good, slip, failed].map((r) => r.beliefs.get("volume")!.ability.mean);
    expect(new Set(means).size).toBe(1);
    // Unknown and a slip leave memory alone; recall and failure move it differently.
    expect(slip.beliefs.get("volume")!.memory).toEqual(memory);
    expect(good.beliefs.get("volume")!.memory).toEqual(
      fsrs.review(memory, "good", day(4), tunables.number("B7")),
    );
    expect(failed.beliefs.get("volume")!.memory).toEqual(
      fsrs.review(memory, "again", day(4), tunables.number("B7")),
    );
    expect(good.beliefs.get("volume")!.memory).not.toEqual(failed.beliefs.get("volume")!.memory);
    expect(base.deferred[0]!.reason).toBe("no-retrieval-evidence");
    expect(slip.deferred[0]!.reason).toBe("slip");
  });

  it("keeps unknown apart from a failure in storage", () => {
    const ctx = setup();
    const { id } = answer(
      ctx,
      { radius: 0.5, volume: 0.5, mass: 0.5 },
      {
        radius: { verdict: "unknown" },
        volume: { verdict: "slip" },
        mass: { verdict: "recall-failure" },
      },
    );
    const by = Object.fromEntries(
      ctx.store.stepEvidence(ctx.learner, id).map((s) => [s.itemId, s]),
    );
    expect(by.radius).toMatchObject({
      verdict: "unknown",
      deferralReason: "no-retrieval-evidence",
    });
    expect(by.volume).toMatchObject({ verdict: "slip", deferralReason: "slip" });
    expect(by.mass).toMatchObject({ verdict: "recall-failure", deferralReason: null });
    expect(by.mass!.ruleVersion).toMatch(/^adr-0159/);
  });
});

describe("help, guesses and contests", () => {
  it("does not treat a step answered with help as independent recall", async () => {
    const ctx = setup();
    const { id } = answer(
      ctx,
      { radius: 1, volume: 1, mass: 1 },
      {
        radius: { verdict: "recalled", helped: true, helpOrigin: "hint" },
        volume: { verdict: "recalled", helped: false },
        mass: { verdict: "recalled" },
      },
    );
    const by = Object.fromEntries(
      ctx.store.stepEvidence(ctx.learner, id).map((s) => [s.itemId, s]),
    );
    expect(by.radius).toMatchObject({
      helped: true,
      helpOrigin: "hint",
      deferralReason: "assisted-success",
    });
    expect(by.volume).toMatchObject({ helped: false, helpOrigin: null, deferralReason: null });
    // Help not recorded is unknown, not "no help", so it is not graded as unaided.
    expect(by.mass).toMatchObject({ helped: null, deferralReason: "help-unknown" });

    const tunables = await loadTunables();
    const course = practiceCourse(items, []);
    const r = replayPractice(
      course,
      [turn("radius", 1, { evidence: reviewEvidenceOf(by.radius!) })],
      tunables,
    );
    expect(r.beliefs.get("radius")!.memory).toBeUndefined();
    expect(r.deferred).toEqual([{ turn: 0, itemId: "radius", reason: "assisted-success" }]);
  });

  it("keeps a guess signal with its origin, and unknown as unknown", () => {
    const ctx = setup();
    const { id } = answer(
      ctx,
      { radius: 1, volume: 1, mass: 1 },
      {
        radius: { verdict: "recalled", helped: false, guessed: true, guessOrigin: "learner" },
        volume: { verdict: "recalled", helped: false, guessed: false, guessOrigin: "marker" },
        mass: { verdict: "recalled" },
      },
    );
    const by = Object.fromEntries(
      ctx.store.stepEvidence(ctx.learner, id).map((s) => [s.itemId, s]),
    );
    expect(by.radius).toMatchObject({
      guessed: true,
      guessOrigin: "learner",
      deferralReason: "guessed-response",
    });
    expect(by.volume).toMatchObject({
      guessed: false,
      guessOrigin: "marker",
      deferralReason: null,
    });
    expect(by.mass).toMatchObject({ guessed: null, guessOrigin: null });
    // A flag without its origin, or an origin without help, is refused.
    expect(() =>
      answer(
        ctx,
        { radius: 1, volume: 1, mass: 1 },
        { radius: { verdict: "recalled", guessed: true } },
      ),
    ).toThrow();
    expect(() =>
      answer(
        ctx,
        { radius: 1, volume: 1, mass: 1 },
        { radius: { verdict: "recalled", helpOrigin: "hint" } },
      ),
    ).toThrow();
  });

  it("copies the answer-level guess flag to a step with none, keeping its own flag otherwise", () => {
    const ctx = setup();
    const questionId = ctx.store.addGeneratedQuestion(ctx.learner, { spec, difficulty: 0 });
    const parts = new Map(
      ctx.store.rubricParts(ctx.learner, questionId).map((p) => [p.itemId, p.id]),
    );
    const id = ctx.store.addAttempt(ctx.learner, {
      sessionId: ctx.store.startSession(ctx.learner),
      questionId,
      response: "guess",
      guessing: true,
      partMarks: [...parts.values()].map((rubricPartId) => ({ rubricPartId, score: 1 })),
      stepEvidence: [
        { rubricPartId: parts.get("radius")!, verdict: "recalled", helped: false },
        {
          rubricPartId: parts.get("volume")!,
          verdict: "recalled",
          helped: false,
          guessed: false,
          guessOrigin: "marker",
        },
      ],
    });
    const by = Object.fromEntries(
      ctx.store.stepEvidence(ctx.learner, id).map((s) => [s.itemId, s]),
    );
    expect(by.radius).toMatchObject({
      guessed: true,
      guessOrigin: "answer",
      deferralReason: "guessed-response",
    });
    expect(by.volume).toMatchObject({ guessed: false, guessOrigin: "marker" });
  });

  it("stores evidence with no response time, and never infers a guess from it", () => {
    const ctx = setup();
    const { id } = answer(
      ctx,
      { radius: 1, volume: 1, mass: 1 },
      { radius: { verdict: "recalled", helped: false } },
    );
    expect(ctx.store.attempts(ctx.learner).find((a) => a.id === id)!.responseTimeMs).toBeNull();
    expect(ctx.store.stepEvidence(ctx.learner, id)[0]).toMatchObject({
      verdict: "recalled",
      guessed: null,
      guessOrigin: null,
      deferralReason: null,
    });
  });

  it("defers a contested mark live, without rewriting the stored evidence", () => {
    const ctx = setup();
    const { id } = answer(
      ctx,
      { radius: 1, volume: 1, mass: 1 },
      { radius: { verdict: "recalled", helped: false } },
    );
    new ContestedMarks(ctx.db).contest(ctx.learner, id);
    const [step] = ctx.store.stepEvidence(ctx.learner, id);
    expect(step!.deferralReason).toBeNull();
    expect(gradeReview(reviewEvidenceOf(step, true)).deferred).toBe("contested-mark");
  });
});

describe("the practice store", () => {
  const single = {
    version: 1,
    format: "free-text",
    answerType: "text",
    prompt: "State the volume formula for a cylinder.",
    itemIds: ["volume"],
    rubric: [{ itemId: "volume", marks: 2, criteria: "pi r squared h" }],
  } satisfies QuestionSpec;
  const mark = (retrieval?: "recalled" | "slip" | "recall-failure") =>
    markingResultSchema(single).parse({
      parts: [{ itemId: "volume", score: 0.5, markingConfidence: 0.9, feedback: "ok", retrieval }],
    });

  function practice() {
    const db = openDatabase(":memory:");
    const learner = new TutorLog(db).localLearner();
    return { db, learner, store: new PracticeStore(db, learner, "course-1") };
  }

  function answerOne(
    p: ReturnType<typeof practice>,
    retrieval: Parameters<typeof mark>[0],
    signals: Parameters<PracticeStore["save"]>[4] = {},
    time: number | null = 3000,
  ) {
    const count = p.store.history().length;
    const pending = p.store.publish(single, 0, count);
    p.store.save(pending.token, "answer", time, mark(retrieval), signals);
  }

  it("replays the stored verdicts, and live and replayed decisions agree", () => {
    const p = practice();
    const cases = [
      { retrieval: "recalled", signals: { helped: false }, expected: "good" },
      { retrieval: "recalled", signals: {}, expected: "help-unknown" },
      {
        retrieval: "recalled",
        signals: { helped: true, helpOrigin: "hint" },
        expected: "assisted-success",
      },
      {
        retrieval: "recalled",
        signals: { helped: false, guessed: true, guessOrigin: "learner" },
        expected: "guessed-response",
      },
      { retrieval: "slip", signals: {}, expected: "slip" },
      {
        retrieval: "recall-failure",
        signals: { helped: true, helpOrigin: "lesson" },
        expected: "again",
      },
      { retrieval: undefined, signals: {}, expected: "no-retrieval-evidence" },
    ] as const;
    for (const c of cases) answerOne(p, c.retrieval, c.signals);

    const history = p.store.history();
    expect(history).toHaveLength(cases.length);
    const stored = p.db
      .prepare("SELECT deferral_reason AS reason FROM answer_step_evidence ORDER BY rowid")
      .all() as { reason: string | null }[];
    history.forEach((h, i) => {
      const replayed = gradeReview(h.evidence);
      // What was decided when the answer was stored is what the replay decides.
      expect(replayed.deferred ?? null).toBe(stored[i]!.reason);
      expect(replayed.grade ?? replayed.deferred).toBe(cases[i]!.expected);
    });
  });

  it("reads an answer stored before the evidence as unknown, not as a failure", () => {
    const p = practice();
    answerOne(p, "recall-failure");
    p.db.exec("DELETE FROM answer_step_evidence");
    const [turn] = p.store.history();
    expect(turn!.evidence).toBeUndefined();
    expect(gradeReview(turn!.evidence).deferred).toBe("no-retrieval-evidence");
    expect(new AttemptStore(p.db).testedItemIds(p.learner)).toEqual(["volume"]);
  });

  it("stores the verdict without a response time, and keeps one learner's evidence apart", () => {
    const p = practice();
    answerOne(p, "slip", {}, null);
    expect(p.store.history()[0]!.evidence).toMatchObject({ retrieval: "slipped" });

    const other = addLearner(p.db);
    const otherStore = new PracticeStore(p.db, other, "course-1");
    expect(otherStore.history()).toEqual([]);
    const attempts = new AttemptStore(p.db);
    const answerId = (
      p.db.prepare("SELECT id FROM answers WHERE learner_id = ?").get(p.learner) as { id: string }
    ).id;
    expect(attempts.stepEvidence(other, answerId)).toEqual([]);
    expect(attempts.stepEvidence(p.learner, answerId)).toHaveLength(1);

    const mine = exportLearner(p.db, p.learner).tables.answer_step_evidence!;
    expect(mine).toHaveLength(1);
    expect(exportLearner(p.db, other).tables.answer_step_evidence).toEqual([]);

    // Evidence cannot be attached to another learner's answer.
    expect(() =>
      p.db
        .prepare(
          `INSERT INTO answer_step_evidence
             (id, learner_id, question_id, answer_id, rubric_part_id, retrieval_verdict,
              verdict_source, rule_version, created_at, updated_at)
           SELECT ?, ?, question_id, answer_id, rubric_part_id, 'recalled', 'marker', 'x', ?, ?
           FROM answer_step_evidence`,
        )
        .run(uuidv7(), other, utcNow(), utcNow()),
    ).toThrow(/FOREIGN KEY/);
  });
});

describe("markers", () => {
  it("accepts a verdict and a follow-through, and rejects a follow-through of a correct step", () => {
    const schema = markingResultSchema(spec);
    const part = (itemId: string, extra: object = {}) => ({
      itemId,
      score: 1,
      markingConfidence: 1,
      feedback: "ok",
      ...extra,
    });
    const ok = schema.parse({
      parts: [
        part("radius", { retrieval: "recalled", carriedFrom: null }),
        part("volume", { score: 0, retrieval: "slip" }),
        part("mass", { retrieval: "recalled", carriedFrom: "volume" }),
      ],
    });
    expect(ok.parts[2]).toMatchObject({ retrieval: "recalled", carriedFrom: "volume" });
    expect(ok.parts[0]).not.toHaveProperty("carriedFrom");
    // Without a verdict a step reads as unknown.
    expect(
      schema.parse({ parts: [part("radius"), part("volume"), part("mass")] }).parts[0],
    ).not.toHaveProperty("retrieval");
    for (const bad of [
      { retrieval: "recalled", carriedFrom: "radius" },
      { retrieval: "slip", carriedFrom: "volume" },
      { retrieval: "recalled", carriedFrom: "other" },
    ]) {
      expect(() =>
        schema.parse({
          parts: [
            part("radius", { retrieval: "recalled" }),
            part("volume", { retrieval: "slip" }),
            part("mass", bad),
          ],
        }),
      ).toThrow();
    }
  });

  it("refuses a follow-through that rewrites a mark or follows a later step", () => {
    const schema = markingResultSchema(spec);
    const part = (itemId: string, extra: object = {}) => ({
      itemId,
      score: 1,
      markingConfidence: 1,
      feedback: "ok",
      ...extra,
    });
    // The followed step was marked below full: a verdict cannot raise it.
    expect(() =>
      schema.parse({
        parts: [
          part("radius", { retrieval: "recalled" }),
          part("volume", { score: 0, retrieval: "slip" }),
          part("mass", { score: 0.5, retrieval: "recalled", carriedFrom: "volume" }),
        ],
      }),
    ).toThrow();
    // radius comes before volume in the rubric, so it cannot follow it.
    expect(() =>
      schema.parse({
        parts: [
          part("radius", { retrieval: "recalled", carriedFrom: "volume" }),
          part("volume", { score: 0, retrieval: "slip" }),
          part("mass", { retrieval: "recalled" }),
        ],
      }),
    ).toThrow();
    // Part order in the reply does not matter, rubric order does.
    expect(
      schema.parse({
        parts: [
          part("mass", { retrieval: "recalled", carriedFrom: "volume" }),
          part("volume", { score: 0, retrieval: "slip" }),
          part("radius", { retrieval: "recalled" }),
        ],
      }).parts,
    ).toHaveLength(3);
  });

  it("emits a verdict from code marking without guessing a slip", () => {
    const numeric: NumericalQuestionSpec = {
      version: 1,
      format: "free-text",
      answerType: "numerical",
      prompt: "Add 2 and 3.",
      itemIds: ["sum"],
      rubric: [
        {
          itemId: "sum",
          marks: 1,
          criteria: "5",
          numerical: {
            source: "arithmetic",
            value: { equals: "5" },
            precision: null,
            unit: { kind: "none" },
          },
        },
      ],
    };
    const right = markNumerical(numeric, "5");
    const wrong = markNumerical(numeric, "6");
    expect(right.status === "marked" && right.result.parts[0]!.retrieval).toBe("recalled");
    expect(wrong.status === "marked" && wrong.result.parts[0]!.retrieval).toBe("unknown");
  });
});

// Keeps the type import used for documentation of the read model.
export type { StepEvidence };
