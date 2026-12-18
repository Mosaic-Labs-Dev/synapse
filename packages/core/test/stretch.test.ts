import { describe, expect, it } from "vitest";
import {
  emptyStudentData,
  gateStretchParts,
  isMastered,
  loadTunables,
  MapStore,
  offerStretch,
  openChatStudy,
  openDatabase,
  pickGatedStretchPart,
  practiceSnapshot,
  stretchSource,
  stretchSpec,
  TutorLog,
  type ExtractedCourse,
  type ItemBelief,
  type PracticeTurn,
  type Tunables,
} from "../src/index.js";
import { PracticeStore } from "../src/db/practice-store.js";

const now = new Date("2027-01-10T09:00:00Z");
const stamp = now.toISOString();

function set(tunables: Tunables, values: Record<string, number>): Tunables {
  return tunables.forStudent(
    Object.fromEntries(
      Object.entries(values).map(([id, value]) => [id, { manual: { value, setAt: stamp } }]),
    ),
  );
}

// An item with a memory that is still strong, or one with none.
function belief(mean: number, remembered = true): ItemBelief {
  return {
    ability: { mean, uncertainty: 0.1 },
    taught: true,
    ...(remembered
      ? { memory: { stability: 100, difficulty: 5, lastReview: stamp } as ItemBelief["memory"] }
      : {}),
  } as ItemBelief;
}

const ids = ["area", "volume"];
const strong = new Map([
  ["area", belief(5)],
  ["volume", belief(5)],
]);
const partsA = [
  { fileName: "p.pdf", partId: "q1", tier: "A" as const, prerequisiteItemIds: ["area"] },
];
const partB = { fileName: "t.pdf", partId: "q9", tier: "B" as const };
const unsourced: { fileName: string; partId: string; tier?: undefined } = {
  fileName: "x.pdf",
  partId: "q0",
};

describe("mastery threshold (C110)", () => {
  it("counts nothing as mastered while C110 is TBD", async () => {
    const tunables = await loadTunables();
    expect(tunables.sourceOf("C110")).toBe("unset");
    expect(isMastered(strong.get("area"), now, tunables)).toBe(false);
  });

  it("counts a remembered, strong topic once set, and never one with no memory", async () => {
    const tunables = set(await loadTunables(), { C110: 0.5 });
    expect(isMastered(strong.get("area"), now, tunables)).toBe(true);
    expect(isMastered(belief(5, false), now, tunables)).toBe(false);
    expect(isMastered(belief(-5), now, tunables)).toBe(false);
    expect(isMastered(undefined, now, tunables)).toBe(false);
  });
});

describe("source tier gate", () => {
  it("offers tier A once its prerequisite topics are mastered, not before", async () => {
    const t = set(await loadTunables(), { C110: 0.5 });
    const gate = (b: Map<string, ItemBelief>) => gateStretchParts(partsA, ids, b, now, t);
    expect(gate(strong)).toEqual(partsA);
    // A prerequisite not yet mastered holds it back, even if other topics are.
    expect(gate(new Map([...strong, ["area", belief(5, false)]]))).toEqual([]);
    // Topics it does not build on do not matter.
    expect(gate(new Map([...strong, ["volume", belief(-5)]]))).toEqual(partsA);
  });

  it("holds a tier A part with no known prerequisites until all content is mastered", async () => {
    const t = set(await loadTunables(), { C110: 0.5 });
    const part = { fileName: "p.pdf", partId: "q2", tier: "A" as const };
    expect(gateStretchParts([part], ids, strong, now, t)).toEqual([part]);
    const weak = new Map([...strong, ["volume", belief(-5)]]);
    expect(gateStretchParts([part], ids, weak, now, t)).toEqual([]);
  });

  it("offers tier B only when every topic is mastered and stable", async () => {
    const t = set(await loadTunables(), { C110: 0.5 });
    expect(gateStretchParts([partB], ids, strong, now, t)).toEqual([partB]);
    const weak = new Map([...strong, ["volume", belief(5, false)]]);
    expect(gateStretchParts([partB], ids, weak, now, t)).toEqual([]);
    expect(gateStretchParts([partB], [], new Map(), now, t)).toEqual([]);
  });

  it("never offers an unsourced part, whatever is mastered", async () => {
    const t = set(await loadTunables(), { C110: 0.5 });
    expect(gateStretchParts([unsourced], ids, strong, now, t)).toEqual([]);
    expect(gateStretchParts([{ ...unsourced, tier: "C" as never }], ids, strong, now, t)).toEqual(
      [],
    );
  });

  it("keeps everything off while the threshold is TBD", async () => {
    const t = set(await loadTunables(), { C109: 1 });
    expect(gateStretchParts([...partsA, partB], ids, strong, now, t)).toEqual([]);
    expect(
      pickGatedStretchPart({
        parts: [...partsA, partB],
        courseItemIds: ids,
        beliefs: strong,
        now,
        tunables: t,
        random: () => 0,
      }),
    ).toBeUndefined();
  });

  it("keeps everything off while C109 is TBD or 0, even with every topic mastered", async () => {
    const base = set(await loadTunables(), { C110: 0.5 });
    for (const t of [base, set(base, { C109: 0 })])
      expect(
        pickGatedStretchPart({
          parts: [...partsA, partB],
          courseItemIds: ids,
          beliefs: strong,
          now,
          tunables: t,
          random: () => 0,
        }),
      ).toBeUndefined();
  });

  it("offers a gated part at the C109 chance", async () => {
    const t = set(await loadTunables(), { C110: 0.5, C109: 0.5 });
    const input = { parts: partsA, courseItemIds: ids, beliefs: strong, now, tunables: t };
    expect(pickGatedStretchPart({ ...input, random: () => 0.1 })).toEqual(partsA[0]);
    expect(pickGatedStretchPart({ ...input, random: () => 0.9 })).toBeUndefined();
  });
});

