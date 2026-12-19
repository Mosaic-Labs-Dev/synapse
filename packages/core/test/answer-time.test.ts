import { expect, it } from "vitest";
import {
  answerTimeOrNull,
  AnswerTimer,
  loadTunables,
  openChatStudy,
  openDatabase,
} from "../src/index.js";
import { emptyStudentData } from "../src/index.js";

it("keeps only finite non-negative numbers", () => {
  expect(answerTimeOrNull(0)).toBe(0);
  expect(answerTimeOrNull(2500.5)).toBe(2500.5);
  for (const bad of [-1, NaN, Infinity, "5", null, undefined, {}]) {
    expect(answerTimeOrNull(bad)).toBeNull();
  }
});

it("times from the first start on a monotonic clock, and is unknown before it starts", () => {
  let now = 100;
  const timer = new AnswerTimer(() => now);
  expect(timer.elapsedMs()).toBeNull();
  timer.start();
  now = 400;
  timer.start(); // a re-render does not restart it
  expect(timer.elapsedMs()).toBe(300);
  now = 50; // a clock that goes backwards never gives a negative time
  expect(timer.elapsedMs()).toBe(0);
});

async function answeredTime(responseTimeMs?: number) {
  const data = emptyStudentData("dev");
  data.map.items = [
    {
      id: "area",
      label: "Area",
      sourceQuote: "Area is length times width.",
      source: { fileName: "L1.pdf", pages: [1] },
    },
  ];
  const db = openDatabase(":memory:");
  const study = await openChatStudy(db, await loadTunables(), async () => data);
  await study.next(undefined, new Date("2027-01-10T09:00:00Z"));
  await study.next(
    {
      marked: {
        question: "Q?",
        answer: "12",
        score: 1,
        markingConfidence: 0.9,
        feedback: "Right.",
        ...(responseTimeMs === undefined ? {} : { responseTimeMs }),
      },
    },
    new Date("2027-01-10T09:05:00Z"),
  );
  return db
    .prepare(
      "SELECT response_time_ms AS t FROM answers WHERE response_time_ms IS NOT NULL OR 1 ORDER BY created_at DESC",
    )
    .all();
}

it("stores a widget time, and NULL rather than the server gap when there is none", async () => {
  expect((await answeredTime(1234)).some((r) => r.t === 1234)).toBe(true);
  expect((await answeredTime(0)).some((r) => r.t === 0)).toBe(true);
  expect((await answeredTime()).every((r) => r.t === null)).toBe(true);
  expect((await answeredTime(-5)).every((r) => r.t === null)).toBe(true);
  expect((await answeredTime(Number.NaN)).every((r) => r.t === null)).toBe(true);
});
