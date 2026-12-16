import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it, onTestFinished } from "vitest";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { AccessKeys, loadTunables, MemoryStore, openDatabase, TutorLog } from "@synapse/core";
import {
  bearerKey,
  httpAccessConfig,
  httpAccessGuard,
  httpServerFactory,
} from "../src/http-access.js";

async function start(env: NodeJS.ProcessEnv = {}) {
  const db = openDatabase(":memory:");
  const keys = new AccessKeys(db);
  const tutorLog = new TutorLog(db);
  const deps = { store: new MemoryStore(), tunables: await loadTunables(), tutorLog };
  const allow = httpAccessGuard(httpAccessConfig(env), keys);
  const handle = toNodeHandler(createMcpHandler(httpServerFactory(deps)));
  const server: Server = createHttpServer((req, res) => {
    if (!allow(req, res)) return;
    void handle(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const { port } = server.address() as AddressInfo;
  return { db, keys, tutorLog, url: `http://127.0.0.1:${port}/mcp`, port };
}

function rpc(method: string, params: object = {}) {
  return JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
}

async function post(
  url: string,
  body: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; text: string }> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...headers,
    },
    body,
  });
  return { status: response.status, text: await response.text() };
}

function saveNote(note: string) {
  return rpc("tools/call", { name: "save_learner_note", arguments: { note } });
}

describe("httpAccessConfig", () => {
  it("defaults to localhost and loopback", () => {
    expect(httpAccessConfig({})).toEqual({
      allowedHosts: ["localhost", "127.0.0.1", "[::1]"],
      allowedOrigins: ["localhost", "127.0.0.1", "[::1]"],
      bindHost: "127.0.0.1",
    });
  });

  it("reads the self-hoster's hosts, origins and bind address", () => {
    expect(
      httpAccessConfig({
        SYNAPSE_ALLOWED_HOSTS: " Tutor.Example.org, localhost ,",
        SYNAPSE_BIND_HOST: "0.0.0.0",
      }),
    ).toEqual({
      allowedHosts: ["tutor.example.org", "localhost"],
      allowedOrigins: ["tutor.example.org", "localhost"],
      bindHost: "0.0.0.0",
    });
    expect(httpAccessConfig({ SYNAPSE_ALLOWED_ORIGINS: "app.example.org" }).allowedOrigins).toEqual(
      ["app.example.org"],
    );
  });
});

describe("httpServerFactory", () => {
  it("fails closed when the request has no student", async () => {
    const db = openDatabase(":memory:");
    const deps = {
      store: new MemoryStore(),
      tunables: await loadTunables(),
      tutorLog: new TutorLog(db),
    };
    const factory = httpServerFactory(deps);
    expect(() => factory({})).toThrow(/access guard/);
    expect(() => factory({ authInfo: {} })).toThrow(/access guard/);
    expect(db.prepare("SELECT id FROM learners").all()).toEqual([]);
  });
});

describe("bearerKey", () => {
  it("takes one bearer token and nothing else", () => {
    expect(bearerKey({ headers: { authorization: "Bearer abc" } })).toBe("abc");
    expect(bearerKey({ headers: { authorization: "bearer abc " } })).toBe("abc");
    expect(bearerKey({ headers: { authorization: "Basic abc" } })).toBeUndefined();
    expect(bearerKey({ headers: { authorization: "Bearer a b" } })).toBeUndefined();
    expect(bearerKey({ headers: {} })).toBeUndefined();
  });
});

