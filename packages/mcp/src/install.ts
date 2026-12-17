// Adds the local Vanilla MCP server to Claude Code or Claude Desktop.
//
// The server runs from this clone over stdio, so nothing is published or
// hosted (ADR-0068). See install-main.ts for the command line.

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CLIENTS = ["claude-code", "claude-desktop"] as const;
export type Client = (typeof CLIENTS)[number];

/** A stdio server entry, in the shape both clients read. */
export interface ServerEntry {
  type: "stdio";
  command: string;
  args: string[];
  env: Record<string, string>;
}

/** The MCP package's own folder (the parent of src/ or dist/). */
export const PACKAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The entry that starts the built server on stdio.
 *
 * Uses absolute paths throughout: a desktop client starts the server from an
 * unknown working folder and without the user's shell PATH.
 */
export function serverEntry({
  node = process.execPath,
  packageDir = PACKAGE_DIR,
  dataDir = resolve(packageDir, "..", "..", ".data"),
}: { node?: string; packageDir?: string; dataDir?: string } = {}): ServerEntry {
  return {
    type: "stdio",
    command: node,
    args: [join(packageDir, "dist", "main.js"), "--stdio"],
    env: { VANILLA_DATA_DIR: resolve(dataDir) },
  };
}

/**
 * Where Claude Desktop keeps its MCP settings. Paths from
 * https://modelcontextprotocol.io/docs/develop/connect-local-servers
 */
export function desktopConfigPath(
  platform: NodeJS.Platform,
  home: string,
  appData: string | undefined,
): string {
  if (platform === "linux") return join(home, ".config", "Claude", "claude_desktop_config.json");
  if (platform === "darwin") {
    return join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json");
  }
  if (platform === "win32") {
    if (!appData)
      throw new Error("APPDATA is not set, so the Claude Desktop settings can't be found.");
    return join(appData, "Claude", "claude_desktop_config.json");
  }
  throw new Error(
    "Unknown desktop settings location. Use --client claude-code, or pass --config <path>.",
  );
}

/**
 * Adds or replaces one server in the text of a Claude Desktop settings file,
 * keeping every other setting. `existing` is undefined when there is no file yet.
 */
export function mergeDesktopConfig(
  existing: string | undefined,
  name: string,
  entry: ServerEntry,
): { text: string; replaced: boolean } {
  let config: Record<string, unknown> = {};
  if (existing !== undefined && existing.trim() !== "") {
    const parsed: unknown = JSON.parse(existing);
    if (!isObject(parsed))
      throw new Error("The Claude Desktop settings file is not a JSON object.");
    config = parsed;
  }
  const servers = config.mcpServers ?? {};
  if (!isObject(servers))
    throw new Error("mcpServers in the Claude Desktop settings is not an object.");
  const replaced = name in servers;
  // Claude Desktop entries have no "type" field; stdio is implied by "command".
  const { command, args, env } = entry;
  config.mcpServers = { ...servers, [name]: { command, args, env } };
  return { text: `${JSON.stringify(config, null, 2)}\n`, replaced };
}

/** Arguments for `claude`, which adds the server for this user in every project. */
export function claudeCodeArgs(name: string, entry: ServerEntry): string[] {
  return ["mcp", "add-json", "--scope", "user", name, JSON.stringify(entry)];
}

/**
 * The same install as a `claude mcp add` command a student can paste, for when
 * `claude` can't be run from here. Syntax from https://code.claude.com/docs/en/mcp
 */
export function claudeCodeAddCommand(name: string, entry: ServerEntry): string {
  const env = Object.entries(entry.env).flatMap(([key, value]) => ["--env", `${key}=${value}`]);
  return [
    "claude",
    "mcp",
    "add",
    "--scope",
    "user",
    ...env,
    "--transport",
    "stdio",
    name,
    "--",
    entry.command,
    ...entry.args,
  ]
    .map(quoteArg)
    .join(" ");
}

/** Double-quotes an argument that has spaces or quotes, for pasting into a shell. */
function quoteArg(arg: string): string {
  return /^[\w@%+=:,./\\-]+$/.test(arg) ? arg : `"${arg.replace(/(["$`])/g, "\\$1")}"`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
