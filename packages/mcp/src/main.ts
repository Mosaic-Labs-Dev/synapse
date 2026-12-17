// Starts the Synapse MCP server.
//
//   npm run dev:mcp            HTTP on MCP_PORT (default 3001), path /mcp
//   npm run dev:mcp -- --stdio  stdio, for running locally inside a desktop client
//
// Stdio is the local option. HTTP is for a self-hosted server (ADR-0068): every
// request needs a private access key, issued with `npm run mcp:add-student`
// (ADR-0126). See http-access.ts for the host, origin and bind settings.

import { createServer as createHttpServer } from "node:http";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { httpAccessConfig, httpAccessGuard, httpServerFactory } from "./http-access.js";
import { AccessKeys, JsonFileStore, loadTunables, openDatabase, TutorLog } from "@synapse/core";
import { createServer, type Deps } from "./server.js";

// Relative paths count from the repository root, so the MCP server and the web
// app share one data folder whichever package directory npm runs them in.
const root = fileURLToPath(new URL("../../../", import.meta.url));
const dataDir = resolve(root, process.env.SYNAPSE_DATA_DIR || ".data");
mkdirSync(dataDir, { recursive: true });

// One SQLite file for questions, answers, notes and study history (ADR-0069).
const db = openDatabase(process.env.SYNAPSE_DB_PATH || join(dataDir, "synapse.db"));
const deps: Deps = {
  store: new JsonFileStore(dataDir),
  tunables: await loadTunables(),
  tutorLog: new TutorLog(db),
  db,
  dataDir,
};

if (process.argv.includes("--stdio")) {
  serveStdio(() => createServer(deps));
  // stdout carries the protocol, so log to stderr only.
  console.error("Synapse MCP server running on stdio");
} else {
  const port = Number(process.env.MCP_PORT ?? 3001);
  const config = httpAccessConfig();
  const allow = httpAccessGuard(config, new AccessKeys(db));
  // The guard sets authInfo.clientId to the student the key belongs to.
  const handle = toNodeHandler(createMcpHandler(httpServerFactory(deps)));

  createHttpServer((req, res) => {
    if (!allow(req, res)) return;
    if (!req.url?.startsWith("/mcp")) {
      res.writeHead(404).end("Not found. The MCP endpoint is /mcp.");
      return;
    }
    void handle(req, res);
  }).listen(port, config.bindHost, () => {
    console.log(`Synapse MCP server on http://${config.bindHost}:${port}/mcp`);
  });
}
