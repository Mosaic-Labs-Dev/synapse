// Runs one install of the local Vanilla MCP server into a Claude client.
//
// Everything that touches the machine (platform, home folder, the `claude`
// command, output) is passed in, so tests can run it against a temp folder.
// install-main.ts wires in the real values.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  claudeCodeAddCommand,
  claudeCodeArgs,
  desktopConfigPath,
  mergeDesktopConfig,
  PACKAGE_DIR,
  serverEntry,
  type Client,
} from "./install.js";

export interface InstallOptions {
  client: Client;
  /** Server name in the client. */
  name: string;
  /** Where the server keeps the student's data; undefined for the default. */
  dataDir?: string;
  /** Claude Desktop settings file; undefined for the usual place. */
  config?: string;
  dryRun: boolean;
}

export interface InstallEnvironment {
  platform: NodeJS.Platform;
  home: string;
  /** %APPDATA% on Windows. */
  appData: string | undefined;
  /** Node binary the client should start. */
  node: string;
  packageDir?: string;
  /** Runs `claude` with these arguments. Throws if it fails or isn't installed. */
  runClaude: (args: string[]) => void;
  log: (line: string) => void;
  error: (line: string) => void;
}

/** Installs the server and returns the process exit code. */
export function runInstall(options: InstallOptions, env: InstallEnvironment): number {
  const entry = serverEntry({
    node: env.node,
    packageDir: env.packageDir ?? PACKAGE_DIR,
    dataDir: options.dataDir,
  });
  if (!existsSync(entry.args[0]!)) {
    env.error(`${entry.args[0]} is missing. Run \`npm run build\` first.`);
    return 1;
  }
  return options.client === "claude-code"
    ? installClaudeCode(options, entry, env)
    : installClaudeDesktop(options, entry, env);
}

function installClaudeCode(
  options: InstallOptions,
  entry: ReturnType<typeof serverEntry>,
  env: InstallEnvironment,
): number {
  const manual = claudeCodeAddCommand(options.name, entry);
  if (options.dryRun) {
    env.log(manual);
    return 0;
  }
  try {
    env.runClaude(claudeCodeArgs(options.name, entry));
  } catch (error) {
    const notFound = (error as NodeJS.ErrnoException).code === "ENOENT";
    env.error(
      notFound
        ? "The `claude` command was not found. Install Claude Code, or run this yourself:"
        : `${(error as Error).message}\nTo add it by hand, run:`,
    );
    env.error(manual);
    return 1;
  }
  env.log(`Added "${options.name}" to Claude Code for this user. Check with \`claude mcp list\`.`);
  return 0;
}

function installClaudeDesktop(
  options: InstallOptions,
  entry: ReturnType<typeof serverEntry>,
  env: InstallEnvironment,
): number {
  let path: string, existing: string | undefined, merged: ReturnType<typeof mergeDesktopConfig>;
  try {
    path = options.config ?? desktopConfigPath(env.platform, env.home, env.appData);
    existing = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    merged = mergeDesktopConfig(existing, options.name, entry);
  } catch (error) {
    env.error((error as Error).message);
    return 1;
  }
  const { text, replaced } = merged;
  if (options.dryRun) {
    env.log(`Would write ${path}:\n${text}`);
    return 0;
  }
  if (existing !== undefined) {
    // Keep the first settings file seen; later installs leave that backup alone.
    try {
      writeFileSync(path + ".bak", existing, { flag: "wx", mode: statSync(path).mode & 0o777 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  env.log(
    `${replaced ? "Replaced" : "Added"} "${options.name}" in ${path}` +
      (existing !== undefined ? ` (original backup at ${path}.bak)` : "") +
      ". Quit and reopen Claude Desktop to load it.",
  );
  return 0;
}
