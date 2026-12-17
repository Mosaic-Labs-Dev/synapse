import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  claudeCodeArgs,
  desktopConfigPath,
  mergeDesktopConfig,
  PACKAGE_DIR,
  serverEntry,
} from "../src/install.js";

const entry = serverEntry({ node: "/usr/bin/node", packageDir: "/repo/packages/mcp" });

describe("serverEntry", () => {
  it("starts the built server on stdio with absolute paths", () => {
    expect(entry).toEqual({
      type: "stdio",
      command: "/usr/bin/node",
      args: [join("/repo/packages/mcp", "dist", "main.js"), "--stdio"],
      env: { VANILLA_DATA_DIR: join("/repo", ".data") },
    });
  });

  it("resolves a relative data folder", () => {
    const e = serverEntry({ packageDir: "/p", dataDir: "data" });
    expect(e.env.VANILLA_DATA_DIR).toBe(join(process.cwd(), "data"));
  });
});

describe("desktopConfigPath", () => {
  it("uses the documented macOS and Windows paths", () => {
    expect(desktopConfigPath("darwin", "/Users/s", undefined)).toBe(
      join("/Users/s", "Library", "Application Support", "Claude", "claude_desktop_config.json"),
    );
    expect(desktopConfigPath("win32", "C:/Users/s", "C:/Users/s/AppData/Roaming")).toBe(
      join("C:/Users/s/AppData/Roaming", "Claude", "claude_desktop_config.json"),
    );
  });

  it("refuses platforms Claude Desktop doesn't run on", () => {
    expect(() => desktopConfigPath("freebsd", "/home/s", undefined)).toThrow(/--config/);
    expect(() => desktopConfigPath("win32", "C:/Users/s", undefined)).toThrow(/APPDATA/);
  });
});

describe("mergeDesktopConfig", () => {
  it("creates the file when there is none", () => {
    const { text, replaced } = mergeDesktopConfig(undefined, "vanilla", entry);
    expect(replaced).toBe(false);
    expect(JSON.parse(text)).toEqual({
      mcpServers: {
        vanilla: { command: entry.command, args: entry.args, env: entry.env },
      },
    });
  });

  it("keeps other settings and servers, and replaces its own entry", () => {
    const existing = JSON.stringify({
      globalShortcut: "Ctrl+Space",
      mcpServers: { other: { command: "x" }, vanilla: { command: "old" } },
    });
    const { text, replaced } = mergeDesktopConfig(existing, "vanilla", entry);
    const config = JSON.parse(text);
    expect(replaced).toBe(true);
    expect(config.globalShortcut).toBe("Ctrl+Space");
    expect(config.mcpServers.other).toEqual({ command: "x" });
    expect(config.mcpServers.vanilla.command).toBe(entry.command);
  });

  it("refuses a file it can't read safely", () => {
    expect(() => mergeDesktopConfig("{ not json", "vanilla", entry)).toThrow();
    expect(() => mergeDesktopConfig("[]", "vanilla", entry)).toThrow(/JSON object/);
    expect(() => mergeDesktopConfig('{"mcpServers":[]}', "vanilla", entry)).toThrow(/mcpServers/);
  });
});

describe("claudeCodeArgs", () => {
  it("adds the server for this user in every project", () => {
    const args = claudeCodeArgs("vanilla", entry);
    expect(args.slice(0, 5)).toEqual(["mcp", "add-json", "--scope", "user", "vanilla"]);
    expect(JSON.parse(args[5]!)).toEqual(entry);
  });
});

/** Sends JSON-RPC lines to a stdio server and returns the reply with the given id. */
function listToolsOverStdio(command: string, args: string[], env: NodeJS.ProcessEnv) {
  return new Promise<string[]>((resolvePromise, reject) => {
    const child = spawn(command, args, { env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`No tools/list reply. stderr: ${err}`));
    }, 20_000);
    child.stderr.on("data", (d: Buffer) => (err += d.toString()));
    child.stdout.on("data", (d: Buffer) => {
      out += d.toString();
      for (const line of out.split("\n")) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line) as { id?: number; result?: { tools?: { name: string }[] } };
        if (msg.id === 2 && msg.result?.tools) {
          clearTimeout(timer);
          child.kill();
          resolvePromise(msg.result.tools.map((t) => t.name));
        }
      }
    });
    const send = (m: object) => child.stdin.write(`${JSON.stringify(m)}\n`);
    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "install-test", version: "0" },
      },
    });
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  });
}

describe("the installed command", () => {
  it("serves the Vanilla tools over stdio from an empty data folder", async () => {
    // Same arguments as the installed entry, run from source so the test needs no build.
    const dataDir = mkdtempSync(join(tmpdir(), "vanilla-install-"));
    const tools = await listToolsOverStdio(
      process.execPath,
      [
        "--import",
        "tsx",
        "--conditions=development",
        join(PACKAGE_DIR, "src", "main.ts"),
        "--stdio",
      ],
      { ...process.env, VANILLA_DATA_DIR: dataDir },
    );
    expect(tools).toContain("vanilla_status");
  }, 30_000);
});

it("locates the Linux desktop settings", () => {
  expect(desktopConfigPath("linux", "/home/s", undefined)).toBe(
    join("/home/s", ".config", "Claude", "claude_desktop_config.json"),
  );
});

it("keeps the original desktop settings and permissions across installs", () => {
  const dir = mkdtempSync(join(tmpdir(), "vanilla-settings-"));
  const path = join(dir, "settings.json");
  const original = '{"theme":"dark"}';
  writeFileSync(path, original, { mode: 0o600 });
  const install = () =>
    execFileSync(process.execPath, [
      "--import",
      "tsx",
      join(PACKAGE_DIR, "src", "install-main.ts"),
      "--client",
      "claude-desktop",
      "--config",
      path,
    ]);
  install();
  install();
  expect(readFileSync(path + ".bak", "utf8")).toBe(original);
  expect(statSync(path + ".bak").mode).toBe(statSync(path).mode);
  expect(JSON.parse(readFileSync(path, "utf8")).mcpServers.vanilla).toBeDefined();
});
