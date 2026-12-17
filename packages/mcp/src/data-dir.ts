import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { vanillaDatabaseSelection, vanillaEnvironment } from "@vanilla/core/compatibility";

// Resolve relative data directories identically in the server and key issuer.
// Old SYNAPSE_* settings and an existing synapse.db still work (#466).
const env = vanillaEnvironment(process.env);
const root = fileURLToPath(new URL("../../../", import.meta.url));
export const dataDir = resolve(root, env.VANILLA_DATA_DIR || ".data");
mkdirSync(dataDir, { recursive: true });
const selection = vanillaDatabaseSelection(dataDir, env.VANILLA_DB_PATH);
export const databasePath = selection.path;
/** True when both vanilla.db and synapse.db exist and neither was chosen. */
export const bothDatabases = selection.both;
