import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTunables, openStudyStore } from "@synapse/core";
import { expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

it("loads the development learner from SQLite and keeps the model out of diagnostics", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "synapse-web-"));
  const store = openStudyStore({ dataDir, localStudentId: "dev" });
  try {
    const id = store.tutorLog.localLearner();
    store.learners.setExamDate(id, "2027-01-01");
    const read = vi.spyOn(store.learners, "read");
    const app = createApp({ store, tunables: await loadTunables(), llm: null });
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
