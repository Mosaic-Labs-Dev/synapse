import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  checkpointKey,
  emptyMap,
  ExtractionCheckpoints,
  extractMap,
  LECTURE_ITEMS_SYSTEM,
  memoryCheckpoints,
  openDatabase,
  STEP_CONTRACTS,
  TutorLog,
  type ExtractedCourse,
  type ExtractionOptions,
  type LlmClient,
  type LlmRequest,
  type UploadedDocument,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

const keyOf = (request: LlmRequest) => JSON.stringify(request);

/** Record the replies of one uninterrupted run, keyed by request. */
async function baseline() {
  const { llm, documents } = geometryCourse();
  const replies = new Map<string, string>();
  const order: string[] = [];
  const recorder: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      replies.set(keyOf(request), reply.text);
      order.push(keyOf(request));
      return reply;
    },
  };
  let saved: ExtractedCourse | undefined;
  const map = await extractMap(recorder, documents, emptyMap(), {
    async save(course) {
      saved = course;
    },
  });
  return { documents, replies, order, map, saved: saved! };
}

/** Answers any request the baseline made, in any order, and can fail on cue. */
function replay(replies: Map<string, string>) {
  const requests: string[] = [];
  const state = { failing: false };
  const llm: LlmClient = {
    async complete(request) {
      if (state.failing) throw new Error("Network down");
      const text = replies.get(keyOf(request));
      if (text === undefined) throw new Error("Unexpected request");
      requests.push(keyOf(request));
      return { text };
    },
  };
  return { llm, requests, state };
}

function run(llm: LlmClient, documents: UploadedDocument[], options: ExtractionOptions) {
  let saved: ExtractedCourse | undefined;
  return extractMap(llm, documents, emptyMap(), {
    ...options,
    async save(course) {
      saved = course;
    },
  }).then((map) => ({ map, saved: saved! }));
}

/** A fresh connection each time, as after a restart. */
function reopen(path: string) {
  const db = openDatabase(path);
  return new ExtractionCheckpoints(db, new TutorLog(db).localLearner());
}

it("resumes after a failure mid-run without repeating finished model calls", async () => {
  const full = await baseline();
  const path = join(await mkdtemp(join(tmpdir(), "synapse-checkpoints-")), "synapse.db");

  // Fail when the links step starts: classify, syllabus, items and merge are done.
  const first = replay(full.replies);
  let atLinks = 0;
  await expect(
    run(first.llm, full.documents, {
      checkpoints: reopen(path),
      progress(step) {
        if (step === "links") {
          atLinks = first.requests.length;
          first.state.failing = true;
        }
      },
    }),
  ).rejects.toThrow(/Network down/);
  expect(atLinks).toBeGreaterThan(0);
  const finished = new Set(first.requests);

  // Reopen the store, as after a restart, and resume.
  const second = replay(full.replies);
  const resumed = await run(second.llm, full.documents, {
    checkpoints: reopen(path),
  });
  expect(second.requests.filter((r) => finished.has(r))).toEqual([]);
  expect(new Set([...first.requests, ...second.requests])).toEqual(new Set(full.order));
  expect(first.requests.length + second.requests.length).toBe(full.order.length);
  expect(resumed.map).toEqual(full.map);
  expect(resumed.saved).toEqual(full.saved);

  // A complete rerun needs no model at all.
  const third = replay(full.replies);
  expect((await run(third.llm, full.documents, { checkpoints: reopen(path) })).map).toEqual(
    full.map,
  );
  expect(third.requests).toEqual([]);

  // Forcing repeats every call and gives the same result.
  const forced = replay(full.replies);
  const again = await run(forced.llm, full.documents, {
    checkpoints: reopen(path),
    force: true,
  });
  expect(forced.requests.sort()).toEqual([...full.order].sort());
  expect(again.saved).toEqual(full.saved);
});

it("asks for confirmation again on resume and reuses only model output", async () => {
  const full = await baseline();
  const checkpoints = memoryCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints });
  let asked = 0;
  const again = replay(full.replies);
  await run(again.llm, full.documents, {
    checkpoints,
    async confirmFiles(choices) {
      asked++;
      return choices;
    },
  });
  expect(asked).toBe(1);
  expect(again.requests).toEqual([]);
});

