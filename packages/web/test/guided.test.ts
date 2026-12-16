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

async function setup(prepare?: (items: Awaited<ReturnType<typeof extractMap>>["items"]) => void) {
  const db = openDatabase(":memory:");
  const store = new MemoryStore();
  const course = geometryCourse();
  const data = emptyStudentData("dev");
  data.map = await extractMap(course.llm, course.documents, emptyMap(), { embedder: null });
  prepare?.(data.map.items);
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
    s.restart();
    expect(await s.next("Test another idea")).toEqual({ ...lesson, usedInstruction: false });
    expect(JSON.stringify(lesson)).not.toMatch(
      /"(target|itemId|instruction|turns|lessons|study)":/,
    );
    expect((await s.send("practice", { consent: true })).status).toBe(409);
    expect((await s.send("activity", { consent: true, instruction: "", study: true })).status).toBe(
      409,
    );
    expect(
      (await s.send("activity", { consent: true, instruction: "", continuation: "stale" })).status,
    ).toBe(409);
    expect(s.complete).toHaveBeenCalledTimes(1);
    const check = await s.next("", lesson.continuation);
    expect(check.kind).toBe("drawing");
    s.restart();
    expect(
      (
        await s.send("activity", {
          consent: true,
          instruction: "",
          continuation: lesson.continuation,
        })
      ).status,
    ).toBe(409);
    expect((await s.next()).token).toBe(check.token);
    expect(s.complete).toHaveBeenCalledTimes(2);
    expect(s.db.prepare("select id from answers").all()).toHaveLength(0);
  } finally {
    s.db.close();
  }
});

it("retries a failed lesson check with the same continuation and rejects a late response", async () => {
  const s = await setup();
  try {
    const lesson = await s.next("show an image");
    const body = { consent: true, instruction: "", continuation: lesson.continuation };
    s.complete.mockRejectedValueOnce(new Error("provider unavailable"));
    expect((await s.send("activity", body)).status).toBe(503);
    s.restart();
    expect(await s.next()).toEqual({ ...lesson, usedInstruction: false });
    expect(s.complete).toHaveBeenCalledTimes(2);
    let begin!: () => void;
    const started = new Promise<void>((resolve) => {
      begin = resolve;
    });
    let finish!: () => void;
    const hold = new Promise<void>((resolve) => {
      finish = resolve;
    });
    s.complete.mockImplementationOnce(async (request) => {
      begin();
      await hold;
      return fixture.complete(request);
    });
    const slow = s.send("activity", body);
    await started;
    expect((await s.send("activity", body)).status).toBe(503);
    expect(s.db.isTransaction).toBe(false);
    s.restart();
    expect(await s.next()).toEqual({ ...lesson, usedInstruction: false });
    const winner = await s.next("", lesson.continuation);
    finish();
    expect((await slow).status).toBe(409);
    expect((await s.next()).token).toBe(winner.token);
    await s.mark(winner.token!, "3 rows of 4 squares");
    expect((await s.send("activity", body)).status).toBe(409);
    expect(s.db.prepare("SELECT id FROM practice_questions").all()).toHaveLength(1);
    expect(s.db.prepare("SELECT id FROM answers").all()).toHaveLength(1);
    expect(s.complete).toHaveBeenCalledTimes(5);
  } finally {
    s.db.close();
  }
});

it.each(["profile", "learner"])(
  "keeps the original lesson if the %s changes during generation",
  async (change) => {
    const s = await setup();
    try {
      const data = (await s.store.load("dev"))!;
      const lesson = await s.next("show an image");
      s.complete.mockImplementationOnce(async (request) => {
        if (change === "profile") await s.store.save({ ...data, profile: "Changed." });
        else s.db.exec("INSERT INTO learners SELECT 'other', created_at, updated_at FROM learners");
        return fixture.complete(request);
      });
      const res = await s.send("activity", {
        consent: true,
        instruction: "",
        continuation: lesson.continuation,
      });
      expect(res.status).toBe(409);
      expect(s.db.prepare("SELECT id FROM practice_questions").all()).toEqual([]);
      await s.store.save(data);
      s.db.exec("DELETE FROM learners WHERE id = 'other'");
      s.restart();
      expect(await s.next()).toEqual({ ...lesson, usedInstruction: false });
      expect(s.complete).toHaveBeenCalledTimes(2);
    } finally {
      s.db.close();
    }
  },
);

