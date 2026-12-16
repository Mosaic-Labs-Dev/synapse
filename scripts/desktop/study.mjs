import process from "node:process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { URL } from "node:url";
import { start } from "./service.mjs";
import { StorageError } from "./storage.mjs";

process.parentPort.once("message", async ({ data }) => {
  try {
    const config = parseEnv(readFileSync(new URL("../../.env", import.meta.url), "utf8"));
    await start(data, config);
  } catch (error) {
    if (error instanceof StorageError)
      process.parentPort.postMessage({ storageError: error.message });
    else process.exit(1);
  }
});
