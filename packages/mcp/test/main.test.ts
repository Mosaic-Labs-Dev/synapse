import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const main = fileURLToPath(new URL("../src/main.ts", import.meta.url));

it.for([
  { selected: "custom.db", files: ["custom.db", "vanilla.db", "synapse.db"], warn: false },
  { selected: "synapse.db", files: ["synapse.db"], warn: false },
  { selected: "vanilla.db", files: ["vanilla.db", "synapse.db"], warn: true },
])("opens $selected through the MCP entry point", ({ selected, files, warn }, { task }) => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "vanilla-mcp-"));
  try {
    const dir = join(root, "existing");
    mkdirSync(dir);
    for (const file of files) writeFileSync(join(dir, file), "");

    // Isolate even a mistaken fallback to .data. EOF ends stdio without a listening socket.
    const result = spawnSync(
      process.execPath,
      ["--conditions=development", "--import", import.meta.resolve("tsx"), main, "--stdio"],
      {
        cwd: root,
        env: {
          TSX_DISABLE_CACHE: "1",
          SYNAPSE_DATA_DIR: dir,
          VANILLA_DATA_DIR: " ",
          VANILLA_DB_PATH: "",
          ...(selected === "custom.db" ? { SYNAPSE_DB_PATH: join(dir, selected) } : {}),
        },
        input: "",
        encoding: "utf8",
        timeout: task.timeout,
      },
    );
    expect(result.status, result.error?.message ?? result.stderr).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(JSON.stringify(join(dir, selected)));
    expect(result.stderr.includes("Both default database files exist")).toBe(warn);
    for (const file of files) expect(statSync(join(dir, file)).size > 0).toBe(file === selected);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
