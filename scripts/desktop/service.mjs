import process from "node:process";
import { serve } from "@hono/node-server";
import { JsonFileStore, loadTunables, openDatabase } from "@synapse/core";
import { createApp } from "../../packages/web/dist/app.js";
import { llmFromEnv } from "../../packages/web/dist/llm-provider.js";
import { localUpload } from "../../packages/web/dist/upload.js";
import { desktopStorage } from "./storage.mjs";

export async function start({ secret, userData }, env, web = process.cwd()) {
  if (!secret) throw new Error("Missing local configuration.");
  const { llm } = llmFromEnv(env);
  if (!llm) throw new Error("Configure a provider.");
  const { dir, path, legacy } = desktopStorage(env, web, userData);
  // localUpload reads the database path from this utility process's env.
  process.env.SYNAPSE_DB_PATH = path;
  let db;
  const study = createApp({
    llm,
    store: new JsonFileStore(dir),
    upload: localUpload(dir),
    practiceDb: () => (db ??= openDatabase(path)),
    tunables: await loadTunables(),
  });
  const server = serve(
    {
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        if (request.headers.get("X-Vanilla-Instance") !== secret)
          return new globalThis.Response(null, { status: 403 });
        return study.fetch(request);
      },
    },
    ({ port }) => process.parentPort.postMessage({ port, legacy }),
  );
  server.once("error", () => process.exit(1));
}