describe("mastered topics stay in selection", () => {
  it("serves a mastered topic as an ordinary item and scores it the same", async () => {
    const base = await loadTunables();
    const { pickPracticeItem } = await import("../src/index.js");
    const items = [{ id: "area" }, { id: "volume" }];
    const history: PracticeTurn[] = [
      {
        itemId: "area",
        score: 1,
        question: { id: "q", format: "free-text", difficulty: 0 },
        evidence: { retrieval: "recalled" },
        answeredAt: new Date(now.getTime() - 60_000),
      },
    ];
    const pick = (t: Tunables) =>
      pickPracticeItem({ items, edges: [], history, tunables: t, now, random: () => 0.75 });
    // The threshold changes nothing about which item is picked or how it scores.
    expect(pick(set(base, { C110: 0 }))).toEqual(pick(base));
  });
});

// A stored course with one mapped part and off-syllabus parts of different kinds.
function course(): ExtractedCourse {
  return {
    files: [{ fileName: "p.pdf", kind: "past-paper", year: 2024, number: null }],
    syllabus: {
      courseTitle: "Sample",
      source: "inferred",
      academicYear: null,
      examFormat: null,
      fileName: null,
      topics: [{ id: "first", title: "First", summary: "", lectures: ["notes"] }],
    },
    map: {
      items: [
        { id: "area", label: "Area" },
        { id: "volume", label: "Volume" },
      ],
      edges: [],
      learnTogether: [],
    },
    merges: [],
    linkLog: [],
    papers: [
      {
        fileName: "p.pdf",
        year: 2024,
        sections: [],
        parts: [
          {
            id: "Q1",
            question: "1",
            label: "",
            text: "On syllabus",
            share: 0.5,
            fullText: "Area?",
          },
          {
            id: "Q2",
            question: "2",
            label: "",
            text: "Off",
            share: 0.25,
            fullText: "Prove it for n dimensions.",
          },
          { id: "Q3", question: "3", label: "", text: "Off, no wording", share: 0.25 },
        ],
        tags: [
          { partId: "Q1", primary: ["area"], secondary: [] },
          { partId: "Q2", primary: [], secondary: ["volume"] },
          { partId: "Q3", primary: [], secondary: [] },
        ],
        unmapped: ["Q2", "Q3"],
        rejectedTags: [],
        itemShares: { area: 0.5 },
      },
    ],
  } as unknown as ExtractedCourse;
}

describe("stored stretch parts", () => {
  it("lists off-syllabus parts of a paper open for practice, with tier and prerequisites", async () => {
    const db = openDatabase(":memory:");
    const store = new MapStore(db, new TutorLog(db).localLearner(), "dev");
    await store.save(course());
    // No choice yet: withheld, like a paper saved for timed conditions.
    expect(store.stretchParts()).toEqual([]);
    store.setPaperReservation("p.pdf", "timed");
    expect(store.stretchParts()).toEqual([]);
    store.setPaperReservation("p.pdf", "practice");
    expect(store.stretchParts()).toEqual([
      {
        fileName: "p.pdf",
        partId: "Q2",
        text: "Prove it for n dimensions.",
        tier: "A",
        prerequisiteItemIds: ["volume"],
      },
    ]);
  });
});

