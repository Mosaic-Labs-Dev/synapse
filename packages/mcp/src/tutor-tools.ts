// The tutor loop in chat: show one question, save the answer the student
// gives in the chat box (typed, spoken or photographed), save a note, and read
// it all back in later chats. Taken from the tutor screen prototype's server
// (#52). Everything is saved in the SQLite store (ADR-0069).

import type { McpServer } from "@modelcontextprotocol/server";
import { QuestionSpec, questionForChat, type TutorLog } from "@synapse/core";
import { z } from "zod";

// A complete JSON object belongs on the structured path (ADR-0080).
const plainQuestion = z
  .string()
  .regex(/\S/)
  .refine((value) => {
    const text = value.trim();
    if (!text.startsWith("{")) return true;
    try {
      JSON.parse(text);
      return false;
    } catch {
      // Literal braces in mathematics and code are still ordinary text.
      return true;
    }
  }, "Send a question object directly instead of a JSON string");

// Check the displayed text, even inside prose, code fences and incomplete JSON.
// Normalize escapes only for matching. Never rewrite the learner's question.
function containsMarkingField(text: string): boolean {
  // JSON escapes use four hex digits per code unit (RFC 8259 §7).
  const visible = text
    .replace(/\\[nrt]/g, " ")
    .replace(/\\u([\da-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replaceAll("\\", "");
  return (
    /["'](?:rubric|correctOption|expectedLatex)["']\s*:/.test(visible) ||
    (visible.includes("{") && /[{,]\s*(?:rubric|correctOption|expectedLatex)\s*:/.test(visible))
  );
}

const questionInput = z
  .union([plainQuestion, QuestionSpec], {
    error(issue) {
      // The SDK otherwise collapses a missing object field to "Invalid input".
      if (issue.code !== "invalid_union") return;
      const path = issue.errors[1]?.find((e) => e.path.length)?.path.join(".");
      return path
        ? `Missing or invalid question.${path}`
        : "Expected a plain question or question object";
    },
  })
  .refine(
    (question) => !containsMarkingField(questionForChat(question).prompt),
    "Remove marking fields from the text. Send a structured question as a JSON object.",
  )
  .describe(
    "MCP clients may show tool arguments. Use plain text including any choices to hide the answer key and rubric. " +
      "Send a structured spec as an object. Text containing rubric, correctOption or expectedLatex properties can be rejected, even in code. " +
      "Keep solutions out of the prompt and choices. Other text is shown verbatim.",
  );

/** Sent to the chat model when it connects, so it uses these tools for quizzing. */
export const TUTOR_INSTRUCTIONS =
  "Synapse is the learner's tutor. Whenever the user asks to be quizzed, tested, revised or " +
  "tutored on any subject, use these tools instead of searching memory or past chats. " +
  "Clients may show tool arguments. Use plain text with any choices to hide the answer key and rubric. " +
  "Loop: (1) in a new chat, call get_learner_record; (2) call ask_question with exactly ONE " +
  "question and show the learner that question; they answer in the chat box (typing, voice or " +
  "a photo); (3) when the learner replies, give at most two sentences of feedback, then call " +
  "ask_question with the next question AND their answer as previousAnswer (and a one-line " +
  "note as note), which saves it. If a replay is stale, stop the loop and follow the recovery instructions.";

export function registerTutorTools(server: McpServer, log: TutorLog, learnerId: string): void {
  server.registerTool(
    "ask_question",
    {
      title: "Ask the learner one question",
      description:
        "Quiz or tutor the learner: records ONE question and returns it to show. Use whenever the " +
        "user says quiz me, test me, ask me a question, revise or tutor me. The learner answers in " +
        "the normal chat box (typed, by voice, or a photo of their working). Pass their answer to " +
        "the previous question as previousAnswer: that is how it gets saved. In a new chat, call " +
        "get_learner_record first. Do not show a stale replay or collect an answer to it.",
      inputSchema: z.object({
        question: questionInput,
        requestId: z
          .string()
          .regex(/\S/)
          .optional()
          .describe(
            "Use a fresh opaque ID per turn, unique across chats for this learner. IDs do not expire. " +
              "Reuse an ID only for an identical retry. " +
              "Never include private data. Without an ID, a retry can save the turn twice.",
          ),
        previousAnswer: z
          .string()
          .optional()
          .describe(
            "The learner's answer to the question you asked before this one, exactly as they gave " +
              "it (for a photo, describe what they wrote). It is saved before the new question.",
          ),
        note: z
          .string()
          .optional()
          .describe("One short sentence on what the learner has mastered or is missing"),
      }),
    },
    async (turn) => {
      const result = log.askQuestion(learnerId, turn);
      if (typeof result !== "string") {
        return {
          content: [
            {
              type: "text",
              text:
                "This replay is no longer the latest question. Do not show it or submit an answer to it. " +
                "If there is an unsaved answer, pause and confirm the intended question with the learner. " +
                "Otherwise call ask_question for a new question with a fresh requestId without previousAnswer or note. " +
                `The earlier question is for reference only.\n${result.prompt}`,
            },
          ],
          structuredContent: { question: result.prompt, stale: result.stale },
        };
      }
      return {
        content: [
          {
            type: "text",
            text:
              `Question to show the learner: "${result}". When they answer, give brief feedback, ` +
              "then call ask_question again with their answer as previousAnswer.",
          },
        ],
        structuredContent: { question: result },
      };
    },
  );

  server.registerTool(
    "record_answer",
    {
      title: "Save the learner's answer",
      description:
        "Save the learner's answer to a question. Use this for the last answer of a session; " +
        "otherwise pass the answer to ask_question as previousAnswer. " +
        "For a plain question, repeat the full text including any choices.",
      inputSchema: z.object({ question: questionInput, answer: z.string() }),
    },
    async ({ question, answer }) => {
      const { prompt, format } = questionForChat(question);
      const saved = log.addAnswer(learnerId, prompt, answer, format);
      return { content: [{ type: "text", text: saved ? "Answer saved." : "Already saved." }] };
    },
  );

  server.registerTool(
    "save_learner_note",
    {
      title: "Save a note about the learner",
      description:
        "Save what the learner has mastered or is missing, in one short sentence, so later chats " +
        "can pick up where this one left off.",
      inputSchema: z.object({ note: z.string() }),
    },
    async ({ note }) => {
      log.addNote(learnerId, note);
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
      const answers = log.answers(learnerId);
      const notes = log.notes(learnerId);
      const text =
        answers.length === 0 && notes.length === 0
          ? "The learner record is empty: this is a new learner."
          : JSON.stringify({ answers, notes }, null, 2);
      return { content: [{ type: "text", text }] };
    },
  );
}
