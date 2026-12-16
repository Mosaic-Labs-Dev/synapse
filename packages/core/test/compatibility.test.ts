import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { vanillaDatabasePath, vanillaEnvironment } from "../src/compatibility.js";

describe("environment compatibility", () => {
  it.each([
    ["VANILLA_DATA_DIR", "SYNAPSE_DATA_DIR"],
    ["VANILLA_DB_PATH", "SYNAPSE_DB_PATH"],
    ["VANILLA_LLM_PROVIDER", "SYNAPSE_LLM_PROVIDER"],
    ["VANILLA_MODEL", "SYNAPSE_MODEL"],
  ] as const)("uses the legacy value only when %s is unset", (key, oldKey) => {
    const env = { [oldKey]: "legacy", OTHER: "untouched" };
    expect(vanillaEnvironment(env)).toEqual({ [key]: "legacy" });
    expect(env).not.toHaveProperty(key);
    expect(vanillaEnvironment({ ...env, [key]: "new" })[key]).toBe("new");
    expect(vanillaEnvironment({ ...env, [key]: "" })[key]).toBe("");
    expect(vanillaEnvironment({ [oldKey]: "" })[key]).toBe("");
  });

  it("omits unrelated values and absent settings", () => {
    const env = { SYNAPSE_OTHER: "unchanged" };
    const result = vanillaEnvironment(env);
    expect(result).toStrictEqual({});
    expect(result).not.toBe(env);
  });
});

describe("database compatibility", () => {
  it("defaults to the new name and reuses the old file only when it stands alone", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-compatibility-"));
    try {
      const current = join(dir, "vanilla.db");
      const legacy = join(dir, "synapse.db");
      expect(vanillaDatabasePath(dir)).toBe(current);
      expect(readdirSync(dir)).toEqual([]);
      writeFileSync(legacy, "history");
      expect(vanillaDatabasePath(dir)).toBe(legacy);
      expect(vanillaDatabasePath(dir, "")).toBe(legacy);
      expect(vanillaDatabasePath(dir, ":memory:")).toBe(":memory:");
      expect(readdirSync(dir)).toEqual(["synapse.db"]);
      writeFileSync(current, "current");
      expect(vanillaDatabasePath(dir)).toBe(current);
      expect(vanillaDatabasePath(dir, legacy)).toBe(legacy);
      expect(readFileSync(legacy, "utf8")).toBe("history");
      expect(readFileSync(current, "utf8")).toBe("current");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("propagates lookup failures unless an explicit path bypasses lookup", () => {
    const file = import.meta.filename;
    expect(() => vanillaDatabasePath(file)).toThrow();
    expect(vanillaDatabasePath(file, "chosen.db")).toBe("chosen.db");
  });
});
