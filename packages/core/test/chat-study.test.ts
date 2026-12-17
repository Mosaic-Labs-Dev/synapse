import { afterEach, expect, it, vi } from "vitest";
import {
  emptyStudentData,
  loadTunables,
  openChatStudy,
  openDatabase,
  PracticeConflict,
  type StudentData,
} from "../src/index.js";
import { PracticeStore } from "../src/db/practice-store.js";
import { practiceSnapshot, TutorLog } from "../src/index.js";

function course(): StudentData {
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
  return data;
}

const mark = (score: number) => ({
  marked: {
    question: "What is the area of a 3 by 4 rectangle?",
    answer: "12",
    score,
    markingConfidence: 0.9,
    feedback: "Right.",
  },
});

async function setup(data: StudentData | null = course()) {
  const db = openDatabase(":memory:");
  const study = await openChatStudy(db, await loadTunables(), async () => data);
  const history = () =>
    new PracticeStore(db, new TutorLog(db).localLearner(), practiceSnapshot(data!)).history();
  return { db, study, history };
}

it("returns a brief, keeps it until answered, and stores the chat model's mark with timing", async () => {
  const { study, history } = await setup();
  const t0 = new Date("2027-01-10T09:00:00Z");
  const first = await study.next(undefined, t0);
  expect(first).toMatchObject({ done: false, fileName: expect.stringMatching(/L[12]\.pdf/u) });
  expect(await study.next(undefined, t0)).toEqual(first);
  const second = await study.next(mark(1), new Date(t0.getTime() + 30_000));
  expect(second).toMatchObject({ done: false });
  const saved = history();
  expect(saved).toHaveLength(1);
  expect(saved[0]!.score).toBe(1);
});

it("records a skip without a mark and leaves the skipped topic out of the next pick", async () => {
  const { study, history, db } = await setup();
  const first = await study.next();
  if (!("topic" in first)) throw new Error("Expected a brief");
  const next = await study.next({ skipped: true });
  if (!("topic" in next)) throw new Error("Expected a brief");
  expect(next.topic).not.toBe(first.topic);
  expect(history()).toHaveLength(0);
  expect(db.prepare("SELECT body FROM notes").all()).toEqual([
    { body: "Skipped a question in chat." },
  ]);
});

it("rejects a mark or skip with no question waiting, and reports a missing course", async () => {
  const { study } = await setup();
  await expect(study.next(mark(1))).rejects.toBeInstanceOf(PracticeConflict);
  await expect(study.next({ skipped: true })).rejects.toBeInstanceOf(PracticeConflict);
  const empty = await setup(null);
  expect(await empty.study.next()).toEqual({ noCourse: true });
});

it("saves the exam date for the course and reports progress weakest first", async () => {
  const { study } = await setup();
  await expect(study.setExamDate("next June")).rejects.toBeInstanceOf(PracticeConflict);
  expect(await study.setExamDate("2027-06-01")).toBe(true);
  // Answers are stamped with the real clock, so read progress at the real time.
  await study.next();
  await study.next(mark(1));
  const progress = (await study.progress())!;
  expect(progress).toMatchObject({ examDate: "2027-06-01", answered: 1 });
  expect(progress.topics).toHaveLength(2);
  expect(progress.topics.at(-1)).toMatchObject({ attempts: 1, learned: true });
  expect(progress.topics[0]!.chanceNow).toBeLessThan(progress.topics[1]!.chanceNow);
});

it("marks a never-studied topic as a lesson and later turns as practice", async () => {
  const data = course();
  data.map.items = data.map.items.slice(0, 1);
  const { study } = await setup(data);
  expect(await study.next({ endPlacement: true })).toMatchObject({ done: false, lesson: true });
  expect(await study.next(mark(0))).toMatchObject({ done: false, lesson: false });
});

afterEach(() => vi.restoreAllMocks());

const past = (itemId: string, answeredOn: string, score = 1) => ({
  itemId,
  question: "State the rule.",
  answer: "Length times width.",
  score,
  markingConfidence: 0.9,
  feedback: "",
  answeredOn,
});

