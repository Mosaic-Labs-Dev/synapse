// Starts the Synapse MCP server.
//
//   npm run dev:mcp            HTTP on MCP_PORT (default 3001), path /mcp
//   npm run dev:mcp -- --stdio  stdio, for running locally inside a desktop client
//
// Remote over HTTP is the default and stdio is the local option (ADR-0007).

import { createServer as createHttpServer } from "node:http";
import { localhostHostValidation, toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JsonFileStore, loadTunables, openDatabase, TutorLog } from "@synapse/core";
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
  const handle = toNodeHandler(createMcpHandler(() => createServer(deps)));
  // Only accept requests addressed to localhost, which blocks DNS rebinding.
  // TODO(#12): allow the real hostname once the server is deployed.
  const checkHost = localhostHostValidation();

  createHttpServer((req, res) => {
    if (!checkHost(req, res)) return;
    if (!req.url?.startsWith("/mcp")) {
      res.writeHead(404).end("Not found. The MCP endpoint is /mcp.");
      return;
    }
    void handle(req, res);
  }).listen(port, () => {
    console.log(`Synapse MCP server on http://localhost:${port}/mcp`);
  });
}
