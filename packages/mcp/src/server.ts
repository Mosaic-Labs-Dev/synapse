// Builds the Synapse MCP server: the tools and the widget, on top of core.
// Transports (HTTP and stdio) are wired up in main.ts.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { loadOrCreate, type Store, type Tunables } from "@synapse/core";
import { registerTutorTools, TUTOR_INSTRUCTIONS } from "./tutor-tools.js";

/** What every request's server needs. Created once in main.ts and shared. */
export interface Deps {
  store: Store;
  tunables: Tunables;
}

const WIDGET_URI = "ui://synapse/app.html";
const WIDGET_PATH = fileURLToPath(new URL("../widget/app.html", import.meta.url));

// TODO(#12): identify the student from the client's sign-in instead of
// using one local student for everyone.
const LOCAL_STUDENT_ID = "local";

export function createServer({ store, tunables }: Deps): McpServer {
  const server = new McpServer(
    { name: "synapse", version: "0.0.0" },
    { instructions: TUTOR_INSTRUCTIONS },
  );

  registerTutorTools(server, store, LOCAL_STUDENT_ID, WIDGET_URI);

  // A stub tool that shows the widget and reports what is stored, so we can
  // check the whole path from the chat client to core and back.
  registerAppTool(
    server,
    "synapse_status",
    {
      title: "Synapse status",
      description:
        "Shows the Synapse study app and reports how many map items, queued questions " +
        "and tunables the server holds for the student.",
      _meta: { ui: { resourceUri: WIDGET_URI } },
    },
    async () => {
      const data = await loadOrCreate(store, LOCAL_STUDENT_ID);
      const status = {
        items: data.map.items.length,
        edges: data.map.edges.length,
        queuedQuestions: data.queue.length,
        tunables: tunables.ids().length,
      };
      return {
        content: [{ type: "text", text: JSON.stringify(status) }],
        structuredContent: status,
      };
    },
  );

  // The widget's HTML. A placeholder for now; the real app UI is roadmap task 21.
  registerAppResource(
    server,
    "Synapse app",
    WIDGET_URI,
    { description: "The Synapse study app" },
    async () => ({
      contents: [
        {
          uri: WIDGET_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readFile(WIDGET_PATH, "utf8"),
        },
      ],
    }),
  );

  return server;
}
