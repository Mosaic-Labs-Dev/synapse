import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  vanillaDatabasePath,
  vanillaDatabaseSelection,
  vanillaEnvironment,
} from "../src/compatibility.js";

describe("environment compatibility", () => {
  it.each([
    ["VANILLA_DATA_DIR", "SYNAPSE_DATA_DIR"],
    ["VANILLA_DB_PATH", "SYNAPSE_DB_PATH"],
  ] as const)("treats blank %s as unset and preserves spaces in paths", (key, oldKey) => {
    const env = { [oldKey]: " legacy path ", OTHER: "untouched" };
    expect(vanillaEnvironment(env)).toEqual({ [key]: " legacy path " });
    expect(env).not.toHaveProperty(key);
    expect(vanillaEnvironment({ ...env, [key]: " new path " })[key]).toBe(" new path ");
    for (const blank of ["", " \t "]) {
      expect(vanillaEnvironment({ ...env, [key]: blank })[key]).toBe(" legacy path ");
      expect(vanillaEnvironment({ [oldKey]: blank })).toStrictEqual({});
      expect(vanillaEnvironment({ [oldKey]: blank, [key]: blank })).toStrictEqual({});
    }
  });

  it.each([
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
  it.each([
    { files: [], selected: "vanilla.db", both: false },
    { files: ["vanilla.db"], selected: "vanilla.db", both: false },
    { files: ["synapse.db"], selected: "synapse.db", both: false },
    { files: ["synapse.db", "vanilla.db"], selected: "vanilla.db", both: true },
  ])("selects $selected with $files on disk", ({ files, selected, both }) => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-compatibility-"));
    try {
      for (const name of files) writeFileSync(join(dir, name), name);
      const path = join(dir, selected);
      for (const explicit of [undefined, "", " \t "]) {
        expect(vanillaDatabaseSelection(dir, explicit)).toEqual({ path, both });
        expect(vanillaDatabasePath(dir, explicit)).toBe(path);
      }
      const legacy = join(dir, "synapse.db");
      expect(vanillaDatabaseSelection(dir, legacy)).toEqual({ path: legacy, both: false });
      expect(vanillaDatabasePath(dir, ":memory:")).toBe(":memory:");
      expect(readdirSync(dir).sort()).toEqual(files);
      for (const name of files) expect(readFileSync(join(dir, name), "utf8")).toBe(name);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("propagates lookup failures unless an explicit path bypasses lookup", () => {
    const file = import.meta.filename;
    expect(() => vanillaDatabasePath(file)).toThrow();
    expect(() => vanillaDatabaseSelection(file, " ")).toThrow();
    expect(vanillaDatabaseSelection(file, " chosen.db ")).toEqual({
      path: " chosen.db ",
      both: false,
    });
  });
});
