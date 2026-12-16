import { expect, it, onTestFinished } from "vitest";
import type { ActivityRequest } from "../src/activity.js";
import { openDatabase } from "../src/db/database.js";
import { PracticeStore } from "../src/db/practice-store.js";
import { TutorLog } from "../src/db/tutor-log.js";
import { studyOrder } from "../src/guided-order.js";
import { nextActivity } from "../src/guided.js";
import type { LlmClient } from "../src/llm/llm.js";
import type { Edge } from "../src/map/types.js";
import type { QuestionSpec } from "../src/queue/types.js";
import { loadTunables } from "../src/tunables/tunables.js";

function edge(from: string, to: string, anyOfGroup?: string): Edge {
  return { from, to, anyOfGroup, confidence: 1, source: "stated" };
}

// Script a learner who follows the recommendation, including mandatory
// lessons. Read the next choice back from storage, not the model's label.
async function course(ids: string[], edges: Edge[], study = true) {
  const items = ids.map((id) => ({ id, label: id, sourceQuote: "Course passage for " + id }));
  const map = { items, edges, learnTogether: [] };
  const tunables = await loadTunables();
  const db = openDatabase(":memory:");
  onTestFinished(() => db.close());
  const learner = new TutorLog(db).localLearner();
  const reopen = () => new PracticeStore(db, learner, "synthetic");
  const requests: ActivityRequest[] = [];
  const llm: LlmClient = {
    async complete({ messages }) {
      const request: ActivityRequest = JSON.parse(messages[0]!.content);
      requests.push(request);
      const target =
        request.targets.find((t) => t.label === request.instruction)?.key ??
        request.targets[0]!.key;
      const plan = request.study?.plan;
      const prompt = "Exercise " + request.turn;
      const text = JSON.stringify(
        plan === "introduce" || plan === "reteach"
          ? { target, kind: "text", prompt: "Explanation " + request.turn }
          : {
              target,
              kind: "worded",
              prompt,
              difficulty: 0,
              marks: 1,
              criteria: "Show the method.",
            },
      );
      return { text };
    },
  };
  const next = (instruction: string, continuation?: string) =>
    nextActivity(
      reopen(),
      llm,
      items,
      tunables,
      async () => {},
      instruction,
      continuation,
      study ? { map, profile: undefined } : undefined,
    );
  function answer(score: number) {
    const pending = reopen().pending()!;
    const itemId = pending.spec.itemIds[0]!;
    reopen().save(pending.token, "private response", 100, {
      parts: [{ itemId, score, markingConfidence: 1, feedback: "Comment" }],
    });
    return itemId;
  }
  return {
    requests,
    async attempt(score: number, instruction = "") {
      const result = await next(instruction);
      if ("continuation" in result && result.continuation) await next("", result.continuation);
      return answer(score);
    },
    seed(id: string, score: number, memory = false) {
      const store = reopen();
      const prompt = "Earlier question on " + id;
      const criteria = "Private grading notes";
      const spec = {
        version: 1,
        format: "free-text",
        answerType: "text",
        prompt,
        itemIds: [id],
        rubric: [{ itemId: id, criteria, marks: 1 }],
      } satisfies QuestionSpec;
      const raw = memory
        ? JSON.stringify({
            kind: "memory",
            tag: "memorisation",
            target: 0,
            prompt,
            criteria,
            marks: 1,
            difficulty: 0,
          })
        : undefined;
      store.publish(spec, 0, store.history().length, raw);
      answer(score);
      if (memory) db.exec("UPDATE answers SET created_at = '2000-01-01T00:00:00.000Z'");
    },
  };
}

// With these map orders the visits-first drill breaks every tie just as
// ADR-0138 did (ready before unready). Both controls see the same scores.
it.each([true, false])(
  "compares choices after a failed foundation (dependent: %s)",
  async (dependent) => {
    const ids = ["foundation", "other"];
    if (dependent) ids.push("application");
    const edges = dependent ? [edge("foundation", "application")] : [];
    const old = await course(ids, edges, false);
    const current = await course(ids, edges);
    for (const run of [old, current]) {
      run.seed("foundation", 0);
      run.seed("foundation", 0.5);
      expect(await run.attempt(1)).toBe("other");
    }
    expect(await old.attempt(1)).toBe(dependent ? "application" : "other");
    expect(await current.attempt(1)).toBe("foundation");
    if (dependent) expect(await current.attempt(1)).toBe("application");
  },
);

