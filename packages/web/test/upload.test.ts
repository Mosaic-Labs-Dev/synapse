import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import {
  emptyMap,
  extractMap,
  FakeLlm,
  initialCourse,
  JsonFileStore,
  loadTunables,
  memoryCheckpoints,
  type Embedder,
  type LlmClient,
} from "@synapse/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.js";
import { createApp } from "../src/app.js";
import { localUpload } from "../src/upload.js";

// The fixture begins at page text. Replace only PDF decoding at this boundary.
vi.mock("../src/pdf.js", () => ({
  pdfDocument: async (name: string, bytes: Uint8Array) => ({
    name,
    pages: new TextDecoder().decode(bytes).split("\f"),
  }),
}));

const origin = "http://localhost";
async function setup(llm: LlmClient | null, resumable = false, embedder: Embedder | null = null) {
  const dir = await mkdtemp(join(tmpdir(), "synapse-web-upload-"));
  const store = new JsonFileStore(dir);
  const upload = {
    writer: initialCourse(dir, "dev"),
    embedder,
    ...(resumable ? { checkpoints: localUpload(dir).checkpoints! } : {}),
  };
  const app = createApp({ llm, store, tunables: await loadTunables(), upload });
  const submit = (data: FormData, from = origin) =>
    app.request("/api/upload/course", { method: "POST", headers: { Origin: from }, body: data });
  const review = (id: string, answer: unknown) =>
    app.request("/api/upload/review/" + id, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(answer),
    });
  return { dir, app, submit, review };
}

function uploadData() {
  const data = new FormData();
  for (const doc of geometryCourse().documents)
    data.append("files", new Blob([doc.pages.join("\f")]), doc.name);
  return data;
}

