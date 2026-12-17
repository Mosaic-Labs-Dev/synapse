import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { JsonFileStore, loadTunables, openDatabase, TutorLog } from "@vanilla/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.js";
import { createServer } from "../src/server.js";

// The fixture begins at page text. Replace only PDF decoding.
vi.mock("unpdf", () => ({
  getDocumentProxy: async (bytes: Uint8Array) => bytes,
  extractText: async (bytes: Uint8Array) => ({
    text: new TextDecoder().decode(bytes).split("\f"),
  }),
}));

// Keep the fixture's file order, which its scripted replies follow.
const order = geometryCourse().documents.map((d) => d.name);
vi.mock("node:fs/promises", async (original) => {
  const fs = await original<typeof import("node:fs/promises")>();
  return {
    ...fs,
    readdir: async (path: string) =>
      (await fs.readdir(path)).sort((a, b) => order.indexOf(a) - order.indexOf(b)),
  };
});

async function call(handler: ReturnType<typeof createMcpHandler>, name: string, args: object) {
  const response = await handler.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    }),
  );
  const text = await response.text();
  const json = text.startsWith("{")
    ? text
    : text
        .split("\n")
        .find((l) => l.startsWith("data:"))!
        .slice(5);
  return JSON.parse(json).result;
}

it("builds a course from a folder in chat, then studies it", async () => {
  const fixture = geometryCourse();
  const folder = mkdtempSync(join(tmpdir(), "vanilla-course-"));
  for (const doc of fixture.documents) writeFileSync(join(folder, doc.name), doc.pages.join("\f"));
  const dataDir = mkdtempSync(join(tmpdir(), "vanilla-data-"));
  const db = openDatabase(":memory:");
  const deps = {
    store: new JsonFileStore(dataDir),
    tunables: await loadTunables(),
    tutorLog: new TutorLog(db),
    db,
    dataDir,
  };
  const handler = createMcpHandler(() => createServer(deps));

  let replies: { id: string; text: string }[] = [];
  let result;
  for (let round = 0; round < 100; round++) {
    result = await call(handler, "build_course", { folder, replies });
    if (!result.structuredContent) break;
    replies = [];
    for (const { id, request } of result.structuredContent.pending)
      replies.push({ id, text: (await fixture.llm.complete(request)).text });
  }
  expect(result.content[0].text).toContain("is built");
  const brief = await call(handler, "study_next", {});
  expect(brief.structuredContent).toMatchObject({ done: false });
  const again = await call(handler, "build_course", { folder });
  expect(again.content[0].text).toContain("already saved");

  // A second course under its own name. The same files make the same
  // requests, so the stored replies build it in one pass.
  const second = await call(handler, "build_course", { course: "paper-2", folder });
  expect(second.content[0].text).toContain("The course paper-2 is built");
  expect((await call(handler, "list_courses", {})).structuredContent).toEqual({
    courses: ["dev", "paper-2"],
  });
  const unnamed = await call(handler, "study_next", {});
  expect(unnamed.isError).toBe(true);
  expect(unnamed.content[0].text).toContain("dev, paper-2");
  expect(await call(handler, "study_next", { course: "paper-2" })).toMatchObject({
    structuredContent: { done: false },
  });
  await call(handler, "set_exam_date", { course: "paper-2", date: "2027-06-01" });
  const progress = async (course: string) =>
    (await call(handler, "study_progress", { course })).structuredContent;
  expect(await progress("paper-2")).toMatchObject({ examDate: "2027-06-01", answered: 0 });
  expect(await progress("dev")).toMatchObject({ examDate: null, answered: 0 });
});

it("continues a build in a new chat from the saved replies", async () => {
  const fixture = geometryCourse();
  const folder = mkdtempSync(join(tmpdir(), "vanilla-course-"));
  for (const doc of fixture.documents) writeFileSync(join(folder, doc.name), doc.pages.join("\f"));
  const dataDir = mkdtempSync(join(tmpdir(), "vanilla-data-"));
  const db = openDatabase(":memory:");
  const deps = {
    store: new JsonFileStore(dataDir),
    tunables: await loadTunables(),
    tutorLog: new TutorLog(db),
    db,
    dataDir,
  };
  // Each chat is a new server session over the same data folder and database.
  const chat = () => createMcpHandler(() => createServer(deps));
  const answer = async (result: {
    structuredContent: { pending: { id: string; request: never }[] };
  }) =>
    Promise.all(
      result.structuredContent.pending.map(async ({ id, request }) => ({
        id,
        text: (await fixture.llm.complete(request)).text,
      })),
    );
  const first = chat();
  const opened = await call(first, "build_course", { folder });
  await call(first, "build_course", { folder, replies: await answer(opened) });

  const second = chat();
  let result = await call(second, "build_course", { folder });
  expect(result.structuredContent.answered).toBeGreaterThan(0);
  expect(result.content[0].text).toContain("can continue in a new chat");
  for (let round = 0; round < 100 && result.structuredContent; round++)
    result = await call(second, "build_course", { folder, replies: await answer(result) });
  expect(result.content[0].text).toContain("is built");
});
