import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as core from "@synapse/core";
import { expect, it, vi } from "vitest";
import { createServer, LOCAL_STUDENT_ID } from "../src/server.js";

vi.mock("@modelcontextprotocol/server/stdio", () => ({ serveStdio: vi.fn() }));

function statusRequest() {
  return new Request("http://localhost/mcp", {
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
  });
}

it("loads status for the chat learner without exposing the SQLite model", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "synapse-mcp-"));
  const store = core.openStudyStore({ dataDir, localStudentId: LOCAL_STUDENT_ID });
  try {
    const { tutorLog, learners } = store;
    const id = tutorLog.localLearner();
    learners.setExamDate(id, "2027-01-01");
    const read = vi.spyOn(learners, "read");
    const tunables = await core.loadTunables();
    const handler = createMcpHandler(() => createServer({ store, tutorLog, tunables }));
    const response = await handler.fetch(statusRequest());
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

// Only replace the transport. Exercise the dependencies that main actually
// installs, including the configured file and the alias used by the status tool.
it("starts MCP with the configured SQLite learner even when there is no JSON file", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "synapse-mcp-main-"));
  const dbPath = join(dataDir, "configured.db");
  const seed = core.openStudyStore({ dataDir, dbPath, localStudentId: "local" });
  const id = seed.tutorLog.localLearner();
  seed.learners.setExamDate(id, "2027-01-02");
  seed.close();
  const open = vi.spyOn(core, "openStudyStore");
  const read = vi.spyOn(core.LearnerStore.prototype, "read");
  const argv = process.argv;
  try {
    vi.stubEnv("SYNAPSE_DATA_DIR", dataDir);
    vi.stubEnv("SYNAPSE_DB_PATH", dbPath);
    process.argv = [...argv, "--stdio"];
    await import("../src/main.js");
    const [factory] = vi.mocked(serveStdio).mock.calls[0]!;
    const response = await createMcpHandler(factory).fetch(statusRequest());
    expect(await response.text()).toContain("queuedQuestions");
    expect(read).toHaveReturnedWith(
      expect.objectContaining({ studentId: id, examDate: "2027-01-02" }),
    );
  } finally {
    process.argv = argv;
    for (const result of open.mock.results) if (result.type === "return") result.value.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
