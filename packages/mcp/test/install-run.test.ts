// The installer run against empty temp folders, standing in for a clean machine.
// Nothing here reads or writes the real home folder or runs the real `claude`.

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  claudeCodeAddCommand,
  desktopConfigPath,
  PACKAGE_DIR,
  serverEntry,
} from "../src/install.js";
import { runInstall, type InstallEnvironment, type InstallOptions } from "../src/install-run.js";
import { listToolsOverStdio } from "./stdio-client.js";

/** An empty home folder and a fake package folder with a built server file. */
function cleanMachine(platform: NodeJS.Platform) {
  const root = mkdtempSync(join(tmpdir(), "vanilla-clean-"));
  const home = join(root, "home");
  const packageDir = join(root, "repo", "packages", "mcp");
  mkdirSync(home);
  mkdirSync(join(packageDir, "dist"), { recursive: true });
  writeFileSync(join(packageDir, "dist", "main.js"), "");
  const out: string[] = [];
  const err: string[] = [];
  const claudeCalls: string[][] = [];
  const env: InstallEnvironment = {
    platform,
    home,
    appData: platform === "win32" ? join(home, "AppData", "Roaming") : undefined,
    node: "/usr/bin/node",
    packageDir,
    runClaude: (args) => void claudeCalls.push(args),
    log: (line) => void out.push(line),
    error: (line) => void err.push(line),
  };
  return { root, home, packageDir, env, out, err, claudeCalls };
}

const desktop: InstallOptions = { client: "claude-desktop", name: "vanilla", dryRun: false };
const code: InstallOptions = { client: "claude-code", name: "vanilla", dryRun: false };

describe("runInstall for Claude Desktop on a clean machine", () => {
  for (const platform of ["darwin", "win32", "linux"] as const) {
    it(`creates the settings file from nothing on ${platform}`, () => {
      const m = cleanMachine(platform);
      expect(runInstall(desktop, m.env)).toBe(0);
      const path = desktopConfigPath(platform, m.home, m.env.appData);
      expect(path.startsWith(m.home)).toBe(true);
      const config = JSON.parse(readFileSync(path, "utf8"));
      const entry = serverEntry({ node: "/usr/bin/node", packageDir: m.packageDir });
      expect(config).toEqual({
        mcpServers: {
          vanilla: { command: entry.command, args: entry.args, env: entry.env },
        },
      });
      expect(existsSync(path + ".bak")).toBe(false);
      expect(m.out.join("\n")).toMatch(/Added "vanilla"/);
      expect(m.claudeCalls).toEqual([]);
    });
  }

  it("keeps other servers already in the settings file", () => {
    const m = cleanMachine("darwin");
    const path = desktopConfigPath("darwin", m.home, undefined);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, JSON.stringify({ mcpServers: { other: { command: "x", args: [] } } }));
    expect(runInstall(desktop, m.env)).toBe(0);
    const config = JSON.parse(readFileSync(path, "utf8"));
    expect(Object.keys(config.mcpServers).sort()).toEqual(["other", "vanilla"]);
    expect(config.mcpServers.other).toEqual({ command: "x", args: [] });
  });

  it("writes nothing on a dry run", () => {
    const m = cleanMachine("darwin");
    expect(runInstall({ ...desktop, dryRun: true }, m.env)).toBe(0);
    expect(existsSync(desktopConfigPath("darwin", m.home, undefined))).toBe(false);
    expect(m.out.join("\n")).toMatch(/Would write/);
  });

  it("stops before writing when the server is not built", () => {
    const m = cleanMachine("darwin");
    const env = { ...m.env, packageDir: join(m.root, "unbuilt") };
    expect(runInstall(desktop, env)).toBe(1);
    expect(m.err.join("\n")).toMatch(/npm run build/);
    expect(existsSync(desktopConfigPath("darwin", m.home, undefined))).toBe(false);
  });

  it("leaves a settings file it can't read untouched", () => {
    const m = cleanMachine("darwin");
    const path = desktopConfigPath("darwin", m.home, undefined);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, "{ not json");
    expect(runInstall(desktop, m.env)).toBe(1);
    expect(readFileSync(path, "utf8")).toBe("{ not json");
  });
});

