// Research fixture for #130. No listener, tutor tools, learner data or model client.
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// Self-contained so the resource needs no remote scripts. MCP Apps, revision 2026-01-26.
function mount(view) {
  const element = (id) => view.document.getElementById(id);
  element("instance").textContent = view.crypto.randomUUID();
  if (view.parent === view) return;

  const pending = new Map();
  function request(method, params, receive) {
    const id = view.crypto.randomUUID();
    pending.set(id, receive);
    view.parent.postMessage({ jsonrpc: "2.0", id, method, params }, "*");
  }

  function showMode(mode) {
    if (["inline", "fullscreen", "pip"].includes(mode)) element("mode").textContent = mode;
  }

  view.addEventListener("message", ({ source, data }) => {
    if (source !== view.parent || data?.jsonrpc !== "2.0") return;
    if (data.method === "ui/notifications/host-context-changed") {
      showMode(data.params?.displayMode);
      return;
    }
    const receive = pending.get(data.id);
    if (!receive || data.method || !("result" in data || "error" in data)) return;
    pending.delete(data.id);
    receive(data.error ? undefined : data.result);
  });

  // Only a click can initiate a check. Keep unanswered actions visibly pending.
  function enable(id, action) {
    const button = element(id);
    button.disabled = false;
    button.onclick = async () => {
      button.disabled = true;
      const status = element(id + "-result");
      status.textContent = "Pending";
      try {
        status.textContent = await action();
      } catch {
        status.textContent = "Request failed";
      } finally {
        button.disabled = false;
      }
    };
  }

  const prompt = "Synthetic widget check. Please reply with the word blue. Do not call tools.";
  if (typeof view.openai?.sendFollowUpMessage === "function") {
    enable("follow", async () => {
      await view.openai.sendFollowUpMessage({ prompt });
      return "Call returned. Check the chat.";
    });
  }
  if (typeof view.openai?.requestDisplayMode === "function") {
    enable("fullscreen", async () => {
      const result = await view.openai.requestDisplayMode({ mode: "fullscreen" });
      showMode(result?.mode);
      return "Call returned. Check the visible mode.";
    });
  }

  const protocolVersion = "2026-01-26";
  const appInfo = { name: "host-probe", version: "0.0.0" };
  request("ui/initialize", { protocolVersion, appInfo, appCapabilities: {} }, (init) => {
    if (init?.protocolVersion !== protocolVersion) {
      element("bridge").textContent = "Initialization failed or version mismatch";
      return;
    }
    view.parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/initialized" }, "*");
    element("bridge").textContent = "Initialized";
    showMode(init.hostContext?.displayMode);

    const call = (method, params) => new Promise((resolve) => request(method, params, resolve));
    enable("fresh", async () => {
      const reply = await call("tools/call", { name: "probe_fresh", arguments: {} });
      const token = reply?.structuredContent?.token;
      if (reply?.isError || typeof token !== "string" || !/^[a-f0-9-]+$/.test(token)) {
        return "No usable response";
      }
      element("previous").textContent = element("current").textContent;
      element("current").textContent = token;
      return "Response received";
    });
    enable("wake", async () => {
      const reply = await call("ui/message", {
        role: "user",
        content: [{ type: "text", text: prompt }],
      });
      return !reply || reply.isError ? "Request failed" : "Acknowledged. Check the chat.";
    });
    enable("display", async () => {
      const reply = await call("ui/request-display-mode", { mode: "fullscreen" });
      if (!reply?.mode) return "No mode returned";
      showMode(reply.mode);
      return "Mode returned. Check the visible mode.";
    });
  });
}

const mimeType = "text/html;profile=mcp-app";
const resourceUri = "ui://host-probe/checks.html";
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Synthetic widget checks</title>
<style>
body { font: 1rem system-ui; overflow-wrap: anywhere; color-scheme: light dark }
button { padding: .5em; font: inherit } output { display:block; margin-top:.25em }
</style>
<h1>Synthetic widget checks</h1>
<p>View <code id="instance"></code></p>
<p>MCP Apps <span id="bridge">Awaiting initialization</span> · Last reported mode <span id="mode">unknown</span></p>
<p><button disabled id="fresh">Read fresh state</button><output id="fresh-result"></output></p>
<p>Previous <code id="previous">—</code><br>Current <code id="current">—</code></p>
<p>Each wake button asks the model to reply “blue”. Use one at a time.</p>
<p><button disabled id="wake">Wake via MCP Apps</button><output id="wake-result"></output></p>
<p><button disabled id="follow">Wake via ChatGPT</button><output id="follow-result"></output></p>
<p><button disabled id="display">Full screen via MCP Apps</button><output id="display-result"></output></p>
<p><button disabled id="fullscreen">Full screen via ChatGPT</button><output id="fullscreen-result"></output></p>
<script>(${mount.toString()})(window)</script></html>`;

export function createProbe() {
  const server = new McpServer({ name: "host-probe", version: "0.0.0" });
  server.registerResource("probe", resourceUri, { mimeType }, (uri) => ({
    contents: [{ uri: uri.href, mimeType, text: html }],
  }));
  server.registerTool(
    "probe_open",
    {
      description: "Open the synthetic widget for manual platform checks.",
      inputSchema: z.strictObject({}),
      _meta: { ui: { resourceUri } },
    },
    () => ({ content: [{ type: "text", text: "Synthetic widget requested." }] }),
  );
  server.registerTool(
    "probe_fresh",
    {
      description: "Return a new random marker to the view.",
      inputSchema: z.strictObject({}),
      _meta: { ui: { visibility: ["app"] } },
    },
    () => {
      const token = randomUUID();
      return { content: [{ type: "text", text: token }], structuredContent: { token } };
    },
  );
  return server;
}
