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

import { execFileSync } from "node:child_process";
import { statSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import {
  claudeCodeArgs,
  CLIENTS,
  desktopConfigPath,
  mergeDesktopConfig,
  serverEntry,
  type Client,
} from "./install.js";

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

const entry = serverEntry({ dataDir: values["data-dir"] });
if (!existsSync(entry.args[0]!)) {
  console.error(`${entry.args[0]} is missing. Run \`npm run build\` first.`);
  process.exit(1);
}
const dryRun = values["dry-run"];

if (client === "claude-code") {
  const args = claudeCodeArgs(values.name, entry);
  if (dryRun) {
    console.log(["claude", ...args].join(" "));
  } else {
    try {
      execFileSync("claude", args, { stdio: "inherit" });
    } catch (error) {
      console.error((error as Error).message);
      process.exit(1);
    }
    console.log(
      `Added "${values.name}" to Claude Code for this user. Check with \`claude mcp list\`.`,
    );
  }
} else {
  let path: string, existing: string | undefined, merged: ReturnType<typeof mergeDesktopConfig>;
  try {
    path = values.config ?? desktopConfigPath(process.platform, homedir(), process.env.APPDATA);
    existing = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    merged = mergeDesktopConfig(existing, values.name, entry);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
  const { text, replaced } = merged;
  if (dryRun) {
    console.log(`Would write ${path}:\n${text}`);
  } else {
    if (existing !== undefined) {
      try {
        writeFileSync(path + ".bak", existing, { flag: "wx", mode: statSync(path).mode & 0o777 });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    console.log(
      `${replaced ? "Replaced" : "Added"} "${values.name}" in ${path}` +
        (existing !== undefined ? ` (original backup at ${path}.bak)` : "") +
        ". Quit and reopen Claude Desktop to load it.",
    );
  }
}
