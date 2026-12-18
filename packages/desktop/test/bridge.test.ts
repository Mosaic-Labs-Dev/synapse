import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalApp } from "@vanilla/web/local-app";
import { describe, expect, it } from "vitest";
import { CoreBridge, encodeRequest, serveMessage, type RequestMessage } from "../src/bridge.js";

/** Connects a bridge to a fetch handler the way main.ts connects it to the core process. */
function connect(fetch: (request: Request) => Response | Promise<Response>) {
  const sent: RequestMessage[] = [];
  const bridge = new CoreBridge({
    postMessage(message) {
      sent.push(message);
      // Structured clone, as utilityProcess.postMessage does.
      const copy = structuredClone(message);
      void serveMessage(fetch, copy).then((reply) => bridge.handleMessage(structuredClone(reply)));
    },
  });
  return { bridge, sent };
}

describe("CoreBridge with serveMessage", () => {
  it("carries method, path, query, headers and body both ways", async () => {
    const { bridge } = connect(async (request) => {
      const url = new URL(request.url);
      return Response.json(
        {
          method: request.method,
          path: url.pathname + url.search,
          type: request.headers.get("content-type"),
          body: await request.text(),
        },
        { status: 201, headers: { "x-test": "yes" } },
      );
    });
    const response = await bridge.fetch(
      new Request("vanilla://app/api/x?y=1", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "hello",
      }),
    );
    expect(response.status).toBe(201);
    expect(response.headers.get("x-test")).toBe("yes");
    expect(await response.json()).toEqual({
      method: "POST",
      path: "/api/x?y=1",
      type: "text/plain",
      body: "hello",
    });
  });

  it("keeps concurrent requests apart", async () => {
    const { bridge } = connect(async (request) => {
      const n = Number(new URL(request.url).searchParams.get("n"));
      await new Promise((resolve) => setTimeout(resolve, 10 - n));
      return new Response(String(n));
    });
    const replies = await Promise.all(
      [1, 2, 3, 4].map((n) =>
        bridge.fetch(new Request(`vanilla://app/?n=${n}`)).then((r) => r.text()),
      ),
    );
    expect(replies).toEqual(["1", "2", "3", "4"]);
  });

  it("passes bodyless statuses and binary bodies through", async () => {
    const bytes = new Uint8Array([0, 255, 1, 254]);
    const { bridge } = connect((request) =>
      request.url.endsWith("/empty") ? new Response(null, { status: 204 }) : new Response(bytes),
    );
    const empty = await bridge.fetch(new Request("vanilla://app/empty"));
    expect(empty.status).toBe(204);
    expect(empty.body).toBeNull();
    expect(
      new Uint8Array(await (await bridge.fetch(new Request("vanilla://app/bin"))).arrayBuffer()),
    ).toEqual(bytes);
  });

  it("answers 500 when the app throws", async () => {
    const { bridge } = connect(() => {
      throw new Error("broken");
    });
    expect((await bridge.fetch(new Request("vanilla://app/"))).status).toBe(500);
  });

  it("serves the shared web app's pages from a local data folder", async () => {
    const app = await createLocalApp({
      llm: null,
      dir: await mkdtemp(join(tmpdir(), "vanilla-desktop-")),
    });
    const { bridge } = connect(app.fetch);
    const health = await bridge.fetch(new Request("vanilla://app/api/health"));
    expect(await health.json()).toEqual({ ok: true, llmConfigured: false });
    const home = await bridge.fetch(new Request("vanilla://app/"));
    expect(home.status).toBe(200);
    expect(home.headers.get("content-type")).toContain("text/html");
  });
});

describe("CoreBridge when the core process is gone", () => {
  it("answers waiting and later requests with 503", async () => {
    const bridge = new CoreBridge({ postMessage: () => {} });
    const waiting = bridge.fetch(new Request("vanilla://app/"));
    await new Promise((resolve) => setImmediate(resolve));
    bridge.stop("exit code 1");
    expect((await waiting).status).toBe(503);
    const later = await bridge.fetch(new Request("vanilla://app/"));
    expect(later.status).toBe(503);
    expect(await later.text()).toContain("exit code 1");
  });

  it("answers 503 when the message can't be posted", async () => {
    const bridge = new CoreBridge({
      postMessage: () => {
        throw new Error("port closed");
      },
    });
    expect((await bridge.fetch(new Request("vanilla://app/"))).status).toBe(503);
  });
});

describe("message checks", () => {
  it("ignores anything that isn't a well-formed message", async () => {
    const fetch = () => new Response("ok");
    for (const data of [
      null,
      "x",
      { type: "request" },
      {
        type: "request",
        id: 1,
        method: "GET",
        url: "vanilla://app/",
        headers: [["a"]],
        body: null,
      },
      { type: "request", id: 1.5, method: "GET", url: "x", headers: [], body: null },
    ]) {
      expect(await serveMessage(fetch, data)).toBeNull();
    }
  });

  it("ignores replies it didn't ask for", async () => {
    const bridge = new CoreBridge({ postMessage: () => {} });
    expect(() =>
      bridge.handleMessage({ type: "response", id: 99, status: 200, headers: [], body: null }),
    ).not.toThrow();
    expect(() => bridge.handleMessage({ type: "response", id: "1" })).not.toThrow();
  });

  it("drops the body of GET and HEAD requests", async () => {
    expect((await encodeRequest(1, new Request("vanilla://app/"))).body).toBeNull();
    expect(
      (await encodeRequest(1, new Request("vanilla://app/", { method: "HEAD" }))).body,
    ).toBeNull();
  });
});
