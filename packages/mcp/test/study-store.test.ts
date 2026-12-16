import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { loadTunables, openStudyStore } from "@synapse/core";
import { expect, it, vi } from "vitest";
import { createServer, LOCAL_STUDENT_ID } from "../src/server.js";

it("loads status for the chat learner without exposing the SQLite model", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "synapse-mcp-"));
  const store = openStudyStore({ dataDir, localStudentId: LOCAL_STUDENT_ID });
  try {
    const { tutorLog, learners } = store;
    const id = tutorLog.localLearner();
    learners.setExamDate(id, "2027-01-01");
    const read = vi.spyOn(learners, "read");
    const tunables = await loadTunables();
    const handler = createMcpHandler(() => createServer({ store, tutorLog, tunables }));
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
          params: { name: "synapse_status", arguments: {} },
        }),
      }),
    );
    const text = await response.text();
    expect(text).toContain("queuedQuestions");
    expect(text).not.toContain("2027-01-01");
    expect(read).toHaveReturnedWith(
      expect.objectContaining({ studentId: id, examDate: "2027-01-01" }),
    );
  } finally {
    store.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