it("streams the whole upload and pauses for one confirmation before creating a readable course", async () => {
  const { llm, replyCount } = geometryCourse();
  const { app, submit, review, dir } = await setup(llm);
  const page = await (await app.request("/")).text();
  expect(page).toContain("Sort files");
  expect(page).toMatch(/body\s*\{[^}]*font-family: var\(--font-interface\)/);
  expect(page).toMatch(/input,\s*button,\s*select,\s*textarea\s*\{\s*font: inherit;/);
  expect(page).toMatch(/input::file-selector-button\s*\{\s*font: inherit;/);
  expect(page).toContain("@media (prefers-color-scheme: dark)");
  expect(page).toMatch(/input,\s*select\s*\{[^}]*background: var\(--paper\)/);
  expect(page).toMatch(/input::file-selector-button\s*\{[^}]*background: var\(--ink\)/);
  expect(page).toMatch(/button:disabled,[^}]*background: var\(--ink-muted\)/);
  expect(page).toContain("does not search online for a syllabus");
  expect(page).toContain('role="status"');
  const response = await submit(uploadData());
  expect(response.status).toBe(200);
  const steps: string[] = [];
  const counts: { progress: string; completed: number; total: number }[] = [];
  const previews: string[][] = [];
  let finished = false;
  const stream = response.body!.getReader();
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    const event = JSON.parse(new TextDecoder().decode(value));
    expect(event.error).toBeUndefined();
    if (event.step) steps.push(event.step);
    if (event.progress) counts.push(event);
    if (event.overview) {
      expect(steps.at(-1)).toBe(previews.length ? "items" : "syllabus");
      previews.push(event.overview);
    }
    if (event.review) {
      expect(steps).toEqual(["read", "classify"]);
      expect(llm.requests).toHaveLength(event.choices.length);
      expect(await readdir(dir)).toEqual([]);
      expect(event.gaps).toEqual([]);
      expect((await review("wrong", event.choices)).status).toBe(409);
      event.choices[1].year = 2024;
      expect((await review(event.review, event.choices)).status).toBe(204);
      expect((await review(event.review, event.choices)).status).toBe(409);
    }
    if (event.done) {
      expect(event.warnings).toEqual([]);
      finished = true;
    }
  }
  expect(finished).toBe(true);
  expect(previews).toEqual([
    ["Rectangles", "Cuboids"],
    ["Rectangles", "Area", "Cuboids"],
    ["Rectangles", "Area", "Cuboids", "Base area", "Volume"],
  ]);
  expect(counts).toEqual(
    Object.entries({ read: 4, classify: 4, items: 2 }).flatMap(([progress, total]) =>
      Array.from({ length: total }, (_, i) => ({ progress, completed: i + 1, total })),
    ),
  );
  expect(steps).toEqual([
    "read",
    "classify",
    "syllabus",
    "items",
    "merge",
    "links",
    "validate",
    "papers",
    "save",
  ]);
  expect(await (await app.request("/api/students/dev/status")).json()).toMatchObject({
    items: 2,
    edges: 1,
    queuedQuestions: 0,
  });
  expect(await (await app.request("/")).text()).not.toContain("Sort files");
  const path = join(dir, "dev.json");
  const saved = await readFile(path, "utf8");
  expect(JSON.parse(saved).extraction.papers[0].year).toBe(2024);

  // Reopen the published file without the upload writer or a configured model.
  const reopened = createApp({
    store: new JsonFileStore(dir),
    llm: null,
    tunables: await loadTunables(),
  });
  const post = (route: string, body: unknown) =>
    reopened.request("/api/course/" + route, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const example = (await (await post("example", {})).json()) as { token: string };
  expect(example).toEqual({
    prompt: "What is the area of a rectangle measuring 2 m by 5 m?",
    token: expect.any(String),
  });
  const reference = await post("compare", { token: example.token, answer: "10 m²" });
  expect(await reference.json()).toEqual({
    quote: "The area of a rectangle is its length times its width.",
    fileName: "L1.pdf",
    pages: [2],
  });
  const next = (await (await post("example", { after: example.token })).json()) as {
    token: string;
  };
  expect(next).toEqual({
    prompt: "A cuboid has a base area of 5 cm² and a height of 2 cm. What is its volume?",
    token: expect.any(String),
  });
  expect(next.token).not.toBe(example.token);
  const volume = await post("compare", { token: next.token, answer: "10 cm³" });
  expect(await volume.json()).toEqual({
    quote:
      "To calculate a cuboid's volume, first find the area of its rectangular base. Multiply that area by the height.",
    fileName: "L2.pdf",
    pages: [3],
  });
  expect(await (await post("example", { after: next.token })).json()).toEqual({ done: true });

  expect((await submit(uploadData())).status).toBe(409);
  expect(llm.requests).toHaveLength(replyCount);
  expect(await readFile(path, "utf8")).toBe(saved);
});

it("omits excluded and unsafe headings without interrupting extraction", async () => {
  const { llm, replyCount } = geometryCourse();
  const { submit, review } = await setup({
    async complete(request) {
      const reply = JSON.parse((await llm.complete(request)).text);
      if (reply.kind === "past-paper") {
        reply.kind = "lecture";
        reply.title = "Excluded material";
      } else if (reply.kind === "lecture") {
        reply.title = reply.number === 1 ? "L1.pdf" : "Student: Jane Doe";
        reply.description = "Private description";
      }
      if (reply.topics) reply.topics[0].title = "Email: private@example.org";
      if (reply.items) {
        reply.sections[0].title = "Answer key: B";
        if (reply.sections[1]) reply.sections[1].title = "<b>Volume</b>";
      }
      return { text: JSON.stringify(reply) };
    },
  });
  const data = uploadData();
  data.set("profile", "Private introduction");
  const reader = (await submit(data)).body!.getReader();
  const previews = [];
  let finished = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const event = JSON.parse(new TextDecoder().decode(value));
    expect(event.error).toBeUndefined();
    if (event.review) {
      event.choices[1].kind = "other";
      expect((await review(event.review, event.choices)).status).toBe(204);
    }
    if (event.overview) previews.push(event);
    if (event.done) finished = true;
  }
  expect(previews).toEqual([{ overview: ["Cuboids"] }]);
  expect(finished).toBe(true);
  // The excluded paper's two calls were skipped.
  expect(llm.requests).toHaveLength(replyCount - 2);
});

it.each([true, null, false, "yes"])(
  "the reviewed API requires explicit approval to compare names after a local model failure (reply %j)",
  async (answer) => {
    const { llm, documents, replyCount } = geometryCourse();
    const { submit, review, dir, app } = await setup(llm, false, {
      async embed() {
        throw new Error("Private model failure");
      },
    });
    expect(await (await app.request("/")).text()).not.toMatch(
      /Check how your files|Check the inferred syllabus|id="review"|Charges|extra cost/,
    );
    const reader = (await submit(uploadData())).body!.getReader();
    const events = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = new TextDecoder().decode(value);
      expect(text).not.toContain("Private");
      const event = JSON.parse(text);
      events.push(event);
      if (event.review) {
        if (event.labelMerge) {
          expect(event.gaps[0].message).toContain("may miss repeated ideas");
          expect(llm.requests).toHaveLength(documents.length + 3);
          expect(await readdir(dir)).toEqual([]);
        }
        expect((await review(event.review, event.choices ?? answer)).status).toBe(204);
      }
    }
    expect(events.filter((event) => event.labelMerge)).toHaveLength(1);
    if (answer === true) {
      expect(events.at(-1)).toMatchObject({ done: true });
      expect(llm.requests).toHaveLength(replyCount);
      const { map } = JSON.parse(await readFile(join(dir, "dev.json"), "utf8"));
      expect(map.items).toHaveLength(2);
    } else {
      expect(events.at(-1)).toEqual({ error: "Upload cancelled." });
      expect(llm.requests).toHaveLength(documents.length + 3);
      expect(await readdir(dir)).toEqual([]);
    }
  },
);

