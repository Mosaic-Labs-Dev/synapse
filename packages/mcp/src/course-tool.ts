// Builds the learner's course from a local folder inside the chat (ADR-0144).
// The server reads the files; the chat model answers each extraction request.

import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import type { DatabaseSync } from "node:sqlite";
import {
  buildCoursePass,
  CourseBuildReplies,
  CourseInputError,
  initialCourse,
  TutorLog,
  type Tunables,
  type UploadedDocument,
} from "@synapse/core";
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";

async function readFolder(folder: string): Promise<UploadedDocument[]> {
  // Directory order is stable for an unchanged folder, which keeps each
  // request, and so each stored reply, the same from one pass to the next.
  const names = (await readdir(folder)).filter((n) => !n.startsWith("."));
  const docs: UploadedDocument[] = [];
  for (const name of names) {
    const ext = extname(name).toLowerCase();
    if (ext === ".pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(await readFile(join(folder, name))));
      const { text } = await extractText(pdf, { mergePages: false });
      docs.push({ name, pages: text });
    } else if (ext === ".txt") {
      docs.push({ name, pages: (await readFile(join(folder, name), "utf8")).split("\f") });
    }
  }
  return docs;
}

export const COURSE_INSTRUCTIONS =
  "To build the learner's course, call build_course with the folder of their lecture PDFs, syllabus and past papers. " +
  "It returns model requests: answer each one exactly as its system text asks (usually only JSON), " +
  "then call build_course again with the same folder and your replies. Repeat until it says the course is built. " +
  "Do not show the requests to the learner; tell them briefly that the course is being built.";

export function registerCourseTool(
  server: McpServer,
  db: DatabaseSync,
  dataDir: string,
  tunables: Tunables,
): void {
  server.registerTool(
    "build_course",
    {
      title: "Build the course from a folder",
      description:
        "Build the learner's course map from a folder of lecture PDFs (and optionally a syllabus and past papers) " +
        "on this computer. Returns model requests to answer; call again with replies until the course is built.",
      inputSchema: z.object({
        folder: z
          .string()
          .regex(/\S/)
          .describe("Absolute path of the folder holding the course files"),
        replies: z
          .array(
            z.object({
              id: z.string().regex(/^[0-9a-f]{32}$/u),
              text: z.string().describe("Your full reply to that request"),
            }),
          )
          .optional()
          .describe("Your replies to the requests from the last call"),
      }),
    },
    async ({ folder, replies }) => {
      const store = new CourseBuildReplies(db, new TutorLog(db).localLearner());
      for (const r of replies ?? []) store.put(r.id, r.text);
      const writer = initialCourse(dataDir, "dev");
      const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
      try {
        await writer.checkAvailable();
        const documents = await readFolder(folder);
        if (!documents.length) return text("No PDF or text files were found in that folder.");
        const pass = await buildCoursePass(documents, store, writer.save, { tunables });
        if (pass.status === "built")
          return text(
            `The course is built: ${pass.items} topics and ${pass.edges} prerequisite links. ` +
              "The learner can start revising with study_next.",
          );
        return {
          content: [
            {
              type: "text" as const,
              text:
                `${pass.answered} requests answered so far. Answer these and call build_course again ` +
                "with the same folder and your replies:\n\n" +
                pass.pending
                  .map(
                    (p) =>
                      `### Request ${p.id}\n[system]\n${p.request.system ?? ""}\n` +
                      p.request.messages.map((m) => `[${m.role}]\n${m.content}`).join("\n"),
                  )
                  .join("\n\n"),
            },
          ],
          structuredContent: { answered: pass.answered, pending: pass.pending },
        };
      } catch (error) {
        if (error instanceof CourseInputError) return text(error.message);
        throw error;
      }
    },
  );
}
