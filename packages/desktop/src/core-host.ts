// The core process: runs the shared web app (and through it @vanilla/core and
// the SQLite store) in an Electron utility process, answering the window's
// page requests that main.ts forwards. Started by main.ts; not run directly.

import { createLocalApp } from "@vanilla/web/local-app";
import { serveMessage } from "./bridge.js";

// The model loop and the saved key come later (#126, #127); until then the
// app runs without LLM features, as the web app does without a key.
const app = await createLocalApp({ llm: null });

const port = process.parentPort;
port.on("message", (event) => {
  void serveMessage(app.fetch, event.data).then((reply) => {
    if (reply) port.postMessage(reply);
  });
});