describe("stretch turns", () => {
  function data() {
    const d = emptyStudentData("dev");
    d.map.items = [
      {
        id: "area",
        label: "Area",
        sourceQuote: "Area is length times width.",
        source: { fileName: "L1.pdf", pages: [1] },
      },
    ];
    return d;
  }
  const part = {
    fileName: "p.pdf",
    partId: "Q2",
    text: "Prove it for n dimensions.",
    tier: "A" as const,
    prerequisiteItemIds: [],
  };

  it("stores a stretch answer like any other but leaves history and estimates alone", async () => {
    const d = data();
    const db = openDatabase(":memory:");
    const tunables = await loadTunables();
    const study = await openChatStudy(db, tunables, async () => d);
    const store = new PracticeStore(db, new TutorLog(db).localLearner(), practiceSnapshot(d));
    const pending = store.publish(stretchSpec(part), 0, 0, undefined, stretchSource(part));
    expect(pending.stretch).toEqual({ fileName: "p.pdf", partId: "Q2", tier: "A" });
    expect(store.pending()?.stretch?.tier).toBe("A");

    // The chat loop returns the stretch brief as written, with no lesson.
    expect(await study.next(undefined, now)).toMatchObject({
      done: false,
      lesson: false,
      stretch: { fileName: "p.pdf", tier: "A" },
      question: "Prove it for n dimensions.",
    });
    const before = (await study.progress(now))!;
    await study.next(
      {
        marked: {
          question: "Prove it for n dimensions.",
          answer: "By induction.",
          score: 0.5,
          markingConfidence: 0.8,
          feedback: "Partly.",
        },
      },
      now,
    );
    // The mark is stored: one answered stretch row with its mark and tier ...
    const rows = db
      .prepare(
        `SELECT s.source_tier AS tier, m.score FROM stretch_turns s
         JOIN practice_questions p ON p.id = s.practice_question_id
         JOIN answer_part_marks m ON m.answer_id = p.answer_id`,
      )
      .all();
    expect(rows).toEqual([{ tier: "A", score: 0.5 }]);
    // ... but no topic turn exists, so no estimate moved.
    expect(store.history()).toEqual([]);
    const after = (await study.progress(now))!;
    expect(after.topics).toEqual(before.topics);
    expect(after.answered).toBe(before.answered);
  });

  it("offers no stretch from the loop while C109 or C110 is TBD", async () => {
    const d = data();
    d.learner.tunableOverrides = {
      C109: { manual: { value: 1, setAt: stamp } },
    };
    const db = openDatabase(":memory:");
    const study = await openChatStudy(
      db,
      await loadTunables(),
      async () => d,
      async () => [],
      async () => [part],
    );
    await study.next({ endPlacement: true }, now);
    const brief = await study.next(undefined, now);
    expect(brief).toMatchObject({ done: false, topic: "Area" });
    expect(brief).not.toHaveProperty("question");
  });
});

describe("offering a stretch part from a replayed history", () => {
  const items = [{ id: "area" }];
  const part = { ...partsA[0]!, prerequisiteItemIds: ["area"], text: "Why?" };
  const recalled = (minutesAgo: number): PracticeTurn => ({
    itemId: "area",
    score: 1,
    question: { id: `q${minutesAgo}`, format: "free-text", difficulty: 0 },
    evidence: { retrieval: "recalled" },
    answeredAt: new Date(now.getTime() - minutesAgo * 60_000),
  });

  it("offers once the replay shows a mastered prerequisite, and not for a fresh learner", async () => {
    const t = set(await loadTunables(), { C109: 1, C110: 0.1 });
    const args = { parts: [part], items, edges: [], tunables: t, now, random: () => 0 };
    expect(offerStretch({ ...args, history: [] })).toBeUndefined();
    expect(offerStretch({ ...args, history: [recalled(10), recalled(5)] })).toEqual(part);
  });

  it("offers nothing when there are no stored parts", async () => {
    const t = set(await loadTunables(), { C109: 1, C110: 0.1 });
    expect(
      offerStretch({ parts: [], items, edges: [], history: [recalled(5)], tunables: t, now }),
    ).toBeUndefined();
  });
});