describe("HTTP access", () => {
  it("rejects requests without a valid key", async () => {
    const { url, keys } = await start();
    keys.issue();
    const missing = await post(url, rpc("tools/list"));
    expect(missing.status).toBe(401);
    const wrong = await post(url, rpc("tools/list"), { authorization: "Bearer not-a-key" });
    expect(wrong.status).toBe(401);
    expect(wrong.text).not.toContain("not-a-key");
  });

  it("identifies the student from the key", async () => {
    const { url, keys, tutorLog } = await start();
    const first = keys.issue();
    const second = keys.issue();
    expect(first.learnerId).not.toBe(second.learnerId);
    const a = await post(url, saveNote("first student"), {
      authorization: `Bearer ${first.key}`,
    });
    expect(a.status).toBe(200);
    await post(url, saveNote("second student"), { authorization: `Bearer ${second.key}` });
    expect(tutorLog.notes(first.learnerId).map((n) => n.note)).toEqual(["first student"]);
    expect(tutorLog.notes(second.learnerId).map((n) => n.note)).toEqual(["second student"]);
  });

  it("stops accepting a revoked key", async () => {
    const { url, keys } = await start();
    const { key } = keys.issue();
    expect((await post(url, rpc("tools/list"), { authorization: `Bearer ${key}` })).status).toBe(
      200,
    );
    expect(keys.revoke(key)).toBe(true);
    expect((await post(url, rpc("tools/list"), { authorization: `Bearer ${key}` })).status).toBe(
      401,
    );
  });

  it("checks the Host header against the allowed hosts", async () => {
    const { port, keys } = await start({ SYNAPSE_ALLOWED_HOSTS: "tutor.example.org" });
    const { key } = keys.issue();
    // fetch fixes Host to the URL, so the default 127.0.0.1 is not allowed here.
    const response = await post(`http://127.0.0.1:${port}/mcp`, rpc("tools/list"), {
      authorization: `Bearer ${key}`,
    });
    expect(response.status).toBe(403);
  });

  it("rejects a browser Origin that is not allowed and accepts an allowed one", async () => {
    const { url, keys } = await start();
    const { key } = keys.issue();
    const auth = { authorization: `Bearer ${key}` };
    expect(
      (await post(url, rpc("tools/list"), { ...auth, origin: "https://evil.example" })).status,
    ).toBe(403);
    expect(
      (await post(url, rpc("tools/list"), { ...auth, origin: "http://localhost:5173" })).status,
    ).toBe(200);
  });
});

describe("AccessKeys", () => {
  it("stores only a digest of the key", () => {
    const db = openDatabase(":memory:");
    const { key, learnerId } = new AccessKeys(db).issue();
    expect(key.length).toBeGreaterThanOrEqual(43);
    const rows = db.prepare("SELECT * FROM access_keys").all();
    expect(JSON.stringify(rows)).not.toContain(key);
    expect(rows).toHaveLength(1);
    expect(new AccessKeys(db).learnerFor(key)).toBe(learnerId);
    expect(new AccessKeys(db).learnerFor("")).toBeUndefined();
  });

  it("never makes a key holder the local stdio student", () => {
    const db = openDatabase(":memory:");
    const keys = new AccessKeys(db);
    const log = new TutorLog(db);
    // Keys issued on a fresh database, before stdio has run.
    const remote = keys.issue();
    const local = log.localLearner();
    expect(local).not.toBe(remote.learnerId);
    // A later key and a revoked one don't change who the stdio student is.
    const later = keys.issue();
    expect(keys.revoke(later.key)).toBe(true);
    expect(keys.revoke(remote.key)).toBe(true);
    expect(log.localLearner()).toBe(local);
    // The stdio student can't be handed a key.
    expect(() => keys.issue(local)).toThrow();
    expect(
      db.prepare("SELECT count(*) AS n FROM access_keys WHERE learner_id = ?").get(local),
    ).toEqual({ n: 0 });
  });

  it("keeps a revoked key out for good", () => {
    const db = openDatabase(":memory:");
    const keys = new AccessKeys(db);
    const { key } = keys.issue();
    expect(keys.revoke(key)).toBe(true);
    expect(keys.revoke(key)).toBe(false);
    expect(keys.learnerFor(key)).toBeUndefined();
  });

  it("can add a key for an existing student and deletes keys with the learner", () => {
    const db = openDatabase(":memory:");
    const keys = new AccessKeys(db);
    const { learnerId } = keys.issue();
    const second = keys.issue(learnerId);
    expect(second.learnerId).toBe(learnerId);
    new TutorLog(db).deleteLearner(learnerId);
    expect(keys.learnerFor(second.key)).toBeUndefined();
  });
});
