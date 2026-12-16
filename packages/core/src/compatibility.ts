import { lstatSync } from "node:fs";
import { join } from "node:path";

/** Read the four pre-rename settings without changing the caller's environment. */
export function vanillaEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = {};
  for (const setting of ["DATA_DIR", "DB_PATH", "LLM_PROVIDER", "MODEL"]) {
    const key = `VANILLA_${setting}`;
    const value = env[key] ?? env[`SYNAPSE_${setting}`];
    if (value !== undefined) result[key] = value;
  }
  return result;
}

/** Select a database path without creating, copying or moving either database. */
export function vanillaDatabasePath(dataDir: string, explicit?: string): string {
  if (explicit) return explicit;
  const current = join(dataDir, "vanilla.db");
  // Only a missing entry permits fallback. Propagate access errors instead
  // of silently opening another database and hiding a learner's history.
  if (lstatSync(current, { throwIfNoEntry: false })) return current;
  const legacy = join(dataDir, "synapse.db");
  return lstatSync(legacy, { throwIfNoEntry: false }) ? legacy : current;
}
