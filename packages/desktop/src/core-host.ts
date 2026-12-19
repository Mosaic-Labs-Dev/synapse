// The core process: an Electron utility process started by main.ts, never run
// directly. What it does is in core-service.ts.

import { serveCore, WITH_MODEL_FLAG } from "./core-service.js";

await serveCore(process.parentPort, { withModel: process.argv.includes(WITH_MODEL_FLAG) });