it("skips unrelated files and reports saved coverage gaps without exposing passages or IDs", async () => {
  const { llm, documents, replyCount } = geometryCourse();
  const { submit, review, dir } = await setup({
    async complete(request) {
      const reply = JSON.parse((await llm.complete(request)).text);
      if (reply.items?.[0].slug === "area") {
        reply.sections.push({ title: "Private summary", firstPage: 2, lastPage: 2 });
      }
      if (reply.parts) {
        reply.parts[0].primary = [];
        reply.parts[1].secondary.push("private-id");
      }
      return { text: JSON.stringify(reply) };
    },
  });
  const data = uploadData();
  const extras = [".DS_Store", "notes.png"];
  for (const name of extras) data.append("files", new Blob(["private unrelated file"]), name);
  const response = await submit(data);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const stream = response.body!.getReader();
  const notices = [];
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    const text = new TextDecoder().decode(value);
    expect(text).not.toMatch(/private|Calculate its volume/i);
    const event = JSON.parse(text);
    expect(event.error).toBeUndefined();
    if (event.skipped) notices.push(...event.skipped);
    if (event.review) {
      expect(event.choices.map((file: { fileName: string }) => file.fileName)).toEqual(
        documents.map((d) => d.name),
      );
      expect((await review(event.review, event.choices)).status).toBe(204);
    }
    if (event.done) notices.push(...event.warnings);
  }
  expect(notices).toEqual([
    ...extras,
    "Sections without items in L1.pdf (1)",
    "Unmapped parts in Exam.pdf (1)",
    "Rejected tags in Exam.pdf (1)",
  ]);
  expect(llm.requests).toHaveLength(replyCount);
  expect(JSON.stringify(llm.requests)).not.toMatch(/DS_Store|notes.png|private unrelated file/);
  const { extraction, map } = JSON.parse(await readFile(join(dir, "dev.json"), "utf8"));
  expect(map.items).toHaveLength(2);
  expect(extraction.uncoveredSections).toEqual([
    { fileName: "L1.pdf", title: "Private summary", firstPage: 2, lastPage: 2 },
  ]);
  const paper = extraction.papers[0];
  expect(paper.unmapped).toEqual(["Q1(a)"]);
  expect(paper.rejectedTags).toEqual([{ partId: "Q1(b)", itemId: "private-id" }]);
  expect(paper.tags[1].secondary).toEqual(["l1-area"]);
  expect(paper.itemShares).toEqual({ "l2-volume": 2 / 3 });
});

it("names skipped files even when no readable format was selected", async () => {
  const llm = new FakeLlm();
  const { submit, dir } = await setup(llm);
  const data = new FormData();
  data.append("files", new Blob(["private bytes"]), ".DS_Store");
  const text = await (await submit(data)).text();
  expect(text).toContain(".DS_Store");
  expect(text).toContain("Choose text-based PDFs");
  expect(text).not.toContain("private bytes");
  expect(llm.requests).toEqual([]);
  expect(await readdir(dir)).toEqual([]);
});

it("keeps crossed origins and unconfigured uploads away from the model", async () => {
  const offline = await setup(null);
  expect((await offline.submit(uploadData())).status).toBe(503);
  expect(await (await offline.app.request("/")).text()).not.toContain("Sort files");
  const llm = new FakeLlm();
  const { submit, app } = await setup(llm);
  expect((await submit(uploadData(), "https://other.invalid")).status).toBe(403);
  // Even a matching Origin is insufficient when the host isn't loopback.
  const remote = "http://other.invalid";
  for (const path of ["/api/upload/course", "/api/upload/review/test"]) {
    const response = await app.request(remote + path, {
      method: "POST",
      headers: { Origin: remote, Host: "other.invalid" },
    });
    expect(response.status).toBe(403);
    expect((await app.request(path, { method: "POST" })).status).toBe(403);
  }
  expect(llm.requests).toEqual([]);
});

