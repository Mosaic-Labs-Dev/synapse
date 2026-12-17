import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Resolve relative data directories identically in the server and key issuer.
const root = fileURLToPath(new URL("../../../", import.meta.url));
export const dataDir = resolve(root, process.env.VANILLA_DATA_DIR?.trim() || ".data");
mkdirSync(dataDir, { recursive: true });
export const databasePath = process.env.VANILLA_DB_PATH?.trim() || join(dataDir, "vanilla.db");
