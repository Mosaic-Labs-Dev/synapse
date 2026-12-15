// The tutor loop in chat: show one question, save the answer the student
// types (or says, or photographs) in the chat box, save a note, and read it
// all back in later chats. Taken from the tutor screen prototype's server
// (#52); its screen is left out, since the real one is being designed.

import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";
import { loadOrCreate, type Store } from "@synapse/core";
import { z } from "zod";

/** Sent to the chat model when it connects, so it uses these tools for quizzing. */
export const TUTOR_INSTRUCTIONS =
  "Synapse is the learner's tutor. Whenever the user asks to be quizzed, tested, revised or " +
  "tutored on any subject, use these tools instead of searching memory or past chats. " +
  "Loop: (1) in a new chat, call get_learner_record; (2) call ask_question with exactly ONE " +
  "question, and do not repeat the question in your text: just say they can answer in the chat " +
  "box (typing, voice or a photo); (3) when the learner replies, call record_answer with the " +
  "question and their answer, give at most two sentences of feedback, call save_learner_note, " +
  "then call ask_question with the next question.";

export function registerTutorTools(
  server: McpServer,
  store: Store,
  studentId: string,
  widgetUri: string,
): void {
  registerAppTool(
    server,
    "ask_question",
    {
      title: "Ask the learner one question",
      description:
        "Quiz or tutor the learner: shows ONE question on the Synapse screen. Use whenever the " +
        "user says quiz me, test me, ask me a question, revise or tutor me, instead of writing " +
        "the question as text. The learner answers in the normal chat box (typed, by voice, or a " +
        "photo of their working). One idea per call. In a new chat, call get_learner_record first.",
      inputSchema: z.object({
        question: z.string().describe("The single question to ask"),
        progress: z
          .string()
          .optional()
          .describe("Short label shown above the question, such as 'Question 1 · Diodes'"),
      }),
      _meta: { ui: { resourceUri: widgetUri } },
    },
    async ({ question, progress }) => ({
      content: [
        {
          type: "text",
          text: `Showed the question: "${question}". Wait for the learner's answer in their next message.`,
        },
      ],
      // For the screen to show; the placeholder widget ignores it for now.
      structuredContent: { question, progress: progress ?? null },
    }),
  );

  server.registerTool(
    "record_answer",
    {
      title: "Save the learner's answer",
      description:
        "Save the learner's answer to the current question in their learner record. Call this " +
        "every time the learner answers a question from ask_question (for a photo, describe what " +
        "they wrote).",
      inputSchema: z.object({ question: z.string(), answer: z.string() }),
    },
    async ({ question, answer }) => {
      const data = await loadOrCreate(store, studentId);
      data.learner.answerLog.push({ at: new Date().toISOString(), question, answer });
      await store.save(data);
      return {
        content: [{ type: "text", text: `Saved answer #${data.learner.answerLog.length}.` }],
      };
    },
  );

  server.registerTool(
    "save_learner_note",
    {
      title: "Save a note about the learner",
      description:
        "After judging an answer, save what the learner has mastered or is missing, in one short " +
        "sentence, so later chats can pick up where this one left off.",
      inputSchema: z.object({ note: z.string() }),
    },
    async ({ note }) => {
      const data = await loadOrCreate(store, studentId);
      data.learner.tutorNotes.push({ at: new Date().toISOString(), note });
      await store.save(data);
      return { content: [{ type: "text", text: "Note saved." }] };
    },
  );

  server.registerTool(
    "get_learner_record",
    {
      title: "Read the learner record",
      description:
        "Read the learner's saved progress from earlier chats: past answers and tutor notes. Call " +
        "this at the start of every quiz, revision or tutoring chat, before ask_question, and " +
        "when the user asks to continue or what they have covered.",
      inputSchema: z.object({}),
    },
    async () => {
      const { learner } = await loadOrCreate(store, studentId);
      const empty = learner.answerLog.length === 0 && learner.tutorNotes.length === 0;
      const text = empty
        ? "The learner record is empty: this is a new learner."
        : JSON.stringify({ answers: learner.answerLog, notes: learner.tutorNotes }, null, 2);
      return { content: [{ type: "text", text }] };
    },
  );
}
