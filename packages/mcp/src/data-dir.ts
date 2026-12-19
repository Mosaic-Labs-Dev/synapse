import { mkdirSync } from "node:fs";
import { localDatabasePath, localDataDirectory } from "@vanilla/core";

export const dataDir = localDataDirectory();
mkdirSync(dataDir, { recursive: true });
export const databasePath = localDatabasePath(dataDir);
