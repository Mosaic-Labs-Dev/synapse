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
    expect(tools.map((t: { name: string }) => t.name)).toEqual(["synapse_status"]);
    expect(tools[0]._meta.ui.resourceUri).toBe("ui://synapse/app.html");
  });

  it("serves the widget as an MCP App resource", async () => {
    const { contents } = await call(handler, "resources/read", { uri: "ui://synapse/app.html" });
    expect(contents[0].mimeType).toBe("text/html;profile=mcp-app");
    expect(contents[0].text).toContain("<h1>Synapse</h1>");
  });

  it("reports status from core", async () => {
    const result = await call(handler, "tools/call", { name: "synapse_status", arguments: {} });
    expect(result.structuredContent).toMatchObject({
      items: 0,
      tunables: deps.tunables.ids().length,
    });
  });
});
