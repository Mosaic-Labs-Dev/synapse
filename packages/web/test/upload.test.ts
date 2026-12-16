import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { FakeLlm, JsonFileStore, loadTunables, type LlmClient } from "@synapse/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.js";
import { createApp } from "../src/app.js";
import { localUpload } from "../src/upload.js";

vi.mock("node:crypto", async (original) => {
  const crypto = await original<typeof import("node:crypto")>();
  return { ...crypto, randomUUID: vi.fn(crypto.randomUUID) };
});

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
  const upload = { ...localUpload(dir), embedder: null };
  const app = createApp({ llm, store, tunables: await loadTunables(), upload });
  const submit = (data: FormData, from = origin) =>
    app.request("/api/upload/course", { method: "POST", headers: { Origin: from }, body: data });
  const review = (id: string, answer: unknown) =>
    app.request("/api/upload/review/" + id, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(answer),
    });
  return { dir, app, submit, review, writer: upload.writer };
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
  expect(page).toContain("does not search online for a syllabus");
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
    if (event.done) {
      expect(event.warnings).toEqual([]);
      finished = true;
    }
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

it("skips unrelated files and reports uncovered sections without exposing passages or IDs", async () => {
  const { llm, documents, replyCount } = geometryCourse();
  const { submit, review, dir } = await setup({
    async complete(request) {
      const reply = JSON.parse((await llm.complete(request)).text);
      if (reply.items?.[0].slug === "area") {
        reply.sections.push({ title: "Private summary", firstPage: 2, lastPage: 2 });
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
    expect(text).not.toMatch(/private|Calculate its volume|l1-area|l2-volume|Q1\(/i);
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
  expect(notices).toEqual([...extras, "Sections without items in L1.pdf (1)"]);
  expect(await readdir(dir)).toEqual(["dev.json"]);
  expect(llm.requests).toHaveLength(replyCount);
  expect(JSON.stringify(llm.requests)).not.toMatch(/DS_Store|notes.png|private unrelated file/);
  const { extraction, map } = JSON.parse(await readFile(join(dir, "dev.json"), "utf8"));
  expect(map.items).toHaveLength(2);
  expect(extraction.uncoveredSections).toEqual([
    { fileName: "L1.pdf", title: "Private summary", firstPage: 2, lastPage: 2 },
  ]);
  const paper = extraction.papers[0];
  expect(paper.unmapped).toEqual([]);
  expect(paper.rejectedTags).toEqual([]);
  expect(paper.tags[1].secondary).toEqual(["l1-area"]);
  expect(paper.itemShares).toEqual({ "l1-area": 1 / 3, "l2-volume": 2 / 3 });
});

const paperFailures = [
  "untagged part",
  "secondary only",
  "unknown secondary",
  "course text in identifiers",
  "conflicting tags",
  "report collision",
];
it.each(paperFailures)(
  "blocks publication and keeps paper diagnostics local (%s)",
  async (problem) => {
    const { llm, replyCount } = geometryCourse();
    const existingId = randomUUID();
    const textInIds = problem === "course text in identifiers";
    const rejectedId = textInIds ? "Calculate its volume." : "private-id";
    const badSecondary = problem === "unknown secondary" || textInIds;
    const { submit, review, dir, writer } = await setup({
      async complete(request) {
        const reply = JSON.parse((await llm.complete(request)).text);
        if (textInIds && reply.questions) reply.questions[0].parts[1].label = "private label";
        if (reply.parts) {
          const [area, volume] = reply.parts;
          if (problem === "untagged part" || problem === "report collision") area.primary = [];
          if (problem === "secondary only") volume.primary = [];
          if (textInIds) volume.partId = "Q1(private label)";
          if (badSecondary) volume.secondary.push(rejectedId);
          if (problem === "conflicting tags") reply.parts.push({ ...volume, primary: ["l1-area"] });
          if (problem === "report collision") vi.mocked(randomUUID).mockReturnValueOnce(existingId);
        }
        return { text: JSON.stringify(reply) };
      },
    });
    const existing = `paper-review.${existingId}.json`;
    if (problem === "report collision")
      await writeFile(join(dir, existing), "private earlier report");
    const save = vi.spyOn(writer, "save");
    const response = await submit(uploadData());
    expect(response.headers.get("cache-control")).toBe("no-store");
    const stream = response.body!.getReader();
    const results = [];
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      const text = new TextDecoder().decode(value);
      expect(text).not.toMatch(/private|Calculate its volume|l1-area|l2-volume|Q1\(/i);
      expect(text).not.toContain(dir);
      const event = JSON.parse(text);
      if (event.review) expect((await review(event.review, event.choices)).status).toBe(204);
      expect(event.step).not.toBe("save");
      expect(event.warnings).toBeUndefined();
      if (event.error || event.done) results.push(event);
    }
    expect(llm.requests).toHaveLength(replyCount);
    expect(save).not.toHaveBeenCalled();
    const message = "Some past-paper tags could not be verified. Check the papers and retry.";
    const names = await readdir(dir);
    expect(names).toHaveLength(1);
    const name = names[0]!;
    expect(name).toMatch(/^paper-review\.[a-f0-9-]+\.json$/);
    const path = join(dir, name);
    const contents = await readFile(path, "utf8");
    if (problem === "report collision") {
      expect(name).toBe(existing);
      expect(contents).toBe("private earlier report");
      expect(results).toEqual([{ error: `${message} Could not save the local review report.` }]);
      return;
    }
    expect(results).toEqual([{ error: `${message} See ${name} in the local data directory.` }]);
    if (process.platform !== "win32") expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(JSON.parse(contents)).toEqual([
      badSecondary
        ? {
            fileName: "Exam.pdf",
            partId: textInIds ? "Q1(private label)" : "Q1(b)",
            problem: "Rejected item ID",
            itemId: rejectedId,
          }
        : {
            fileName: "Exam.pdf",
            partId: problem === "untagged part" ? "Q1(a)" : "Q1(b)",
            problem: "Missing primary or conflicting tags",
          },
    ]);
  },
);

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
