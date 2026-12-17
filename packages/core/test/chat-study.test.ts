import { expect, it } from "vitest";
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
  expect(await study.next()).toMatchObject({ done: false, lesson: true });
  expect(await study.next(mark(0))).toMatchObject({ done: false, lesson: false });
});
