// Adds the local Vanilla MCP server to a Claude client.
//
//   npm run mcp:install -- --client claude-code
//   npm run mcp:install -- --client claude-desktop
//
// Options:
//   --name <name>       server name in the client (default "vanilla")
//   --data-dir <path>   where the server keeps the student's data
//                       (default .data, the same as `npm run dev:mcp`)
//   --config <path>     Claude Desktop settings file, if not in the usual place
//   --dry-run           print what would change and change nothing
//
// The work is in install-run.ts; this file passes in the real machine.

import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { CLIENTS, type Client } from "./install.js";
import { runInstall } from "./install-run.js";

const { values } = parseArgs({
  options: {
    client: { type: "string" },
    name: { type: "string", default: "vanilla" },
    "data-dir": { type: "string" },
    config: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

const client = values.client as Client | undefined;
if (!client || !CLIENTS.includes(client)) {
  console.error(`Usage: npm run mcp:install -- --client ${CLIENTS.join("|")} [--dry-run]`);
  process.exit(2);
}

process.exitCode = runInstall(
  {
    client,
    name: values.name,
    dataDir: values["data-dir"],
    config: values.config,
    dryRun: values["dry-run"],
  },
  {
    platform: process.platform,
    home: homedir(),
    appData: process.env.APPDATA,
    node: process.execPath,
    runClaude: (args) => execFileSync("claude", args, { stdio: "inherit" }),
    log: (line) => console.log(line),
    error: (line) => console.error(line),
  },
);
