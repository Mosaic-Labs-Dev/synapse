// Stretch questions in the chat study loop (#788, ADR-0152, ADR-0157).
// Every tunable value below is a SYNTHETIC test input that switches a gate on.
// None is a proposed value: the real ones are TBD in tunables.yaml.

import { describe, expect, it } from "vitest";
import {
  emptyStudentData,
  loadTunables,
  openChatStudy,
  openDatabase,
  practiceSnapshot,
  STRETCH_NOTE,
  TutorLog,
  type StretchCandidate,
  type StudentData,
} from "../src/index.js";
import { PracticeStore } from "../src/db/practice-store.js";

const NOW = new Date("2027-01-10T09:00:00Z");

function course(overrides: Record<string, number> = {}): StudentData {
  const data = emptyStudentData("dev");
  data.map.items = [
    {
      id: "area",
      label: "Area of a rectangle",
      sourceQuote: "The area of a rectangle is its length times its width.",
      source: { fileName: "L1.pdf", pages: [2] },
    },
    {
      id: "volume",
      label: "Volume of a cuboid",
      sourceQuote: "The volume of a cuboid is its base area times its height.",
      source: { fileName: "L2.pdf", pages: [1] },
    },
  ];
  data.learner.tunableOverrides = Object.fromEntries(
    Object.entries(overrides).map(([id, value]) => [
      id,
      { manual: { value, setAt: NOW.toISOString() } },
    ]),
  );
  return data;
}

const part = (over: Partial<StretchCandidate> = {}): StretchCandidate => ({
  fileName: "2024.pdf",
  partId: "3b",
  text: "Prove that the sum of two odd numbers is even.",
  tier: "A",
  prerequisites: [],
  ...over,
});

/** A repeatable stream of draws, so two setups can be compared pick for pick. */
function seeded(seed = 7): () => number {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

async function setup(
  data: StudentData,
  parts: () => StretchCandidate[] = () => [],
  random: () => number = seeded(),
) {
  const db = openDatabase(":memory:");
  const study = await openChatStudy(
    db,
    await loadTunables(),
    async () => data,
    async () => [],
    async () => parts(),
    random,
  );
  const history = () =>
    new PracticeStore(db, new TutorLog(db).localLearner(), practiceSnapshot(data)).history();
  return { study, history };
}

const mark = (score: number) => ({
  marked: {
    question: "q",
    answer: "a",
    score,
    markingConfidence: 0.9,
    feedback: "ok",
  },
});

/** The topics served over a run of answers, to compare two setups. */
async function sequence(study: Awaited<ReturnType<typeof setup>>["study"], turns = 5) {
  const out: unknown[] = [];
  let brief = await study.next({ endPlacement: true }, NOW);
  for (let i = 0; i < turns; i++) {
    out.push(brief);
    brief = await study.next(mark(i % 2), new Date(NOW.getTime() + (i + 1) * 60_000));
  }
  return out;
}

describe("stretch questions in chat study", () => {
  it("leaves the picked sequence unchanged while C109 is unset", async () => {
    const plain = await setup(course());
    // C112 is on, but C109 (how often) is still TBD, so stretch is off.
    const gated = await setup(course({ C112: 0.1 }), () => [part()]);
    expect(await sequence(gated.study)).toEqual(await sequence(plain.study));
  });

  it("leaves the sequence unchanged while C109 is 0", async () => {
    const plain = await setup(course());
    const zero = await setup(course({ C109: 0, C112: 0.1 }), () => [part()]);
    expect(await sequence(zero.study)).toEqual(await sequence(plain.study));
  });

  it("offers nothing while the Tier A bar (C112) is TBD", async () => {
    const plain = await setup(course());
    const closed = await setup(course({ C109: 1 }), () => [part()]);
    expect(await sequence(closed.study)).toEqual(await sequence(plain.study));
  });

  it("never offers Tier B while mastery is TBD, nor a part with no tier", async () => {
    const plain = await setup(course());
    const parts = [part({ tier: "B" }), part({ partId: "4", tier: undefined })];
    const closed = await setup(course({ C109: 1, C112: 0.1 }), () => parts);
    expect(await sequence(closed.study)).toEqual(await sequence(plain.study));
  });

  it("serves a gated Tier A part as an ordinary question with the beyond-syllabus note", async () => {
    const { study } = await setup(course({ C109: 1, C112: 0.1 }), () => [part()]);
    const brief = await study.next({ endPlacement: true }, NOW);
    expect(brief).toMatchObject({
      done: false,
      lesson: false,
      placement: false,
      sourceQuote: "Prove that the sum of two odd numbers is even.",
      fileName: "2024.pdf",
      stretch: { note: STRETCH_NOTE },
    });
    // Asking again returns the same waiting question.
    expect(await study.next(undefined, NOW)).toEqual(brief);
  });

  it("does not offer a part when the draw misses", async () => {
    const { study } = await setup(
      course({ C109: 0.5, C112: 0.1 }),
      () => [part()],
      () => 0.9,
    );
    expect(await study.next({ endPlacement: true }, NOW)).not.toHaveProperty("stretch");
  });

  it("holds back a part whose prerequisite has no belief or is below the bar", async () => {
    const { study } = await setup(course({ C109: 1, C112: 0.99 }), () => [
      part({ prerequisites: ["area"] }),
    ]);
    expect(await study.next({ endPlacement: true }, NOW)).not.toHaveProperty("stretch");
  });

  it("stores the mark but changes no estimate or count", async () => {
    const data = course({ C109: 1, C112: 0.1 });
    let offered = true;
    const { study, history } = await setup(data, () => (offered ? [part()] : []));
    expect(await study.next({ endPlacement: true }, NOW)).toHaveProperty("stretch");
    const before = await study.progress(NOW);
    const next = await study.next(mark(1), new Date(NOW.getTime() + 30_000));
    const saved = history();
    expect(saved).toHaveLength(1);
    expect(saved[0]!.itemId.startsWith("stretch:")).toBe(true);
    expect(saved[0]!.score).toBe(1);
    const after = await study.progress(NOW);
    expect(after!.answered).toBe(0);
    expect(after!.topics).toEqual(before!.topics);
    expect(next).toMatchObject({ done: false });
    offered = false;
  });

  it("is not offered again right after it is skipped", async () => {
    const { study } = await setup(course({ C109: 1, C112: 0.1 }), () => [part()]);
    expect(await study.next({ endPlacement: true }, NOW)).toHaveProperty("stretch");
    const next = await study.next({ skipped: true }, new Date(NOW.getTime() + 1000));
    expect(next).toMatchObject({ done: false });
    expect(next).not.toHaveProperty("stretch");
  });

  it("withdraws a waiting stretch question whose part has gone", async () => {
    let parts = [part()];
    const { study } = await setup(course({ C109: 1, C112: 0.1 }), () => parts);
    expect(await study.next({ endPlacement: true }, NOW)).toHaveProperty("stretch");
    parts = [];
    const brief = await study.next(undefined, NOW);
    expect(brief).toMatchObject({ done: false });
    expect(brief).not.toHaveProperty("stretch");
  });
});
