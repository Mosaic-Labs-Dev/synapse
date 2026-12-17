// The study loop in chat (ADR-0143): one call per question. Claude writes the
// question from the brief, the learner answers in the chat box, Claude marks
// it, and the next call saves that mark (or a skip) and returns the next brief.

import type { McpServer } from "@modelcontextprotocol/server";
import type { DatabaseSync } from "node:sqlite";
import { openChatStudy, PracticeConflict, type Store, type Tunables } from "@synapse/core";
import { z } from "zod";

/** The course is the one the local web app or extraction CLI saved. */
const COURSE_STUDENT_ID = "dev";

const fraction = z.number().min(0).max(1);

export const STUDY_INSTRUCTIONS =
  "When the learner wants to revise or study their course, use study_next. " +
  "It returns a brief: a topic and a passage from their materials. Write ONE short question that tests " +
  "only that topic, show it, and keep the passage and your model answer to yourself. " +
  "When they answer (typed, voice or photo), mark it against the passage, give one or two sentences of " +
  "feedback, then call study_next with `previous` holding the question, their answer, your score and " +
  "feedback. If they skip or ask for a different question, call study_next with `skipped: true`. " +
  "Explaining, chatting and teach-me requests are fine between questions; the brief waits.";

export function registerStudyTool(
  server: McpServer,
  db: DatabaseSync,
  store: Store,
  tunables: Tunables,
): void {
  server.registerTool(
    "study_next",
    {
      title: "Next revision question",
      description:
        "Revise the learner's own course. Saves the mark for the last question (or that it was skipped), " +
        "updates what Vanilla knows about the learner and returns the next topic to ask about, chosen for " +
        "the most exam marks per minute. Call with no arguments to start or to see the waiting topic.",
      inputSchema: z.object({
        previous: z
          .object({
            question: z.string().regex(/\S/).describe("The question exactly as you showed it"),
            answer: z
              .string()
              .regex(/\S/)
              .describe("The learner's answer as given; for a photo, what they wrote"),
            score: fraction.describe("Share of the marks earned, 0 to 1"),
            markingConfidence: fraction.describe("How sure you are of the mark, 0 to 1"),
            feedback: z.string().describe("The feedback you gave, in one or two sentences"),
          })
          .optional()
          .describe("Your mark for the learner's answer to the last question"),
        skipped: z
          .boolean()
          .optional()
          .describe("True if the learner skipped the last question without answering"),
      }),
    },
    async ({ previous, skipped }) => {
      const study = await openChatStudy(db, tunables, () => store.load(COURSE_STUDENT_ID));
      let brief;
      try {
        brief = await study.next(
          previous ? { marked: previous } : skipped ? { skipped: true } : undefined,
        );
      } catch (error) {
        if (!(error instanceof PracticeConflict)) throw error;
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: "No question is waiting. Call study_next with no arguments to get the current topic.",
            },
          ],
        };
      }
      if ("noCourse" in brief) {
        return {
          content: [
            {
              type: "text" as const,
              text: "No course is loaded yet. The learner needs to build their course in the Vanilla web app first.",
            },
          ],
        };
      }
      if (brief.done) {
        return { content: [{ type: "text" as const, text: "Nothing is left to ask right now." }] };
      }
      return {
        content: [
          {
            type: "text" as const,
            text:
              `Topic: ${brief.topic}${brief.subtopic ? ` (${brief.subtopic})` : ""}\n` +
              `From ${brief.fileName}, p. ${brief.pages.join(", ")}:\n"${brief.sourceQuote}"\n\n` +
              "Write one question on this topic and show only the question.",
          },
        ],
        structuredContent: brief,
      };
    },
  );
}
