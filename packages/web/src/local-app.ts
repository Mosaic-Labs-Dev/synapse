// The web app wired to the student's local data directory.
//
// Shared by the development server (main.ts) and the desktop app's core
// process (@vanilla/desktop), so both serve the same screens from the same
// store without copying the wiring.

import {
  JsonFileStore,
  loadTunables,
  localDatabasePath,
  localDataDirectory,
  openDatabase,
  type LlmClient,
} from "@vanilla/core";
import type { Hono } from "hono";
import { createApp } from "./app.js";
import { localUpload } from "./upload.js";

export interface LocalAppOptions {
  /** Null runs the app without LLM features. */
  llm: LlmClient | null;
  /** Where the student's data lives. Defaults to the shared local data directory. */
  dir?: string;
}

export async function createLocalApp({
  llm,
  dir = localDataDirectory(),
}: LocalAppOptions): Promise<Hono> {
  let db: ReturnType<typeof openDatabase> | undefined;
  return createApp({
    practiceDb: () => (db ??= openDatabase(localDatabasePath(dir))),
    store: new JsonFileStore(dir),
    tunables: await loadTunables(),
    llm,
    upload: localUpload(dir),
  });
}
