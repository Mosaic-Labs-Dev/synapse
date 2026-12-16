import { describe, expect, it } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { loadTunables, MemoryStore, openDatabase, TutorLog } from "@synapse/core";
import { statusSummary } from "@synapse/ui";
import { createServer } from "../src/server.js";

/** Sends one JSON-RPC request to the handler and returns its result. */
async function call(
  handler: ReturnType<typeof createMcpHandler>,
  method: string,
  params: object = {},
) {
  const response = await handler.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const text = await response.text();
  // Responses may come as a server-sent event; take the JSON from its data line.
  const json = text.startsWith("{")
    ? text
    : text
        .split("\n")
        .find((l) => l.startsWith("data:"))!
        .slice(5);
  return JSON.parse(json).result;
}

async function setup() {
  const tutorLog = new TutorLog(openDatabase(":memory:"));
  const deps = { store: new MemoryStore(), tunables: await loadTunables(), tutorLog };
  const handler = createMcpHandler(() => createServer(deps));
  const tool = (name: string, args: object = {}) =>
    call(handler, "tools/call", { name, arguments: args });
  return { deps, handler, tool, learner: tutorLog.localLearner() };
}

describe("MCP server", () => {
  it("lists the tutor tools and the status tool, with no screen", async () => {
    const { handler } = await setup();
    const { tools } = await call(handler, "tools/list");
    expect(tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "ask_question",
      "get_learner_record",
      "record_answer",
      "save_learner_note",
      "synapse_status",
    ]);
    for (const t of tools) expect(t._meta?.ui).toBeUndefined();
  });

  it("tells the chat model to use the tutor tools", async () => {
    const { handler } = await setup();
    const init = await call(handler, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    expect(init.instructions).toMatch(/instead of searching memory/);
  });

  it("returns the question as text to show", async () => {
    const { tool } = await setup();
    const result = await tool("ask_question", { question: "What does a diode do?" });
    expect(result.content[0].text).toContain("What does a diode do?");
  });

  it("saves the previous answer and a note when the next question is asked", async () => {
    const { deps, tool, learner } = await setup();
    await tool("ask_question", { question: "What does a diode do?" });
    await tool("ask_question", {
      question: "What is a rectifier?",
      previousAnswer: "Lets current flow one way",
      note: "Knows the diode's basic job.",
    });
    expect(deps.tutorLog.answers(learner)).toMatchObject([
      { question: "What does a diode do?", answer: "Lets current flow one way" },
    ]);
    expect(deps.tutorLog.notes(learner)).toMatchObject([{ note: "Knows the diode's basic job." }]);

    // record_answer with the same answer doesn't save it twice.
    const again = await tool("record_answer", {
      question: "What does a diode do?",
      answer: "Lets current flow one way",
    });
    expect(deps.tutorLog.answers(learner)).toHaveLength(1);
    expect(again.content[0].text).toBe("Already saved.");
  });

  it("reads the record back", async () => {
    const { tool } = await setup();
    expect((await tool("get_learner_record")).content[0].text).toMatch(/new learner/);
    await tool("record_answer", { question: "What is RMS?", answer: "Root mean square" });
    await tool("save_learner_note", { note: "Knows the RMS definition." });
    const text = (await tool("get_learner_record")).content[0].text;
    expect(text).toContain("Root mean square");
    expect(text).toContain("Knows the RMS definition.");
  });

  it("reports status from core", async () => {
    const { deps, tool } = await setup();
    const result = await tool("synapse_status");
    expect(result.structuredContent).toMatchObject({
      items: 0,
      edges: 0,
      queuedQuestions: 0,
      tunables: deps.tunables.ids().length,
    });
    expect(result.content).toEqual([
      { type: "text", text: JSON.stringify(result.structuredContent) },
      { type: "text", text: statusSummary(result.structuredContent) },
    ]);
  });
});
