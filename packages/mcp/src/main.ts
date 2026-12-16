// Starts the Vanilla MCP server.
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
import { JsonFileStore, loadTunables, openDatabase, TutorLog } from "@vanilla/core";
import { vanillaDatabaseSelection, vanillaEnvironment } from "@vanilla/core/compatibility";
import { createServer, type Deps } from "./server.js";

const env = vanillaEnvironment(process.env);
const dataDir = env.VANILLA_DATA_DIR || ".data";
mkdirSync(dataDir, { recursive: true });

// Keep local paths off the protocol stream. Report only the file SQLite opened.
const selection = vanillaDatabaseSelection(dataDir, env.VANILLA_DB_PATH);
const db = openDatabase(selection.path);
console.error(`Vanilla MCP opened database ${JSON.stringify(db.location() ?? ":memory:")}`);
if (selection.both) {
  console.warn(
    "Both default database files exist. Verify the selected file before studying. Set VANILLA_DB_PATH to choose explicitly.",
  );
}

const deps: Deps = {
  store: new JsonFileStore(dataDir),
  tunables: await loadTunables(),
  // One SQLite file for questions, answers and notes (ADR-0069).
  tutorLog: new TutorLog(db),
};

if (process.argv.includes("--stdio")) {
  serveStdio(() => createServer(deps));
  // stdout carries the protocol, so log to stderr only.
  console.error("Vanilla MCP server running on stdio");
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
    console.log(`Vanilla MCP server on http://localhost:${port}/mcp`);
  });
}
