// Builds the Synapse MCP server: its tools, on top of core.
// Transports (HTTP and stdio) are wired up in main.ts.
//
// There is no screen yet: a teammate is designing it. Until then the tools
// return text only, and the student answers in the chat box.

import { McpServer } from "@modelcontextprotocol/server";
import { loadOrCreate, type Store, type Tunables, type TutorLog } from "@synapse/core";
import { statusSummary } from "@synapse/ui";
import { inlineTokenCss } from "@synapse/ui/inline";
import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import { COURSE_INSTRUCTIONS, registerCourseTool } from "./course-tool.js";
import { registerStudyTool, STUDY_INSTRUCTIONS } from "./study-tool.js";
import { registerTutorTools, TUTOR_INSTRUCTIONS } from "./tutor-tools.js";

/** What every request's server needs. Created once in main.ts and shared. */
export interface Deps {
  store: Store;
  tunables: Tunables;
  /** Questions, answers and notes, in the SQLite store (ADR-0069). */
  tutorLog: TutorLog;
  /** The same SQLite file, for the study loop. Without it, study_next is not offered. */
  db?: DatabaseSync;
  /** Where a course built in chat is saved. Without it, build_course is not offered. */
  dataDir?: string;
}

// TODO(#12): identify the student from the client's sign-in instead of
// using one local student for everyone.
const LOCAL_STUDENT_ID = "local";

export function createServer({ store, tunables, tutorLog, db, dataDir }: Deps): McpServer {
  const server = new McpServer(
    { name: "synapse", version: "0.0.0" },
    {
      instructions: [
        db ? STUDY_INSTRUCTIONS : "",
        db && dataDir ? COURSE_INSTRUCTIONS : "",
        TUTOR_INSTRUCTIONS,
      ]
        .filter(Boolean)
        .join(" "),
    },
  );
  if (db) registerStudyTool(server, db, store, tunables);
  if (db && dataDir) registerCourseTool(server, db, dataDir, tunables);

  registerTutorTools(server, tutorLog, tutorLog.localLearner());

  // Static CSS only. Tool responses stay text-only until the widget in #129.
  server.registerResource(
    "design-tokens",
    "synapse://ui/tokens.css",
    { mimeType: "text/css", description: "Shared Synapse styles with embedded fonts and grain." },
    (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/css", text: inlineTokenCss() }] }),
  );

  // Reports what the server holds, to check the path from the chat to core and back.
  server.registerTool(
    "synapse_status",
    {
      title: "Synapse status",
      description:
        "Reports how many map items, queued questions and tunables the server holds for the student.",
      inputSchema: z.object({}),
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
        content: [
          // Keep the serialized result first for clients that read JSON from text.
          { type: "text", text: JSON.stringify(status) },
          { type: "text", text: statusSummary(status) },
        ],
        structuredContent: status,
      };
    },
  );

  return server;
}
