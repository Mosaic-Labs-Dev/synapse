import { expect, it, vi } from "vitest";
import {
  emptyMap,
  emptyStudentData,
  extractMap,
  loadTunables,
  MemoryStore,
  openDatabase,
  type LlmClient,
} from "@synapse/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.js";
import { createApp } from "../src/app.js";

const script = new URL("./geometry-practice.mjs", import.meta.url);
const fixture: LlmClient = (await import(script.href)).geometryProvider();

async function setup() {
  const db = openDatabase(":memory:");
  const store = new MemoryStore();
  const course = geometryCourse();
  const data = emptyStudentData("dev");
  data.map = await extractMap(course.llm, course.documents, emptyMap(), { embedder: null });
  await store.save(data);
  const tunables = await loadTunables();
  const complete = vi.fn(fixture.complete);
  const start = () => createApp({ store, llm: { complete }, tunables, practiceDb: () => db });
  let app = start();
  const headers = { Origin: "http://localhost", "Content-Type": "application/json" };
  const snapshot = (
    await app.request("/api/course/example", { method: "POST", headers, body: "{}" })
  ).headers.get("X-Vanilla-Course")!;
  function send(action: string, body: object) {
    return app.request("/api/course/" + action, {
      method: "POST",
      headers: { ...headers, "X-Vanilla-Course": snapshot },
      body: JSON.stringify(body),
    });
  }
  async function post(action: string, body: object) {
    const response = await send(action, body);
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(JSON.stringify(result)).not.toMatch(
      /"(criteria|correctOption|distractors|fileName|quote|pages|rubric|tag|sourceQuote)":/u,
    );
    return result;
  }
  return {
    db,
    store,
    send,
    complete,
    restart: () => {
      app = start();
    },
    next: async (instruction = "", continuation?: string) =>
      (await post("activity", { consent: true, instruction, continuation })) as {
        kind: string;
        token?: string;
        continuation?: string;
        prompt: string;
        options?: string[];
        visual?: object;
        usedInstruction: boolean;
      },
    mark: (token: string, answer: string) =>
      post("evaluate", { consent: true, token, answer, responseTimeMs: 1000 }),
  };
}

it("delivers all nine formats, with one stored mark per test and no credit for teaching", async () => {
  const s = await setup();
  try {
    const turns = [
      ["worded", "12 centimeters squared"],
      ["text"],
      ["open", "30"],
      ["image"],
      ["drawing", "3 rows of 4 squares"],
      ["video"],
      ["choice", "1"],
      ["worked"],
      ["memory", "length times width"],
    ] as const;
    let marks = 0;
    let continuation: string | undefined;
    for (const [kind, answer] of turns) {
      const view = await s.next("", continuation);
      continuation = view.continuation;
      expect(view.kind).toBe(kind);
      expect(view.prompt).not.toContain("Enter a number");
      if (kind === "image" || kind === "video") expect(view.visual).toBeTruthy();
      if (answer !== undefined) {
        expect(view.token).toBeTruthy();
        if (kind === "choice") {
          s.restart();
          expect((await s.next()).options).toEqual(view.options);
        }
        const result = await s.mark(view.token!, answer);
        expect(result).toEqual({ score: 1, feedback: "" });
        const calls = s.complete.mock.calls.length;
        expect(await s.mark(view.token!, answer)).toEqual(result);
        expect(s.complete).toHaveBeenCalledTimes(calls);
        marks++;
      } else expect(view.token).toBeUndefined();
      expect(s.db.prepare("select id from answers").all()).toHaveLength(marks);
    }
    s.restart();
    await s.next("another memory card");
    const selection = JSON.parse(s.complete.mock.calls.at(-1)![0].messages[0]!.content);
    expect(selection.targets).toContainEqual(expect.objectContaining({ memory: "waiting" }));
    expect(s.db.prepare("select id from answers").all()).toHaveLength(5);
  } finally {
    s.db.close();
  }
});

