// A resumed run can receive identical documents and different settings,
// embedding availability or confirmed exam years. Vary one input at a time.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  checkpointKey,
  CLASSIFY_SYSTEM,
  CourseInputError,
  FakeLlm,
  INFER_SYLLABUS_SYSTEM,
  LINKS_SYSTEM,
  MERGE_SYSTEM,
  PAPER_STRUCTURE_SYSTEM,
  PAPER_TAG_SYSTEM,
  SYLLABUS_SYSTEM,
  emptyMap,
  ExtractionCheckpoints,
  extractMap,
  LECTURE_ITEMS_SYSTEM,
  loadTunables,
  memoryCheckpoints,
  openDatabase,
  STEP_CONTRACTS,
  TutorLog,
  type CheckpointStore,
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

const STEP_OF = new Map([
  [CLASSIFY_SYSTEM, "classify"],
  [SYLLABUS_SYSTEM, "syllabus"],
  [LECTURE_ITEMS_SYSTEM, "items"],
  [MERGE_SYSTEM, "merge"],
  [LINKS_SYSTEM, "links"],
  [INFER_SYLLABUS_SYSTEM, "inferred-syllabus"],
  [PAPER_STRUCTURE_SYSTEM, "paper"],
  [PAPER_TAG_SYSTEM, "paper"],
]);
const stepsAsked = (requests: (string | LlmRequest)[]) =>
  new Set(
    requests.map((r) => {
      const { system } = typeof r === "string" ? (JSON.parse(r) as LlmRequest) : r;
      return STEP_OF.get(system ?? "") ?? "other";
    }),
  );

/** Checkpoints whose stored outputs a test can edit, as if a step had answered differently. */
function editableCheckpoints() {
  const values = new Map<string, string>();
  const store: CheckpointStore = {
    async get(key) {
      const text = values.get(key);
      return text === undefined ? undefined : JSON.parse(text);
    },
    async put(key, value) {
      values.set(key, JSON.stringify(value));
    },
    async delete(key) {
      values.delete(key);
    },
  };
  /** Replace text in the first step output that contains it, leaving later steps as stored. */
  function edit(from: string, to: string) {
    const key = [...values].find(([, text]) => text.includes(from))![0];
    values.set(key, values.get(key)!.replaceAll(from, to));
  }
  return { store, edit };
}

/** Replays the baseline, mapping edited text in a request back to the original. */
function replayEdited(replies: Map<string, string>, edited: string, original: string) {
  const requests: string[] = [];
  const llm: LlmClient = {
    async complete(request) {
      requests.push(keyOf(request));
      const text = replies.get(keyOf(request).replaceAll(edited, original));
      if (text === undefined) throw new Error("Unexpected request");
      return { text };
    },
  };
  return { llm, requests };
}

it("recomputes classification and merging when only a tunable changes", async () => {
  const full = await baseline();
  const checkpoints = memoryCheckpoints();
  const tunables = await loadTunables();
  await run(replay(full.replies).llm, full.documents, { checkpoints, tunables });

  // The files already fit within C46. Increasing it leaves every model reply unchanged.
  const overrides = tunables.withOverride({}, "C46", "manual", tunables.number("C46") + 1);
  const again = replay(full.replies);
  const result = await run(again.llm, full.documents, {
    checkpoints,
    tunables: tunables.forStudent(overrides),
  });
  expect(stepsAsked(again.requests)).toEqual(new Set(["classify", "merge"]));
  expect(result.saved).toEqual(full.saved);
});

