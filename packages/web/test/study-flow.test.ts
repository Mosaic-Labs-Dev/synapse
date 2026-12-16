import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { FakeLlm, initialCourse, JsonFileStore, loadTunables, openDatabase } from "@synapse/core";
import { createApp } from "../src/app.js";

const origin = "http://localhost";
const topics = [
  {
    topic: "Probability",
    label: "Complement",
    quote: "The probability of the complement equals one minus the probability of the event.",
    lesson: "Either the event happens or its complement does. Their probabilities add to one.",
    stem: "An event has probability 0.3. What is the probability it does not happen?",
    correction: "Subtract 0.3 from 1 to get 0.7.",
  },
  {
    topic: "Poetry",
    label: "Couplet",
    quote: "A couplet is a pair of successive lines of verse.",
    lesson: "Two consecutive lines form a couplet. They often rhyme.",
    stem: "How many lines form a couplet?",
    correction: "A couplet has two lines.",
  },
];
const question = (prompt: string) => ({
  kind: "worded",
  target: 0,
  prompt,
  criteria: "Private marking instructions for the target",
  difficulty: 0,
  marks: 1,
});

it.each(topics)(
  "starts from an empty directory, teaches the uploaded $topic branch and recovers after a miss",
  async ({ topic, label, quote, lesson, stem, correction }) => {
    const dir = await mkdtemp(join(tmpdir(), "study-flow-"));
    const answers: unknown[] = [
      {
        kind: "lecture",
        title: topic,
        description: label,
        number: 1,
        numberEnd: null,
        year: null,
        confidence: 1,
        reason: "heading",
      },
      {
        sections: [{ title: "Unit", firstPage: 1, lastPage: 1 }],
        items: [
          {
            section: 0,
            slug: "topic",
            label,
            subtopic: "Definition",
            topicPath: ["Concepts", "Terms", "Basics"],
            pages: [1],
            sourceQuote: quote,
            topicId: null,
            exampleQuestion: stem,
          },
        ],
      },
      { links: [] },
      { courseTitle: topic, topics: [{ index: 0, title: topic, summary: label }] },
      // A fresh course must reject a cold test and request a lesson.
      question(stem),
      { kind: "text", target: 0, prompt: lesson },
      { kind: "text", target: 0, prompt: "Start with the definition of " + label + "." },
      question(stem),
      { parts: [{ itemId: "target", score: 0, feedback: correction, markingConfidence: 1 }] },
      { kind: "text", target: 0, prompt: "Let's revisit " + label + "." },
    ];
    const llm = new FakeLlm(answers.map((a) => JSON.stringify(a)));
    const tunables = await loadTunables();
    const file = join(dir, "grades.db");
    let db = openDatabase(file);
    const start = () =>
      createApp({
        store: new JsonFileStore(dir),
        upload: { writer: initialCourse(dir, "dev"), embedder: null },
        llm,
        tunables,
        practiceDb: () => db,
      });
    let app = start();
    const headers = { Origin: origin, "Content-Type": "application/json" };
    const restart = () => {
      db.close();
      db = openDatabase(file);
      app = start();
    };
    try {
      expect(await new JsonFileStore(dir).load("dev")).toBeNull();
      const data = new FormData();
      data.set("profile", "I prefer short lessons");
      data.append("files", new Blob([topic + "\n" + quote]), "private-file.txt");
      const upload = await app.request("/api/upload/course", {
        method: "POST",
        headers: { Origin: origin },
        body: data,
      });
      const reader = upload.body!.getReader();
      let saved = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const event = JSON.parse(new TextDecoder().decode(value));
        expect(event.error).toBeUndefined();
        if (event.review) {
          const reply = await app.request("/api/upload/review/" + event.review, {
            method: "POST",
            headers,
            body: JSON.stringify(event.choices ?? true),
          });
          expect(reply.status).toBe(204);
        }
        if (event.done) saved = true;
      }
      expect(saved).toBe(true);
      expect(JSON.stringify(llm.requests)).not.toContain("I prefer short lessons");
      restart();
      const snapshot = (
        await app.request("/api/course/example", { method: "POST", headers, body: "{}" })
      ).headers.get("X-Vanilla-Course")!;
      async function post(action: string, body: object) {
        const res = await app.request("/api/course/" + action, {
          method: "POST",
          headers: { ...headers, "X-Vanilla-Course": snapshot },
          body: JSON.stringify({ consent: true, ...body }),
        });
        expect(res.status).toBe(200);
        const json = (await res.json()) as {
          kind?: string;
          prompt?: string;
          continuation?: string;
          token?: string;
          score?: number;
        };
        expect(JSON.stringify(json)).not.toMatch(
          /Private marking|private-file|I prefer short lessons|sourceQuote|correctOption|rubric/,
        );
        return json;
      }
      const next = (instruction = "", continuation?: string) =>
        post("activity", { instruction, continuation, study: true });
      const selection = () => JSON.parse(llm.requests.at(-1)!.messages[0]!.content);
      const first = await next();
      expect(first).toMatchObject({ kind: "text", prompt: lesson });
      expect(selection().study).toEqual({
        plan: "introduce",
        total: 1,
        tested: 0,
        recent: [],
        profile: "I prefer short lessons",
      });
      const branch = selection().targets[0].branch;
      expect(branch).toHaveLength(6);
      expect(branch[0]).toEqual({ label: topic, total: 1, tested: 0, meanScore: null });
      expect(selection().targets[0].passage).toBe(quote);
      restart();
      const afterLesson = llm.requests.length;
      expect(await next()).toEqual({ ...first, usedInstruction: false });
      expect(llm.requests).toHaveLength(afterLesson);
      expect(db.prepare("SELECT id FROM sessions").all()).toEqual([]);
      const instruction = "Explain that in simpler words";
      const second = await next(instruction, first.continuation);
      expect(second.continuation).not.toBe(first.continuation);
      restart();
      expect(await next("A different request")).toEqual({ ...second, usedInstruction: false });
      expect(llm.requests).toHaveLength(afterLesson + 1);
      expect(JSON.stringify(second)).not.toContain(instruction);
      const check = await next("", second.continuation);
      expect(check.prompt).toBe(stem);
      expect(db.prepare("SELECT id FROM pending_lessons").all()).toEqual([]);
      expect(selection().study.plan).toBe("check");
      expect(selection().study.recent).toEqual([
        { kind: "text", prompt: lesson },
        { kind: "text", prompt: second.prompt, instruction },
      ]);
      restart();
      const callCount = llm.requests.length;
      expect((await next()).token).toBe(check.token);
      expect(llm.requests).toHaveLength(callCount);
      expect(db.prepare("SELECT id FROM answers").all()).toHaveLength(0);
      const submitted = { token: check.token, answer: "private answer", responseTimeMs: 100 };
      expect(await post("evaluate", submitted)).toMatchObject({ score: 0 });
      restart();
      expect(await post("evaluate", submitted)).toMatchObject({ score: 0 });
      expect((await next()).kind).toBe("text");
      expect(selection().study).toMatchObject({ plan: "reteach", tested: 1 });
      expect(selection().study.recent).toHaveLength(3);
      expect(selection().study.recent.at(-1)).toMatchObject({ score: 0, correction });
      expect(selection().targets[0].branch[0]).toMatchObject({ tested: 1, meanScore: 0 });
      expect(JSON.stringify(selection())).not.toMatch(
        /Private marking|private-file|private answer/,
      );
      expect(db.prepare("SELECT id FROM answers").all()).toHaveLength(1);
      restart();
      const afterCorrection = llm.requests.length;
      expect(await next()).toMatchObject({
        kind: "text",
        prompt: "Let's revisit " + label + ".",
        usedInstruction: false,
      });
      expect(llm.requests).toHaveLength(afterCorrection);
      expect(db.prepare("SELECT id FROM answers").all()).toHaveLength(1);
    } finally {
      db.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