it("keeps provider failure details out of the response and does not save a partial course", async () => {
  const { dir, submit } = await setup({
    async complete() {
      throw new Error("Private provider details");
    },
  });
  const data = new FormData();
  data.append("files", new Blob(["Private text"]), "lecture.txt");
  const reply = await (await submit(data)).text();
  expect(reply).toContain("Could not finish");
  expect(reply).not.toContain("Private");
  expect(await readdir(dir)).toEqual([]);
});

it("cancels an upload at file review without further model calls", async () => {
  const { llm, documents } = geometryCourse();
  const { dir, submit, review } = await setup(llm);
  const stream = (await submit(uploadData())).body!.getReader();
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    const event = JSON.parse(new TextDecoder().decode(value));
    if (event.review) expect((await review(event.review, null)).status).toBe(204);
    if (event.error) expect(event.error).toContain("cancelled");
  }
  expect(llm.requests).toHaveLength(documents.length);
  expect(await readdir(dir)).toEqual([]);
});

it("resumes a failed upload from its finished steps", async () => {
  // Record the fixture's reply to each request, so replies can come in any order.
  const fixture = geometryCourse();
  const replies = new Map<string, string>();
  await extractMap(
    {
      async complete(request) {
        const reply = await fixture.llm.complete(request);
        replies.set(JSON.stringify(request), reply.text);
        return reply;
      },
    },
    fixture.documents,
    emptyMap(),
  );
  const requests: string[] = [];
  let failAfter = Infinity;
  const llm: LlmClient = {
    async complete(request) {
      if (requests.length >= failAfter) throw new Error("Network down");
      requests.push(JSON.stringify(request));
      return { text: replies.get(JSON.stringify(request))! };
    },
  };
  const { submit, review, dir } = await setup(llm, true);
  async function upload() {
    const stream = (await submit(uploadData())).body!.getReader();
    const events = [];
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      const event = JSON.parse(new TextDecoder().decode(value));
      if (event.review) await review(event.review, event.choices);
      events.push(event);
    }
    return events;
  }
  // Fail after the classifications, the syllabus and both lectures.
  failAfter = fixture.documents.length + 3;
  expect((await upload()).at(-1).error).toMatch(/Could not finish/);
  // Finished steps are in the store; no course was published.
  expect(await readdir(dir)).toContain("synapse.db");
  expect(await readdir(dir)).not.toContain("dev.json");
  failAfter = Infinity;
  expect((await upload()).at(-1).done).toBe(true);
  // Every model call happened exactly once across both attempts.
  expect(requests).toHaveLength(replies.size);
  expect(new Set(requests).size).toBe(replies.size);
  expect(await readdir(dir)).toContain("dev.json");
});