it("keeps a consented label merge separate from a merge with embeddings", async () => {
  const { llm, documents, replyCount } = geometryCourse();
  const checkpoints = memoryCheckpoints();
  const error = new Error("Missing local model");
  const embedder = { embed: async () => Promise.reject(error) };
  const confirmLabelMerge = vi.fn(async () => true);
  const options = { checkpoints, embedder, confirmLabelMerge };
  // Without a review callback, callers still get the original failure.
  await expect(run(llm, documents, { checkpoints, embedder })).rejects.toBe(error);
  const first = await run(llm, documents, options);
  expect(llm.requests).toHaveLength(replyCount);
  // The label-only checkpoint still requires consent on a fresh upload
  // with an embedder. It cannot count as a successful embedded merge.
  expect((await run(llm, documents, options)).saved).toEqual(first.saved);
  expect(confirmLabelMerge).toHaveBeenCalledTimes(2);
  expect((await run(llm, documents, { checkpoints })).saved).toEqual(first.saved);
  expect(llm.requests).toHaveLength(replyCount);
});

it.each(["judge", "checkpoint"])(
  "does not offer label comparison for a %s failure",
  async (failure) => {
    const { llm, documents } = geometryCourse();
    const checkpoints = memoryCheckpoints();
    const error = new Error("Unavailable");
    const confirmLabelMerge = vi.fn(async () => true);
    await expect(
      run(llm, documents, {
        checkpoints,
        embedder: { embed: async (texts) => texts.map(() => [1]) },
        confirmLabelMerge,
        progress(step) {
          if (step !== "merge") return;
          if (failure === "judge") vi.spyOn(llm, "complete").mockRejectedValueOnce(error);
          else vi.spyOn(checkpoints, "put").mockRejectedValueOnce(error);
        },
      }),
    ).rejects.toBe(error);
    expect(confirmLabelMerge).not.toHaveBeenCalled();
  },
);

it("recomputes only merging when an embedder becomes available", async () => {
  const full = await baseline();
  const checkpoints = memoryCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints, embedder: null });

  // Embeddings can expand the shortlist. Replay the same judgement on the new candidates.
  const again = new FakeLlm(
    full.order
      .filter((r) => r.includes(JSON.stringify(MERGE_SYSTEM)))
      .map((r) => full.replies.get(r)!),
  );
  const result = await run(again, full.documents, {
    checkpoints,
    embedder: { embed: async (texts) => texts.map(() => [1]) },
  });
  expect(stepsAsked(again.requests)).toEqual(new Set(["merge"]));
  expect(result.saved).toEqual(full.saved);
});

it("recomputes only the paper when the confirmed exam year changes", async () => {
  const full = await baseline();
  const checkpoints = memoryCheckpoints();
  let year = 2025;
  const options: ExtractionOptions = {
    checkpoints,
    confirmFiles: async (choices) =>
      choices.map((file) => (file.kind === "past-paper" ? { ...file, year } : file)),
  };
  const first = await run(replay(full.replies).llm, full.documents, options);
  expect(first.saved.papers[0]!.year).toBe(year);

  year = 2024;
  const again = replay(full.replies);
  const result = await run(again.llm, full.documents, options);
  expect(stepsAsked(again.requests)).toEqual(new Set(["paper"]));
  expect(result.saved.papers[0]!.year).toBe(year);
});

it("recomputes classify and items when a lecture's text changes, and nothing after them", async () => {
  const full = await baseline();
  const { store } = editableCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints: store });
  const changed = full.documents.map((doc) =>
    doc.name === "L1.pdf" ? { ...doc, pages: [doc.pages[0]!, doc.pages[1] + "\nRevised."] } : doc,
  );
  const again = replayEdited(full.replies, "\\nRevised.", "");
  const result = await run(again.llm, changed, { checkpoints: store });
  // Both lecture replies are unchanged, so merge, links and the paper are reused.
  expect(stepsAsked(again.requests)).toEqual(new Set(["classify", "items"]));
  expect(again.requests.some((r) => r.includes("Revised."))).toBe(true);
  expect(result.saved).toEqual(full.saved);
});