it("uses a request only for a fresh selection and gives a concise correction on a miss", async () => {
  const s = await setup();
  try {
    expect((await s.send("activity", { instruction: "next" })).status).toBe(400);
    expect(
      (await s.send("activity", { consent: true, instruction: "next", score: 1 })).status,
    ).toBe(400);
    expect(s.complete).not.toHaveBeenCalled();
    const first = await s.next();
    const instruction = "Move on to volume";
    expect(await s.next(instruction)).toMatchObject({ token: first.token, usedInstruction: false });
    expect(s.complete).toHaveBeenCalledTimes(1);
    expect(await s.mark(first.token!, "12 cm")).toEqual({
      score: 0,
      feedback: "The area of a rectangle is its length times its width.",
    });
    const before = await s.store.load("dev");
    const next = await s.next(instruction);
    expect(next.prompt).toContain("volume");
    expect(next.usedInstruction).toBe(true);
    expect(s.complete.mock.calls.at(-1)![0].messages[0]!.content).toContain(instruction);
    expect(await s.store.load("dev")).toEqual(before);
    expect(s.db.prepare("select score from answer_part_marks").all()).toEqual([{ score: 0 }]);
  } finally {
    s.db.close();
  }
});

it("replays a lesson until its own Next is pressed and never marks it", async () => {
  const s = await setup();
  try {
    const lesson = await s.next("show an image");
    expect(lesson.kind).toBe("image");
    expect(lesson.continuation).toBeTruthy();
    expect((await s.next()).continuation).toEqual(lesson.continuation);
    expect(
      (await s.send("activity", { consent: true, instruction: "", continuation: "stale" })).status,
    ).toBe(409);
    expect(s.complete).toHaveBeenCalledTimes(1);
    expect((await s.next("", lesson.continuation)).kind).toBe("drawing");
    expect(s.db.prepare("select id from answers").all()).toHaveLength(0);
  } finally {
    s.db.close();
  }
});

it("corrects the selected distractor without labelling the learner", async () => {
  const s = await setup();
  try {
    const question = await s.next("choice");
    expect(question.kind).toBe("choice");
    expect(await s.mark(question.token!, "0")).toEqual({
      score: 0,
      feedback: "24 cm³ — Adding the height to the base area mixes length and area.",
    });
    expect(s.complete).toHaveBeenCalledTimes(1);
  } finally {
    s.db.close();
  }
});

it("returns the same tagged card with a new token once due, without another generation", async () => {
  const s = await setup();
  try {
    const first = await s.next("memory");
    expect(first.kind).toBe("memory");
    await s.mark(first.token!, "length times width");
    s.restart();
    const before = s.complete.mock.calls.length;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2150-01-01T00:00:00Z"));
    const due = await s.next();
    expect(due.kind).toBe("memory");
    expect(due.prompt).toBe(first.prompt);
    expect(due.token).not.toBe(first.token);
    expect(s.complete).toHaveBeenCalledTimes(before);
    await s.mark(due.token!, "length times width");
    await s.next();
    const selection = JSON.parse(s.complete.mock.calls.at(-1)![0].messages[0]!.content);
    expect(selection.targets).toContainEqual(expect.objectContaining({ memory: "waiting" }));
  } finally {
    vi.useRealTimers();
    s.db.close();
  }
});

it("asks the marker to repair a citation before storing or displaying feedback", async () => {
  const s = await setup();
  try {
    const first = await s.next();
    s.complete.mockResolvedValueOnce({
      text: JSON.stringify({
        parts: [
          {
            itemId: "target",
            score: 0,
            markingConfidence: 1,
            feedback: "See slide 4 of notes.pdf",
          },
        ],
      }),
    });
    const clean = JSON.stringify({
      parts: [
        {
          itemId: "target",
          score: 0,
          markingConfidence: 1,
          feedback: "Multiply the length by the width.",
        },
      ],
    });
    s.complete.mockResolvedValueOnce({ text: clean });
    expect(await s.mark(first.token!, "0")).toEqual({
      score: 0,
      feedback: "Multiply the length by the width.",
    });
    expect(s.db.prepare("select feedback from answer_part_marks").all()).toEqual([
      { feedback: "Multiply the length by the width." },
    ]);
  } finally {
    s.db.close();
  }
});