it("runs without checkpoints when the database can't be used, and tries again next time", async () => {
  const dir = await mkdtemp(join(tmpdir(), "synapse-web-upload-"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    // A path in a missing folder can't be opened.
    vi.stubEnv("SYNAPSE_DB_PATH", join(dir, "missing", "synapse.db"));
    const checkpoints = localUpload(dir).checkpoints!;
    await expect(checkpoints.put("k", { done: true })).resolves.toBeUndefined();
    await expect(checkpoints.get("k")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    // A failed delete would leave a rejected reply to replay, so it is not hidden.
    await expect(checkpoints.delete("k")).rejects.toThrow();

    // The failed open is not kept, so the next use opens the store.
    vi.stubEnv("SYNAPSE_DB_PATH", join(dir, "synapse.db"));
    await checkpoints.put("k", { done: true });
    expect(await checkpoints.get("k")).toEqual({ done: true });
  } finally {
    vi.unstubAllEnvs();
    warn.mockRestore();
  }
});

it("can recover from a rejected classification and report gaps with no review screen", async () => {
  const { llm, documents, replyCount } = geometryCourse();
  const rejected = new FakeLlm(
    documents.map(() =>
      JSON.stringify({
        kind: "other",
        title: "",
        description: "",
        year: null,
        number: null,
        numberEnd: null,
        confidence: 0,
        reason: "Unclear",
      }),
    ),
  );
  const { submit, dir } = await setup(
    {
      async complete(request) {
        if (rejected.requests.length < documents.length) return rejected.complete(request);
        const data = JSON.parse((await llm.complete(request)).text);
        if (data.kind === "lecture" && data.number === 2) data.number = 3;
        return { text: JSON.stringify(data) };
      },
    },
    true,
  );
  async function attempt() {
    const form = new FormData();
    form.set("automatic", "yes");
    for (const doc of documents)
      form.append("files", new Blob([doc.pages.join("\f") + "\f"]), doc.name);
    const text = await (await submit(form)).text();
    expect(text).not.toContain('"review":');
    return JSON.parse(text.trim().split("\n").at(-1)!);
  }
  expect((await attempt()).error).toMatch(/Include lecture/);
  expect(await readdir(dir)).not.toContain("dev.json");
  const final = await attempt();
  expect(final.done).toBe(true);
  expect(final.warnings).toContain("Lecture 2 is missing.");
  expect(final.warnings).toContain("Pages without readable text in L1.pdf (1)");
  expect(llm.requests).toHaveLength(replyCount);
});

it("identifies a textless PDF inside a mixed selection without publishing a partial course", async () => {
  const { llm } = geometryCourse();
  const { dir, submit } = await setup(llm);
  const data = uploadData();
  data.set("automatic", "yes");
  data.append("files", new Blob(["\f"]), "scan.pdf");
  const events = (await (await submit(data)).text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(events.slice(-2)).toEqual([
    { unreadable: "scan.pdf" },
    { error: expect.stringMatching(/enable scans/) },
  ]);
  expect(llm.requests).toHaveLength(0);
  expect(await readdir(dir)).toEqual([]);
});

it.each(["lecture", "supervision", "mark-scheme"])(
  "catches an unnamed page in a %s even with inflated citations and section ranges",
  async (kind) => {
    const pages = [
      "A metre is a unit of length.",
      "A second is a unit of time.",
      "Private material",
      "",
      "Reading list",
    ];
    const replies = [
      {
        kind,
        title: "Measurement",
        description: "Quantities",
        number: null,
        numberEnd: null,
        year: null,
        confidence: 1,
        reason: "Title",
      },
      {
        sections: [{ title: "Units", firstPage: 1, lastPage: 5 }],
        items: [
          {
            section: 0,
            slug: "length",
            label: "Recognise lengths",
            subtopic: "Units",
            pages: [1, 2, 3],
            sourceQuote: pages[0],
            exampleQuestion: "What quantity can be expressed in metres?",
            topicId: null,
          },
        ],
      },
      { links: [] },
      {
        courseTitle: "Measurement",
        topics: [{ index: 0, title: "Lengths", summary: "Metric units" }],
      },
    ];
    const llm = new FakeLlm(replies.map((r) => JSON.stringify(r)));
    const { submit, dir } = await setup(llm);
    const data = new FormData();
    data.set("automatic", "yes");
    data.append("files", new Blob([pages.join("\f")]), "units.txt");
    const text = await (await submit(data)).text();
    expect(text).not.toContain("Private material");
    expect(JSON.parse(text.trim().split("\n").at(-1)!)).toEqual({
      done: true,
      unchecked: 3,
      warnings: ["No matching passage on pages 2–3, 5 of units.txt"],
    });
    const saved = JSON.parse(await readFile(join(dir, "dev.json"), "utf8"));
    expect(saved.extraction.unverifiedPages).toEqual([{ fileName: "units.txt", pages: [2, 3, 5] }]);
    expect(saved.map.items).toHaveLength(1);
    expect(llm.requests).toHaveLength(replies.length);
  },
);

it("checks actual evidence after checkpoint replay and keeps verified diagram and duplicate pages", async () => {
  const { documents, llm, replyCount } = geometryCourse();
  const checkpoints = memoryCheckpoints();
  const recorded: unknown[] = [];
  const client: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      const data = JSON.parse(reply.text);
      if (data.items?.[0]?.slug === "area" && data.items.length === 1) {
        data.items[0].visualQuote = "Rectangles";
        data.items[0].pages = [1, 2];
      }
      return { text: JSON.stringify(data) };
    },
  };
  for (let i = 0; i < 2; i++)
    await extractMap(client, documents, emptyMap(), {
      automatic: true,
      checkpoints,
      async save(course) {
        recorded.push(course.unverifiedPages);
      },
    });
  // L2 page 2 is a duplicate from another document. Only the title on page 1 lacks evidence.
  expect(recorded).toEqual([
    [{ fileName: "L2.pdf", pages: [1] }],
    [{ fileName: "L2.pdf", pages: [1] }],
  ]);
  expect(llm.requests).toHaveLength(replyCount);
});
