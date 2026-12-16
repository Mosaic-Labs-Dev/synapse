import process from "node:process";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { JsonFileStore, loadTunables, openDatabase } from "@synapse/core";
import { createApp } from "../../packages/web/dist/app.js";
import { llmFromEnv } from "../../packages/web/dist/llm-provider.js";
import { localUpload } from "../../packages/web/dist/upload.js";

export async function start(secret, env) {
  if (!secret || env.SYNAPSE_DATA_DIR === "") throw new Error("Missing local configuration.");
  const dir = env.SYNAPSE_DATA_DIR ?? ".data";
  const path = env.SYNAPSE_DB_PATH || join(dir, "synapse.db");
  if (env.SYNAPSE_DB_PATH) process.env.SYNAPSE_DB_PATH = path;
  const { llm } = llmFromEnv(env);
  if (!llm) throw new Error("Configure a provider.");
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
    ({ port }) => process.parentPort.postMessage(port),
  );
  server.once("error", () => process.exit(1));
}
