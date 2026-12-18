import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createProbe } from "./130-host-probe.mjs";

async function connect(t) {
  const server = createProbe();
  const [client, transport] = InMemoryTransport.createLinkedPair();
  await server.connect(transport);
  t.after(() => server.close());
  await client.start();

  async function rpc(method, params) {
    const id = randomUUID();
    const { promise, resolve } = Promise.withResolvers();
    client.onmessage = (msg) => {
      if (msg.id === id) resolve(msg);
    };
    await client.send({ jsonrpc: "2.0", id, method, params });
    const response = await promise;
    assert.equal(response.error, undefined);
    return response.result;
  }
  await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "offline-test", version: "0.0.0" },
  });
  await client.send({ jsonrpc: "2.0", method: "notifications/initialized" });
  return rpc;
}

test("only synthetic tools are registered and the widget has its own fresh response", async (t) => {
  const rpc = await connect(t);
  const { tools } = await rpc("tools/list", {});
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ["probe_fresh", "probe_open"]);
  assert.deepEqual(tools.find((tool) => tool.name === "probe_fresh")._meta.ui.visibility, ["app"]);
  const { resourceUri } = tools.find((tool) => tool.name === "probe_open")._meta.ui;
  assert.match(resourceUri, /^ui:\/\//);
  const open = await rpc("tools/call", { name: "probe_open", arguments: {} });
  assert.equal(open.content[0].text, "Synthetic widget requested.");
  const { contents } = await rpc("resources/read", { uri: resourceUri });
  assert.equal(contents[0].mimeType, "text/html;profile=mcp-app");
  const app = render(contents[0].text);
  const other = render(contents[0].text);
  assert.notEqual(app.elements.instance.textContent, other.elements.instance.textContent);
  const original = app.elements.instance.textContent;
  app.initialize();
  async function readFresh() {
    const before = app.elements.current.textContent;
    const click = app.elements.fresh.onclick();
    const request = app.messages.shift();
    assert.equal(request.method, "tools/call");
    assert.equal(request.params.name, "probe_fresh");
    const result = await rpc(request.method, request.params);
    app.reply(request, result);
    await click;
    assert.equal(app.elements.previous.textContent, before);
    assert.equal(app.elements.current.textContent, result.structuredContent.token);
    assert.notEqual(app.elements.current.textContent, before);
    assert.equal(app.elements.instance.textContent, original);
  }
  await readFresh();
  await readFresh();
});

// Execute the shipped script against a synthetic parent. No browser or host credentials.
function render(html, openai) {
  const elements = Object.fromEntries(
    [...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, { disabled: true, textContent: "—" }]),
  );
  const messages = [];
  const parent = { postMessage: (msg) => messages.push(msg) };
  let receive;
  const window = {
    parent,
    openai,
    crypto: { randomUUID },
    document: { getElementById: (id) => elements[id] },
    addEventListener: (event, fn) => {
      assert.equal(event, "message");
      receive = fn;
    },
  };
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1], { window });
  const send = (data, source = parent) => receive({ source, data: { jsonrpc: "2.0", ...data } });
  const reply = (request, result) => send({ id: request.id, result });
  function initialize() {
    const init = messages.shift();
    assert.equal(init.method, "ui/initialize");
    reply(init, { protocolVersion: "2026-01-26", hostContext: { displayMode: "inline" } });
    assert.equal(messages.shift().method, "ui/notifications/initialized");
    assert.equal(messages.length, 0);
  }
  return { elements, messages, send, reply, initialize };
}

async function widget(t) {
  const rpc = await connect(t);
  const { resources } = await rpc("resources/list", {});
  const { contents } = await rpc("resources/read", { uri: resources[0].uri });
  return contents[0].text;
}

test("wake routes require a click, stay separate and do not infer a turn", async (t) => {
  let nativePrompt;
  const app = render(await widget(t), {
    sendFollowUpMessage: ({ prompt }) => {
      nativePrompt = prompt;
    },
  });
  app.initialize();
  assert.equal(nativePrompt, undefined);
  const pending = app.elements.wake.onclick();
  const wake = app.messages.shift();
  assert.equal(wake.method, "ui/message");
  assert.equal(wake.params.role, "user");
  app.send({ id: wake.id, result: {} }, {});
  assert.equal(app.elements["wake-result"].textContent, "Pending");
  app.reply(wake, {});
  await pending;
  assert.match(app.elements["wake-result"].textContent, /Check the chat/);
  assert.equal(nativePrompt, undefined);
  await app.elements.follow.onclick();
  assert.equal(nativePrompt, wake.params.content[0].text);
  assert.equal(app.messages.length, 0);
});

test("mode changes, failed requests and missing methods stay visible", async (t) => {
  const app = render(await widget(t));
  app.initialize();
  assert.ok(app.elements.follow.disabled);
  assert.ok(app.elements.fullscreen.disabled);
  const display = app.elements.display.onclick();
  const request = app.messages.shift();
  assert.equal(request.method, "ui/request-display-mode");
  assert.equal(request.params.mode, "fullscreen");
  app.reply(request, { mode: "fullscreen" });
  await display;
  assert.equal(app.elements.mode.textContent, "fullscreen");
  app.send({ method: "ui/notifications/host-context-changed", params: { displayMode: "inline" } });
  assert.equal(app.elements.mode.textContent, "inline");
  const wake = app.elements.wake.onclick();
  app.send({ id: app.messages.shift().id, error: { message: "synthetic error" } });
  await wake;
  assert.equal(app.elements["wake-result"].textContent, "Request failed");
  assert.equal(app.messages.length, 0);
});

test("an incompatible bridge leaves independent native methods available", async (t) => {
  const app = render(await widget(t), {
    requestDisplayMode: ({ mode }) => ({ mode }),
    sendFollowUpMessage: () => Promise.reject(new Error("private text")),
  });
  app.reply(app.messages.shift(), { protocolVersion: "unknown" });
  assert.match(app.elements.bridge.textContent, /mismatch/);
  assert.ok(app.elements.wake.disabled);
  assert.ok(app.elements.fresh.disabled);
  await app.elements.fullscreen.onclick();
  assert.equal(app.elements.mode.textContent, "fullscreen");
  await app.elements.follow.onclick();
  assert.equal(app.elements["follow-result"].textContent, "Request failed");
  assert.equal(app.messages.length, 0);
});