it("uses the latest score of any alternative, requires the other groups and ignores ambiguous edges", async () => {
  const setup = () =>
    course(
      ["target", "left", "right", "extra", "uncertain"],
      [
        edge("left", "target", "routes"),
        edge("right", "target", "routes"),
        edge("extra", "target"),
        { ...edge("uncertain", "target"), ambiguous: true },
      ],
    );
  const missing = await setup();
  missing.seed("left", 1);
  expect(await missing.attempt(1)).toBe("right");
  const ready = await setup();
  ready.seed("left", 1);
  ready.seed("extra", 1);
  expect(await ready.attempt(1)).toBe("target");
  const lost = await setup();
  lost.seed("left", 1);
  lost.seed("left", 0);
  lost.seed("extra", 1);
  expect(await lost.attempt(1)).toBe("right");
});

it("rotates after a failed recheck and returns to every target despite a persistent cycle", async () => {
  const run = await course(["a", "b", "c", "d"], [edge("c", "d"), edge("d", "c")]);
  const sequence: string[] = [];
  for (let turn = 0; turn < 24; turn++) sequence.push(await run.attempt(0));
  expect(sequence.slice(0, 4)).toEqual(["a", "a", "b", "b"]);
  expect(sequence.join("")).not.toMatch(/(.)\1\1/);
  for (const id of ["a", "b", "c", "d"]) {
    expect(sequence.filter((selected) => selected === id).length).toBeGreaterThan(1);
  }
});

it("keeps a named dependent available for a redirect while excluding unsafe material", async () => {
  const run = await course(
    ["/usr/bin/private", "origin", "other", "application"],
    [edge("origin", "application")],
  );
  expect(await run.attempt(1, "application")).toBe("application");
  expect(run.requests[0]?.targets.map((t) => t.label)).toEqual(["origin", "other", "application"]);
  expect(JSON.stringify(run.requests)).not.toContain("/usr/bin/private");
  expect(await run.attempt(1)).toBe("origin");
});

it("replays a due card first and holds all trailing partial recalls behind fresh work", async () => {
  const run = await course(["other", "fact", "second"], [edge("fact", "second")]);
  run.seed("fact", 1, true);
  run.seed("second", 1, true);
  run.seed("other", 1);
  expect(await run.attempt(0.5)).toBe("fact");
  expect(await run.attempt(0.5)).toBe("second");
  expect(run.requests).toHaveLength(0);
  expect(await run.attempt(1, "Change topic")).toBe("other");
  expect(run.requests[0]?.targets).toContainEqual(expect.objectContaining({ memory: "waiting" }));
  expect(["fact", "second"]).toContain(await run.attempt(1));
  expect(run.requests).toHaveLength(1);
});

it("distinguishes weak evidence from a weak estimate, preserving stable ties and a fixed prior", () => {
  const compare = studyOrder([], 2, new Set(["a", "b"]), new Set());
  const entry = (id: string, mean: number, uncertainty: number) => ({
    item: { id },
    visits: 1,
    lastVisit: 1,
    lastScore: 1,
    ability: { mean, uncertainty },
  });
  const sure = entry("a", 0.5, 0.5);
  const unsure = entry("b", 0.6, 1);
  expect([sure, unsure].sort(compare)).toEqual([unsure, sure]);
  expect(compare(entry("a", 0, 0), entry("b", 0, 0))).toBe(0);
});

it("serves the oldest waiting dependent even as other targets become overdue in pairs", async () => {
  const run = await course(["a", "b", "c", "d", "e"], [edge("a", "e")]);
  const visits = [];
  for (let turn = 0; turn < 20; turn++) visits.push(await run.attempt(0));
  expect(visits.join("")).toBe("aabbccddeeaabbccddee");
});
