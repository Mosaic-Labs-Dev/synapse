import { lstatSync } from "node:fs";
import { join } from "node:path";

// Whitespace alone is unset. Spaces in a real path belong to its name.
function nonBlankPath(value?: string): string | undefined {
  return value?.trim() ? value : undefined;
}

/** Read the four pre-rename settings without changing the caller's environment. */
export function vanillaEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = {};
  for (const setting of ["DATA_DIR", "DB_PATH", "LLM_PROVIDER", "MODEL"]) {
    const key = `VANILLA_${setting}`;
    const legacy = env[`SYNAPSE_${setting}`];
    const value =
      setting === "DATA_DIR" || setting === "DB_PATH"
        ? (nonBlankPath(env[key]) ?? nonBlankPath(legacy))
        : (env[key] ?? legacy);
    if (value !== undefined) result[key] = value;
  }
  return result;
}

/** Report competing defaults without creating, copying or moving either database. */
export function vanillaDatabaseSelection(
  dataDir: string,
  explicit?: string,
): { path: string; both: boolean } {
  const path = nonBlankPath(explicit);
  if (path !== undefined) return { path, both: false };
  const current = join(dataDir, "vanilla.db");
  const legacy = join(dataDir, "synapse.db");
  // Only a missing entry permits fallback. Propagate access errors instead
  // of silently opening another database and hiding a learner's history.
  const hasCurrent = Boolean(lstatSync(current, { throwIfNoEntry: false }));
  const hasLegacy = Boolean(lstatSync(legacy, { throwIfNoEntry: false }));
  return { path: !hasCurrent && hasLegacy ? legacy : current, both: hasCurrent && hasLegacy };
}

export function vanillaDatabasePath(dataDir: string, explicit?: string): string {
  return vanillaDatabaseSelection(dataDir, explicit).path;
}