it("recomputes the syllabus and paper steps when their files' text changes", async () => {
  const full = await baseline();
  const { store } = editableCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints: store });
  const changed = full.documents.map((doc) =>
    ["Outline.pdf", "Exam.pdf"].includes(doc.name)
      ? { ...doc, pages: [doc.pages[0] + "\nRevised."] }
      : doc,
  );
  const again = replayEdited(full.replies, "\\nRevised.", "");
  const result = await run(again.llm, changed, { checkpoints: store });
  // The syllabus reply is unchanged, so the lecture steps are reused.
  expect(stepsAsked(again.requests)).toEqual(new Set(["classify", "syllabus", "paper"]));
  expect(result.saved).toEqual(full.saved);
});

it("recomputes the lecture items when the syllabus they read changes", async () => {
  const full = await baseline();
  const { store, edit } = editableCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints: store });
  // As if the syllabus step had answered differently.
  edit("calculate area from side lengths", "find area from side lengths");
  const again = replayEdited(
    full.replies,
    "find area from side lengths",
    "calculate area from side lengths",
  );
  await run(again.llm, full.documents, { checkpoints: store });
  expect(stepsAsked(again.requests)).toEqual(new Set(["items"]));
  expect(again.requests).toHaveLength(2);
});

it("recomputes merge, links and the paper when a lecture's items change", async () => {
  const full = await baseline();
  const { store, edit } = editableCheckpoints();
  await run(replay(full.replies).llm, full.documents, { checkpoints: store });
  // As if lecture 1's items step had answered differently.
  edit("2 m by 5 m", "3 m by 5 m");
  const again = replayEdited(full.replies, "3 m by 5 m", "2 m by 5 m");
  const result = await run(again.llm, full.documents, { checkpoints: store });
  expect(stepsAsked(again.requests)).toEqual(new Set(["merge", "links", "paper"]));
  expect(result.saved.map.items.some((i) => i.exampleQuestion?.includes("3 m by 5 m"))).toBe(true);
});

describe("an inferred syllabus", () => {
  const lecture = { name: "Areas.pdf", pages: ["The area is length times width."] };
  const replies = {
    classify: {
      kind: "lecture",
      title: "Areas",
      description: "A lesson",
      year: null,
      number: 1,
      numberEnd: null,
      confidence: 1,
      reason: "Lecture heading",
    },
    items: {
      sections: [{ title: "Area", firstPage: 1, lastPage: 1 }],
      items: [
        {
          slug: "area",
          label: "Area",
          section: 0,
          subtopic: "Area",
          pages: [1],
          sourceQuote: lecture.pages[0],
          exampleQuestion: "How do you find the area of a rectangle?",
          topicId: null,
        },
      ],
    },
    links: { links: [] },
    inferred: { courseTitle: "Geometry", topics: [{ index: 0, title: "Areas", summary: "Area" }] },
  };
  const fake = (...names: (keyof typeof replies)[]) =>
    new FakeLlm(names.map((name) => JSON.stringify(replies[name])));

  it("is inferred again when only a tunable changes", async () => {
    const checkpoints = memoryCheckpoints();
    const tunables = await loadTunables();
    const confirmInferred = async () => true;
    const first = await run(fake("classify", "items", "links", "inferred"), [lecture], {
      checkpoints,
      tunables,
      confirmInferred,
    });

    const overrides = tunables.withOverride({}, "C67", "manual", tunables.number("C67") + 1);
    const again = fake("classify", "inferred");
    const result = await run(again, [lecture], {
      checkpoints,
      tunables: tunables.forStudent(overrides),
      confirmInferred,
    });
    expect(stepsAsked(again.requests)).toEqual(new Set(["classify", "inferred-syllabus"]));
    expect(result.saved).toEqual(first.saved);
  });

  it.each([
    ["declined", async () => false],
    ["cancelled", async () => Promise.reject(new CourseInputError("Upload cancelled."))],
  ])("is inferred again on retry once %s", async (_, decline) => {
    const checkpoints = memoryCheckpoints();
    await expect(
      run(fake("classify", "items", "links", "inferred"), [lecture], {
        checkpoints,
        confirmInferred: decline,
      }),
    ).rejects.toThrow(/cancelled|Confirm the inferred/);

    // Only the inferred syllabus is asked for again; the lecture steps are reused.
    const retry = fake("inferred");
    const { map } = await run(retry, [lecture], {
      checkpoints,
      confirmInferred: async () => true,
    });
    expect(stepsAsked(retry.requests)).toEqual(new Set(["inferred-syllabus"]));
    expect(map.items[0]!.topicId).toBe("areas");

    // Once accepted, it is reused like any other step.
    const third = fake();
    await run(third, [lecture], { checkpoints, confirmInferred: async () => true });
    expect(third.requests).toEqual([]);
  });

  it("keeps the cancel reason when forgetting the inferred syllabus also fails", async () => {
    const checkpoints = {
      ...memoryCheckpoints(),
      delete: async () => Promise.reject(new Error("database is locked")),
    };
    await expect(
      run(fake("classify", "items", "links", "inferred"), [lecture], {
        checkpoints,
        confirmInferred: async () => Promise.reject(new CourseInputError("Upload cancelled.")),
      }),
    ).rejects.toThrow(/Upload cancelled/);
  });

  it("is inferred again when the lecture items it read change", async () => {
    const { store, edit } = editableCheckpoints();
    const confirmInferred = async () => true;
    await run(fake("classify", "items", "links", "inferred"), [lecture], {
      checkpoints: store,
      confirmInferred,
    });
    edit("How do you find the area", "How do you work out the area");
    const again = fake("links", "inferred");
    await run(again, [lecture], { checkpoints: store, confirmInferred });
    expect(stepsAsked(again.requests)).toEqual(new Set(["links", "inferred-syllabus"]));
  });
});

