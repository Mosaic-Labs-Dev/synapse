// The tutor loop in chat: show one question, save the answer the student
// gives in the chat box (typed, spoken or photographed), save a note, and read
// it all back in later chats. Taken from the tutor screen prototype's server
// (#52). Everything is saved in the SQLite store (ADR-0069).

import type { McpServer } from "@modelcontextprotocol/server";
import {
  containsMarkingField,
  type MarkingResult,
  QuestionSpec,
  questionForChat,
  type TutorLog,
} from "@vanilla/core";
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
      "A multiple-choice spec labels each wrong option's misconception in misconceptions. " +
      "Keep solutions out of the prompt and choices. Other text is shown verbatim.",
  );

// Multiple-choice and numerical answers are marked in code (#744). The key
// stays out of chat until the learner has answered (ADR-0080).
const CODE_MARKING =
  "Multiple-choice and numerical questions are marked in code. When you write one, also write its " +
  "question object but keep it to yourself until the learner answers: for multiple choice, " +
  "options, correctOption and a misconceptions array with one entry per option, a short label of the " +
  "misconception a learner who picks that wrong option probably holds (null for the correct option); " +
  "for a numerical answer, a numerical rule on each rubric part. Show it with ask_question as plain " +
  "text: the prompt, then each choice on its own line as '1. choice'. When the learner answers, call " +
  "record_answer with the question object, their answer and, for multiple choice, selectedOption, " +
  "then give feedback from the result. Then call ask_question for the next question without previousAnswer.";

/** Sent to the chat model when it connects, so it uses these tools for quizzing. */
export const TUTOR_INSTRUCTIONS =
  "Vanilla is the learner's tutor. Whenever the user asks to be quizzed, tested, revised or " +
  "tutored on any subject, use these tools instead of searching memory or past chats. " +
  "Clients may show tool arguments. Use plain text with any choices to hide the answer key and rubric. " +
  "Loop: (1) in a new chat, call get_learner_record; (2) call ask_question with exactly ONE " +
  "question and show the learner that question; they answer in the chat box (typing, voice or " +
  "a photo); (3) when the learner replies, give at most two sentences of feedback, then call " +
  "ask_question with the next question AND their answer as previousAnswer (and a one-line " +
  "note as note), which saves it. If a replay is stale, stop the loop and follow the recovery instructions. " +
  CODE_MARKING;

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
        "For a plain question, repeat the full text including any choices. " +
        "After the learner answers a multiple-choice or numerical question, send its question object " +
        "here: code marks the answer and records any misconception the picked option stands for.",
      inputSchema: z.object({
        question: questionInput,
        answer: z.string(),
        selectedOption: z
          .number()
          .int()
          .nonnegative()
          .optional()
          .describe("For a multiple-choice question object: the zero-based index of the pick"),
      }),
    },
    async ({ question, answer, selectedOption }) => {
      const { prompt, format } = questionForChat(question);
      let note = "";
      if (
        typeof question !== "string" &&
        (question.format === "multiple-choice"
          ? selectedOption !== undefined
          : question.answerType === "numerical")
      ) {
        const outcome = log.recordMark(learnerId, question, { response: answer, selectedOption });
        if (outcome.status === "already-saved") {
          return { content: [{ type: "text", text: "Already saved." }] };
        }
        if (outcome.status === "marked") {
          const parts = outcome.result.parts;
          return {
            content: [
              { type: "text", text: `Answer saved and marked in code.\n${markText(parts)}` },
            ],
            structuredContent: { marked: true, parts },
          };
        }
        note = ` Code could not mark it (${outcome.reason}). Mark it yourself against the rubric.`;
      }
      const saved = log.addAnswer(learnerId, prompt, answer, format);
      return {
        content: [{ type: "text", text: saved ? `Answer saved.${note}` : "Already saved." }],
      };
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

/** One line per part: the score and feedback, and any misconception the pick stands for. */
function markText(parts: MarkingResult["parts"]): string {
  return parts
    .map(
      (part) =>
        `${part.itemId}: score ${part.score}. ${part.feedback}` +
        (part.misconception ? ` Likely misconception: ${part.misconception}.` : ""),
    )
    .join("\n");
}