it("keeps a redirected lesson on its own topic across restart and grading", async () => {
  const s = await setup();
  try {
    const area = { kind: "text", prompt: "Area counts squares in a single layer." };
    const volume = { kind: "text", prompt: "Volume counts cubes across all layers." };
    const redirect = "Explain volume instead";
    async function guide(turn: object, continuation?: string, instruction = "") {
      s.complete.mockImplementationOnce(async ({ messages }) => {
        const request = JSON.parse(messages[0]!.content);
        return { text: JSON.stringify({ target: request.targets[0].key, ...turn }) };
      });
      const response = await s.send("activity", {
        consent: true,
        study: true,
        instruction,
        continuation,
      });
      expect(response.status).toBe(200);
      return (await response.json()) as { continuation?: string; token?: string };
    }
    const recent = () => {
      const raw = s.complete.mock.calls.at(-1)![0].messages[0]!.content;
      expect(raw).not.toContain("itemId");
      return JSON.parse(raw).study.recent;
    };
    const first = await guide(area);
    const second = await guide({ ...volume, target: 1 }, first.continuation, redirect);
    s.restart();
    const question = await guide(
      {
        kind: "worded",
        prompt: "How many unit cubes fill a 2 by 3 by 4 box?",
        marks: 1,
        criteria: "Multiply all three dimensions.",
        difficulty: 0,
      },
      second.continuation,
    );
    expect(recent()).toEqual([{ ...volume, instruction: redirect }]);
    s.complete.mockResolvedValueOnce({
      text: JSON.stringify({
        parts: [
          { itemId: "target", score: 0, markingConfidence: 1, feedback: "Include the height." },
        ],
      }),
    });
    await s.mark(question.token!, "6");
    s.restart();
    await guide({ kind: "text", prompt: "Each layer contains six cubes." });
    expect(recent()).toEqual([
      { ...volume, instruction: redirect },
      expect.objectContaining({ kind: "worded", score: 0 }),
    ]);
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

const freshQuestion = {
  text: JSON.stringify({
    kind: "worded",
    target: 0,
    prompt: "What is the area of a 2 cm by 4 cm label?",
    difficulty: 0,
    marks: 1,
    criteria: "Eight square centimetres.",
  }),
};

it("defers partial recall across a restart without losing the original due card", async () => {
  const s = await setup((items) => items.splice(1));
  try {
    s.complete.mockResolvedValueOnce({
      text: JSON.stringify({
        kind: "memory",
        target: 0,
        prompt: "What is the formula for the area of a rectangle?",
        tag: "memorisation",
        difficulty: 0,
        marks: 1,
        criteria: "Length multiplied by width.",
      }),
    });
    const first = await s.next();
    await s.mark(first.token!, "length times width");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2150-01-01T00:00:00Z"));
    const due = await s.next();
    expect(due.prompt).toBe(first.prompt);
    function grade(score: number) {
      s.complete.mockResolvedValueOnce({
        text: JSON.stringify({
          parts: [
            {
              itemId: "target",
              score,
              markingConfidence: 1,
              feedback: score === 1 ? "Correct." : "Multiply the two lengths.",
            },
          ],
        }),
      });
    }
    grade(0.5);
    expect(await s.mark(due.token!, "length")).toMatchObject({ score: 0.5 });
    s.restart();
    s.complete.mockResolvedValueOnce(freshQuestion);
    const different = await s.next();
    expect(different.kind).toBe("worded");
    const selection = JSON.parse(s.complete.mock.calls.at(-1)![0].messages[0]!.content);
    expect(selection.targets).toMatchObject([{ memory: "waiting", lastScore: 0.5 }]);
    grade(1);
    await s.mark(different.token!, "8");
    const before = s.complete.mock.calls.length;
    const returned = await s.next();
    expect(returned).toMatchObject({ kind: "memory", prompt: first.prompt });
    expect(returned.token).not.toBe(due.token);
    expect(s.complete).toHaveBeenCalledTimes(before);
  } finally {
    vi.useRealTimers();
    s.db.close();
  }
});

it("keeps a disallowed passage or label out of an otherwise usable shortlist", async () => {
  const s = await setup((items) => {
    items[0]!.sourceQuote = "Examples of tools in /usr/bin.";
    items.push({ ...items[1]!, id: "other", label: 'Private {"rubric":true}' });
  });
  try {
    s.complete.mockResolvedValueOnce(freshQuestion);
    const question = await s.next("Examples of tools");
    expect(question.kind).toBe("worded");
    const body = s.complete.mock.calls[0]![0].messages[0]!.content;
    expect(JSON.parse(body).targets).toHaveLength(1);
    expect(body).not.toMatch(/usr|rubric|Private/);
    s.restart();
    expect((await s.next()).token).toBe(question.token);
    expect(s.complete).toHaveBeenCalledTimes(1);
  } finally {
    s.db.close();
  }
});

it("ends without sending anything when every candidate has a local path", async () => {
  const s = await setup((items) => {
    for (const item of items) item.label = "Example from C:\\Users\\student";
  });
  try {
    expect(await s.next()).toEqual({ done: true });
    expect(s.complete).not.toHaveBeenCalled();
  } finally {
    s.db.close();
  }
});

it.each([false, true])(
  "ends consecutive partial reviews, including after restart (unseen item: %s)",
  async (unseen) => {
    const s = await setup((items) => {
      if (unseen) items.push({ ...items[0]!, id: "third", label: "Area in square units" });
    });
    try {
      function grade(score: number) {
        s.complete.mockResolvedValueOnce({
          text: JSON.stringify({
            parts: [
              {
                itemId: "target",
                score,
                markingConfidence: 1,
                feedback: score === 1 ? "Correct." : "Include both factors.",
              },
            ],
          }),
        });
      }
      const prompts = ["Recall the rectangle area formula.", "Recall the box volume formula."];
      for (const prompt of prompts) {
        s.complete.mockResolvedValueOnce({
          text: JSON.stringify({
            kind: "memory",
            target: 0,
            prompt,
            tag: "memorisation",
            difficulty: 0,
            marks: 1,
            criteria: "Give the correct product.",
          }),
        });
        const first = await s.next();
        expect(first.prompt).toBe(prompt);
        grade(1);
        await s.mark(first.token!, "product");
      }
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2150-01-01T00:00:00Z"));
      const before = s.complete.mock.calls.length;
      for (const prompt of prompts) {
        const due = await s.next();
        expect(due.prompt).toBe(prompt);
        grade(0.5);
        await s.mark(due.token!, "one factor");
        s.restart();
      }
      expect(s.complete).toHaveBeenCalledTimes(before + prompts.length);
      s.complete.mockResolvedValueOnce(freshQuestion);
      const different = await s.next();
      expect(different.kind).toBe("worded");
      const selection = JSON.parse(s.complete.mock.calls.at(-1)![0].messages[0]!.content);
      expect(selection.targets.map((t: { memory: string }) => t.memory)).not.toContain("due");
      if (unseen)
        expect(selection.targets[0]).toMatchObject({ label: "Area in square units", visits: 0 });
      else
        expect(selection.targets.map((t: { memory: string }) => t.memory)).toEqual([
          "waiting",
          "waiting",
        ]);
      s.restart();
      expect((await s.next()).token).toBe(different.token);
      grade(1);
      await s.mark(different.token!, "8");
      const returned = [];
      for (let i = 0; i < prompts.length; i++) {
        const due = await s.next();
        expect(due.kind).toBe("memory");
        returned.push(due.prompt);
        grade(1);
        await s.mark(due.token!, "product");
      }
      expect(returned.sort()).toEqual(prompts.sort());
    } finally {
      vi.useRealTimers();
      s.db.close();
    }
  },
);

it.each([false, true])(
  "keeps the scheduled fact on redirect (after lesson: %s)",
  async (afterLesson) => {
    const s = await setup((items) => {
      items.splice(1);
      items[0]!.sourceQuote =
        "Area is length times width. Perimeter is twice the sum of length and width.";
    });
    const recall = (prompt: string, criteria: string) => ({
      text: JSON.stringify({
        kind: "memory",
        tag: "memorisation",
        difficulty: 0,
        marks: 1,
        target: 0,
        prompt,
        criteria,
      }),
    });
    const area = "What is the formula for the area of a rectangle?";
    try {
      s.complete.mockResolvedValueOnce(recall(area, "Multiply the side lengths."));
      const first = await s.next();
      await s.mark(first.token!, "length times width");
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2150-01-01T00:00:00Z"));
      let continuation: string | undefined;
      if (afterLesson) {
        s.complete.mockResolvedValueOnce({
          text: JSON.stringify({
            kind: "text",
            target: 0,
            prompt: "Perimeter measures the distance around a shape.",
          }),
        });
        const lesson = await s.next("Teach perimeter.");
        expect(lesson.kind).toBe("text");
        continuation = lesson.continuation;
      }
      const corrected = "What is the perimeter of a 2 cm by 4 cm rectangle?";
      s.complete
        .mockResolvedValueOnce(
          recall("Recall the perimeter formula.", "Double the sum of both lengths."),
        )
        .mockResolvedValueOnce({
          text: JSON.stringify({
            ...JSON.parse(freshQuestion.text),
            prompt: corrected,
            criteria: "12 cm.",
          }),
        });
      const alternate = await s.next("Test perimeter.", continuation);
      expect(alternate).toMatchObject({ kind: "worded", prompt: corrected, usedInstruction: true });
      s.complete.mockResolvedValueOnce({
        text: JSON.stringify({
          parts: [{ itemId: "target", score: 1, markingConfidence: 1, feedback: "Correct." }],
        }),
      });
      await s.mark(alternate.token!, "12 cm");
      s.restart();
      const before = s.complete.mock.calls.length;
      const due = await s.next();
      expect(due).toMatchObject({ kind: "memory", prompt: area });
      expect(s.complete).toHaveBeenCalledTimes(before);
      await s.mark(due.token!, "length times width");
      const key = JSON.parse(s.complete.mock.calls.at(-1)![0].messages[0]!.content);
      expect(key.rubric[0].criteria).toBe("Multiply the side lengths.");
    } finally {
      vi.useRealTimers();
      s.db.close();
    }
  },
);

it("uses only the most recent 15 activities while retaining all observations and hiding IDs", async () => {
  const s = await setup((items) => {
    const first = items[0]!;
    first.topicId = "private-identifier";
    first.paperStyle = ["with units", "calculation"];
    first.visualQuote = "Both dimensions are measured with the same ruler.";
  });
  try {
    let continuation: string | undefined;
    for (let i = 0; i < 17; i++) {
      s.complete.mockResolvedValueOnce({
        text: JSON.stringify({ target: 0, kind: "text", prompt: "A shorter explanation " + i }),
      });
      const response = await s.send("activity", {
        consent: true,
        study: true,
        instruction: "Please explain it again",
        continuation,
      });
      expect(response.status).toBe(200);
      continuation = ((await response.json()) as { continuation: string }).continuation;
    }
    const raw = s.complete.mock.calls.at(-1)![0].messages[0]!.content;
    expect(raw).not.toContain("private-identifier");
    const data = JSON.parse(raw);
    expect(data.study.recent).toHaveLength(15);
    expect(data.study.recent[0].prompt).toBe("A shorter explanation 1");
    expect(data.study.recent.at(-1).prompt).toBe("A shorter explanation 15");
    expect(data.study.tested).toBe(0);
    expect(data.targets[0]).toMatchObject({
      paperStyle: ["with units", "calculation"],
      visualEvidence: "Both dimensions are measured with the same ruler.",
    });
    expect(s.db.prepare("SELECT id FROM answers").all()).toHaveLength(0);
  } finally {
    s.db.close();
  }
});

it.each([
  [401, "API key"],
  [404, "model access"],
  [429, "quota"],
  [503, "unavailable"],
] as const)(
  "gives a safe recovery action on provider status %i without discarding the answer",
  async (status, hint) => {
    const s = await setup();
    try {
      const first = await s.next();
      const answer = { token: first.token, consent: true, answer: "12 cm²", responseTimeMs: 100 };
      s.complete.mockRejectedValueOnce(
        Object.assign(new Error("private provider failure"), { status }),
      );
      const failure = await s.send("evaluate", answer);
      expect(failure.status).toBe(503);
      expect(failure.headers.get("X-Vanilla-Recovery")).toBe("1");
      const text = await failure.text();
      expect(text).toContain(hint);
      expect(text).not.toContain("private");
      s.restart();
      expect((await s.next()).token).toBe(first.token);
      expect((await s.send("evaluate", answer)).status).toBe(200);
      expect(s.db.prepare("select id from answers").all()).toHaveLength(1);
    } finally {
      s.db.close();
    }
  },
);