describe("runInstall for Claude Code", () => {
  it("runs `claude mcp add-json` for this user", () => {
    const m = cleanMachine("linux");
    expect(runInstall(code, m.env)).toBe(0);
    expect(m.claudeCalls).toHaveLength(1);
    expect(m.claudeCalls[0]!.slice(0, 5)).toEqual([
      "mcp",
      "add-json",
      "--scope",
      "user",
      "vanilla",
    ]);
    expect(readdirSync(m.home)).toEqual([]);
  });

  it("prints the command on a dry run and runs nothing", () => {
    const m = cleanMachine("linux");
    expect(runInstall({ ...code, dryRun: true }, m.env)).toBe(0);
    expect(m.claudeCalls).toEqual([]);
    expect(m.out[0]).toMatch(/^claude mcp add --scope user --env VANILLA_DATA_DIR=/);
  });

  it("prints the command to run by hand when `claude` is not installed", () => {
    const m = cleanMachine("linux");
    const env = {
      ...m.env,
      runClaude: () => {
        throw Object.assign(new Error("spawn claude ENOENT"), { code: "ENOENT" });
      },
    };
    expect(runInstall(code, env)).toBe(1);
    expect(m.err[0]).toMatch(/not found/);
    expect(m.err[1]).toMatch(/^claude mcp add /);
  });
});

describe("claudeCodeAddCommand", () => {
  it("follows the documented `claude mcp add` form", () => {
    const entry = serverEntry({ node: "/usr/bin/node", packageDir: "/repo/packages/mcp" });
    expect(claudeCodeAddCommand("vanilla", entry)).toBe(
      [
        "claude mcp add --scope user",
        `--env VANILLA_DATA_DIR=${join("/repo", ".data")}`,
        "--transport stdio vanilla --",
        `/usr/bin/node ${join("/repo/packages/mcp", "dist", "main.js")} --stdio`,
      ].join(" "),
    );
  });

  it("quotes paths with spaces", () => {
    const entry = serverEntry({ node: "/Program Files/node", packageDir: "/p" });
    expect(claudeCodeAddCommand("vanilla", entry)).toContain(` -- "/Program Files/node" `);
  });
});

describe("the install command on a clean machine", () => {
  // Runs the real command line with an empty home folder and no `claude` on
  // PATH. Uses the built server, which `npm run check` builds before testing.
  function cleanEnv() {
    const root = mkdtempSync(join(tmpdir(), "vanilla-clean-cli-"));
    const home = join(root, "home");
    const appData = join(home, "AppData", "Roaming");
    const emptyBin = join(root, "bin");
    mkdirSync(appData, { recursive: true });
    mkdirSync(emptyBin);
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      APPDATA: appData,
      PATH: emptyBin,
    };
    return { root, home, appData, env };
  }

  function install(env: NodeJS.ProcessEnv, ...args: string[]) {
    return spawnSync(
      process.execPath,
      ["--import", "tsx", join(PACKAGE_DIR, "src", "install-main.ts"), ...args],
      { env, encoding: "utf8" },
    );
  }

  it("adds the server to Claude Desktop, and the written entry starts and lists tools", async () => {
    const c = cleanEnv();
    const dataDir = join(c.root, "data");
    const result = install(c.env, "--client", "claude-desktop", "--data-dir", dataDir);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const path = desktopConfigPath(process.platform, c.home, c.appData);
    const server = JSON.parse(readFileSync(path, "utf8")).mcpServers.vanilla as {
      command: string;
      args: string[];
      env: Record<string, string>;
    };
    expect(server.env.VANILLA_DATA_DIR).toBe(dataDir);
    // Start it the way a desktop client would: only the entry's own environment
    // and an unrelated working folder.
    const tools = await listToolsOverStdio(server.command, server.args, server.env, c.root);
    expect(tools).toContain("vanilla_status");
  }, 30_000);

  it("prints the Claude Code command when `claude` is not installed", () => {
    const c = cleanEnv();
    const result = install(c.env, "--client", "claude-code");
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/`claude` command was not found/);
    expect(result.stderr).toMatch(/claude mcp add --scope user/);
  });

  it("rejects an unknown client", () => {
    const result = install(cleanEnv().env, "--client", "cursor");
    expect(result.status).toBe(2);
  });
});