it("lists the course topics for matching old work", async () => {
  const { study } = await setup();
  expect(await study.topics()).toEqual([
    { id: "area", label: "Area of a rectangle" },
    { id: "volume", label: "Volume of a cuboid" },
  ]);
});

it("imports old marked answers so the next pick moves on from what is already known", async () => {
  // A middle draw makes Thompson sampling use each belief's mean.
  vi.spyOn(Math, "random").mockReturnValue(0.75);
  const now = new Date();
  const day = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const fresh = await setup();
  const { study, history } = await setup();
  // An exam tomorrow, so the pick does not hinge on forgetting before it.
  for (const s of [fresh.study, study]) await s.setExamDate(day(1));
  // Without the placement test, so the selector makes the pick.
  const first = await fresh.study.next({ endPlacement: true }, now);
  if (!("topic" in first)) throw new Error("Expected a brief");
  const known = course().map.items.find((i) => i.label === first.topic)!.id;
  // Eight right answers a week apart, as from a term of supervisions.
  for (const n of [-56, -49, -42, -35, -28, -21, -14, -7])
    expect(await study.recordPast(past(known, day(n)), now)).toBe(true);
  expect(history().map((h) => h.itemId)).toEqual(Array(8).fill(known));
  const next = await study.next({ endPlacement: true }, now);
  if (!("topic" in next)) throw new Error("Expected a brief");
  expect(next.topic).not.toBe(first.topic);
});

it("replays imports in date order and leaves a waiting brief in place", async () => {
  const { study, history } = await setup();
  const brief = await study.next();
  await study.recordPast(past("volume", "2026-11-02", 0));
  await study.recordPast(past("area", "2026-11-01", 1));
  expect(history().map((h) => [h.itemId, h.answeredAt.toISOString()])).toEqual([
    ["area", "2026-11-01T00:00:00.000Z"],
    ["volume", "2026-11-02T00:00:00.000Z"],
  ]);
  // The same brief waits; it is no longer a lesson once its topic has history.
  expect(await study.next()).toMatchObject({ topic: (brief as { topic: string }).topic });
  await study.next(mark(1));
  expect(history()).toHaveLength(3);
});

it("rejects an unknown topic, a bad date and a future date", async () => {
  const { study, history } = await setup();
  await expect(study.recordPast(past("nope", "2026-11-01"))).rejects.toBeInstanceOf(
    PracticeConflict,
  );
  await expect(study.recordPast(past("area", "1 Nov"))).rejects.toBeInstanceOf(PracticeConflict);
  await expect(
    study.recordPast(past("area", "2027-01-02"), new Date("2027-01-01T12:00:00Z")),
  ).rejects.toBeInstanceOf(PracticeConflict);
  expect(history()).toHaveLength(0);
  expect(await (await setup(null)).study.recordPast(past("area", "2026-11-01"))).toBe(false);
});

it("runs a placement test first: asks without teaching, then teaches what was missed", async () => {
  const { study, history } = await setup();
  const first = await study.next();
  expect(first).toMatchObject({ done: false, placement: true, lesson: false });
  const second = await study.next(mark(0));
  expect(second).toMatchObject({ done: false, placement: true, lesson: false });
  if (!("topic" in first) || !("topic" in second)) throw new Error("Expected briefs");
  expect(second.topic).not.toBe(first.topic);
  // Both items asked, so placement ends and practice starts with a lesson.
  const third = await study.next(mark(1));
  expect(third).toMatchObject({ done: false, placement: false, lesson: true });
  expect(history().map((h) => h.kind)).toEqual(["placement", "placement"]);
});

it("ends the placement test when the learner asks, and keeps it ended", async () => {
  const { study } = await setup();
  expect(await study.next()).toMatchObject({ placement: true });
  expect(await study.next({ endPlacement: true })).toMatchObject({
    placement: false,
    lesson: true,
  });
  await study.next(mark(1));
  expect(await study.next()).toMatchObject({ placement: false });
});