it("infers the syllabus again when only the checked links it read change", async () => {
  const lecture = {
    name: "Areas.pdf",
    pages: ["Length is measured in metres. The area is length times width."],
  };
  const item = (slug: string, sourceQuote: string) => ({
    slug,
    label: slug,
    section: 0,
    subtopic: "Area",
    pages: [1],
    sourceQuote,
    exampleQuestion: `What is ${slug}?`,
    topicId: null,
  });
  const fake = (links: unknown[]) =>
    new FakeLlm(
      [
        {
          kind: "lecture",
          title: "Areas",
          description: "A lesson",
          year: null,
          number: 1,
          numberEnd: null,
          confidence: 1,
          reason: "Lecture heading",
        },
        {
          sections: [{ title: "Area", firstPage: 1, lastPage: 1 }],
          items: [
            item("length", "Length is measured in metres."),
            item("area", "The area is length times width."),
          ],
        },
        { links },
        { courseTitle: "Geometry", topics: [{ index: 0, title: "Areas", summary: "Area" }] },
      ].map((reply) => JSON.stringify(reply)),
    );
  const { store, edit } = editableCheckpoints();
  const confirmInferred = async () => true;
  const link = {
    from: "areas-length",
    to: "areas-area",
    confidence: 0.95,
    source: "stated",
    evidence: "The area is length times width.",
    ambiguous: false,
    reason: "Area uses length.",
  };
  const first = await run(fake([link]), [lecture], { checkpoints: store, confirmInferred });
  expect(first.map.edges).toHaveLength(1);
  // As if the links step had proposed the reverse link, which the check rejects.
  // The lectures are unchanged, so only the edges in the inferred step's key differ.
  edit('"from":"areas-length","to":"areas-area"', '"from":"areas-area","to":"areas-length"');
  const again = new FakeLlm([]);
  await run(again, [lecture], { checkpoints: store, confirmInferred }).catch(() => {});
  expect(stepsAsked(again.requests)).toEqual(new Set(["inferred-syllabus"]));
});
