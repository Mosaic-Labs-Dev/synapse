import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { FakeLlm, initialCourse, JsonFileStore, loadTunables, type LlmClient } from "@synapse/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.js";
import { createApp } from "../src/app.js";

// The fixture begins at page text. Replace only PDF decoding at this boundary.
vi.mock("../src/pdf.js", () => ({
  pdfDocument: async (name: string, bytes: Uint8Array) => ({
    name,
    pages: new TextDecoder().decode(bytes).split("\f"),
  }),
}));

const origin = "http://localhost";
async function setup(llm: LlmClient | null) {
  const dir = await mkdtemp(join(tmpdir(), "synapse-web-upload-"));
  const store = new JsonFileStore(dir);
  const upload = { writer: initialCourse(dir, "dev"), embedder: null };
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
  expect(page).toContain('role="status"');
  const response = await submit(uploadData());
  expect(response.status).toBe(200);
  const steps: string[] = [];
  let finished = false;
  const stream = response.body!.getReader();
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    const event = JSON.parse(new TextDecoder().decode(value));
    expect(event.error).toBeUndefined();
    if (event.step) steps.push(event.step);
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
    if (event.done) finished = true;
  }
  expect(finished).toBe(true);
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
  expect((await submit(uploadData())).status).toBe(409);
  expect(llm.requests).toHaveLength(replyCount);
  expect(await readFile(path, "utf8")).toBe(saved);
});

it("keeps crossed origins and unconfigured uploads away from the model", async () => {
  const offline = await setup(null);
  expect((await offline.submit(uploadData())).status).toBe(503);
  expect(await (await offline.app.request("/")).text()).not.toContain("Sort files");
  const llm = new FakeLlm();
  const { submit } = await setup(llm);
  expect((await submit(uploadData(), "https://other.invalid")).status).toBe(403);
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