it("recomputes a step when a file's content changes under the same name", async () => {
  const full = await baseline();
  const checkpoints = memoryCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints });
  const changed = full.documents.map((doc) =>
    doc.name === "Outline.pdf" ? { ...doc, pages: [doc.pages[0] + "\nRevised."] } : doc,
  );
  const seen: string[] = [];
  const llm: LlmClient = {
    async complete(request) {
      seen.push(keyOf(request));
      throw new Error("Unexpected request");
    },
  };
  await expect(run(llm, changed, { checkpoints })).rejects.toThrow(/Unexpected request/);
  // The changed outline is classified again rather than read from a checkpoint.
  expect(seen).toHaveLength(1);
  expect(seen[0]).toContain("Revised.");
});

it("does not store a lecture reply that fails verification", async () => {
  const { llm, documents, files } = geometryCourse();
  files.first.pages[1] = "Unrelated text";
  const checkpoints = memoryCheckpoints();
  await expect(run(llm, documents, { checkpoints })).rejects.toThrow(/passages/);
  // Four classifications, the syllabus and the lecture that passed.
  expect(checkpoints.size).toBe(documents.length + 2);
});

it("keeps each learner's checkpoints apart and removes them with the learner", async () => {
  const db = openDatabase(":memory:");
  const log = new TutorLog(db);
  const a = log.localLearner();
  const b = "0190f5a0-0000-7000-8000-000000000001";
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(b, "x", "x");
  const key = checkpointKey("classify", ["x"]);
  await new ExtractionCheckpoints(db, a).put(key, { kind: "lecture" });
  await new ExtractionCheckpoints(db, a).put(key, { kind: "syllabus" });
  expect(await new ExtractionCheckpoints(db, a).get(key)).toEqual({ kind: "syllabus" });
  expect(await new ExtractionCheckpoints(db, b).get(key)).toBeUndefined();
  expect(db.prepare("SELECT count(*) AS n FROM extraction_checkpoints").get()).toEqual({ n: 1 });
  db.prepare("DELETE FROM learners WHERE id = ?").run(a);
  expect(db.prepare("SELECT count(*) AS n FROM extraction_checkpoints").get()).toEqual({ n: 0 });
});

it("asks the model again on retry when every stored lecture reply had no items", async () => {
  const full = await baseline();
  const path = join(await mkdtemp(join(tmpdir(), "synapse-checkpoints-")), "synapse.db");
  // The lecture replies pass the per-step check but contain no items.
  const empty = replay(full.replies);
  const emptyLectures: LlmClient = {
    async complete(request) {
      if (request.system !== LECTURE_ITEMS_SYSTEM) return empty.llm.complete(request);
      return {
        text: JSON.stringify({
          sections: [{ title: "All", firstPage: 1, lastPage: 1 }],
          items: [],
        }),
      };
    },
  };
  await expect(run(emptyLectures, full.documents, { checkpoints: reopen(path) })).rejects.toThrow(
    /No lecture items/,
  );

  // The model is healthy on the retry, which must not replay the empty replies.
  const retry = replay(full.replies);
  const resumed = await run(retry.llm, full.documents, { checkpoints: reopen(path) });
  const lectureCalls = full.order.filter((r) => r.includes(JSON.stringify(LECTURE_ITEMS_SYSTEM)));
  expect(lectureCalls.length).toBeGreaterThan(0);
  expect(retry.requests).toEqual(expect.arrayContaining(lectureCalls));
  expect(resumed.saved).toEqual(full.saved);
});

it("recomputes a step when its prompt changes", async () => {
  const full = await baseline();
  const checkpoints = memoryCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints });
  const original = STEP_CONTRACTS.classify;
  STEP_CONTRACTS.classify = { ...original, prompts: [original.prompts[0] + "\nUpdated."] };
  try {
    const seen: string[] = [];
    const llm: LlmClient = {
      async complete(request) {
        seen.push(keyOf(request));
        throw new Error("Unexpected request");
      },
    };
    await expect(run(llm, full.documents, { checkpoints })).rejects.toThrow(/Unexpected request/);
    // Classification is asked for again rather than read from a checkpoint.
    expect(seen.length).toBeGreaterThan(0);
  } finally {
    STEP_CONTRACTS.classify = original;
  }
});
