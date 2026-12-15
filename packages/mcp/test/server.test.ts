import { describe, expect, it } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { loadTunables, MemoryStore } from "@synapse/core";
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

describe("MCP server", async () => {
  const deps = { store: new MemoryStore(), tunables: await loadTunables() };
  const handler = createMcpHandler(() => createServer(deps));

  it("lists the status tool, linked to the widget", async () => {
    const { tools } = await call(handler, "tools/list");
    expect(tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "ask_question",
      "get_learner_record",
      "record_answer",
      "save_learner_note",
      "synapse_status",
    ]);
    const ask = tools.find((t: { name: string }) => t.name === "ask_question");
    expect(ask._meta.ui.resourceUri).toBe("ui://synapse/app.html");
  });

  it("serves the widget as an MCP App resource", async () => {
    const { contents } = await call(handler, "resources/read", { uri: "ui://synapse/app.html" });
    expect(contents[0].mimeType).toBe("text/html;profile=mcp-app");
    expect(contents[0].text).toContain("<h1>Synapse</h1>");
  });

  it("saves answers and notes to the learner record and reads them back", async () => {
    const empty = await call(handler, "tools/call", { name: "get_learner_record", arguments: {} });
    expect(empty.content[0].text).toMatch(/new learner/);
    await call(handler, "tools/call", {
      name: "record_answer",
      arguments: { question: "What is RMS?", answer: "Root mean square" },
    });
    await call(handler, "tools/call", {
      name: "save_learner_note",
      arguments: { note: "Knows the RMS definition." },
    });
    const saved = await deps.store.load("local");
    expect(saved!.learner.answerLog).toMatchObject([{ question: "What is RMS?" }]);
    expect(saved!.learner.tutorNotes).toMatchObject([{ note: "Knows the RMS definition." }]);
    const record = await call(handler, "tools/call", { name: "get_learner_record", arguments: {} });
    expect(record.content[0].text).toContain("Root mean square");
  });

  it("saves the previous answer when the next question is asked, without record_answer", async () => {
    const tools = (args: object) =>
      call(handler, "tools/call", { name: "ask_question", arguments: args });
    await tools({ question: "What does a diode do?" });
    await tools({
      question: "What is a rectifier?",
      previousAnswer: "Lets current flow one way",
      note: "Knows the diode's basic job.",
    });
    const saved = await deps.store.load("local");
    expect(saved!.learner.answerLog.at(-1)).toMatchObject({
      question: "What does a diode do?",
      answer: "Lets current flow one way",
    });
    expect(saved!.learner.tutorNotes.at(-1)!.note).toBe("Knows the diode's basic job.");
    expect(saved!.learner.lastQuestion).toBe("What is a rectifier?");

    // A record_answer for the same answer doesn't save it twice.
    const before = saved!.learner.answerLog.length;
    await call(handler, "tools/call", {
      name: "record_answer",
      arguments: { question: "What does a diode do?", answer: "Lets current flow one way" },
    });
    expect((await deps.store.load("local"))!.learner.answerLog).toHaveLength(before);
  });

  it("tells the chat model to use the tutor tools", async () => {
    const init = await call(handler, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    expect(init.instructions).toMatch(/instead of searching memory/);
  });

  it("shows one question", async () => {
    const result = await call(handler, "tools/call", {
      name: "ask_question",
      arguments: { question: "What does a diode do?" },
    });
    expect(result.structuredContent).toEqual({ question: "What does a diode do?", progress: null });
  });

  it("reports status from core", async () => {
    const result = await call(handler, "tools/call", { name: "synapse_status", arguments: {} });
    expect(result.structuredContent).toMatchObject({
      items: 0,
      tunables: deps.tunables.ids().length,
    });
  });
});
