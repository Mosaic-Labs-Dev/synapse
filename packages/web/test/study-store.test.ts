import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import * as core from "@synapse/core";
import type { Hono } from "hono";
import { expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

vi.mock("@hono/node-server", () => ({ serve: vi.fn() }));

it("loads the development learner from SQLite and keeps the model out of diagnostics", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "synapse-web-"));
  const store = core.openStudyStore({ dataDir, localStudentId: "dev" });
  try {
    const id = store.tutorLog.localLearner();
    store.learners.setExamDate(id, "2027-01-01");
    const read = vi.spyOn(store.learners, "read");
    const app = createApp({ store, tunables: await core.loadTunables(), llm: null });
    const response = await app.request("/api/students/dev/status");
    expect(await response.json()).toEqual({
      items: 0,
      edges: 0,
      queuedQuestions: 0,
      tunables: expect.any(Number),
    });
    expect(read).toHaveReturnedWith(
      expect.objectContaining({ studentId: id, examDate: "2027-01-01" }),
    );
  } finally {
    store.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});

it("starts web with the configured SQLite learner even when there is no JSON file", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "synapse-web-main-"));
  const dbPath = join(dataDir, "configured.db");
  const seed = core.openStudyStore({ dataDir, dbPath, localStudentId: "dev" });
  const id = seed.tutorLog.localLearner();
  seed.learners.setExamDate(id, "2027-01-02");
  seed.close();
  const open = vi.spyOn(core, "openStudyStore");
  const read = vi.spyOn(core.LearnerStore.prototype, "read");
  try {
    vi.stubEnv("SYNAPSE_DATA_DIR", dataDir);
    vi.stubEnv("SYNAPSE_DB_PATH", dbPath);
    vi.stubEnv("SYNAPSE_LLM_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", undefined);
    await import("../src/main.js");
    // Run the deployed handler without opening a socket.
    const handler = vi.mocked(serve).mock.calls[0]![0].fetch as Hono["fetch"];
    const response = await handler(new Request("http://localhost/api/students/dev/status"));
    expect(response.status).toBe(200);
    expect(read).toHaveReturnedWith(
      expect.objectContaining({ studentId: id, examDate: "2027-01-02" }),
    );
  } finally {
    for (const result of open.mock.results) if (result.type === "return") result.value.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
