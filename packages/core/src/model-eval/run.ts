// Puts one model through the fixture cases of the quality bar (ADR-0158, #831),
// with the same core code the app runs. The caller supplies the clients, so no
// key ever reaches this module.

import { z } from "zod";
import { openDatabase } from "../db/database.js";
import { QuestionReviews } from "../db/question-reviews.js";
import { TutorLog } from "../db/tutor-log.js";
import { extractMap } from "../extraction/extract.js";
import { completeJson, LlmOutputError } from "../llm/json.js";
import { TruncatedReplyError, type LlmClient } from "../llm/llm.js";
import { markFreeText } from "../marking/free-text.js";
import type { MarkingResult } from "../marking/result.js";
import { loadPrompt, promptRef } from "../prompts/prompts.js";
import type { QuestionSpec } from "../queue/types.js";
import { generateCheckedShortAnswer } from "../questions/question-review.js";
import { SHORT_ANSWER_PROMPTS } from "../questions/short-answer.js";
import type { LlmProvider } from "../llm/evaluated-models.js";
import type { Tunables } from "../tunables/tunables.js";
import { EvalCallLog, type CallOutcome } from "./call-log.js";
import type { ModelEvalFixtures } from "./fixtures.js";
import {
  allFull,
  allZero,
  failedExtractionChecks,
  markingAgreement,
  passRate,
  scoreExtraction,
  type ExtractionCheck,
  type PartAgreement,
} from "./scoring.js";
import {
  MODEL_EVAL_FORMAT,
  type CaseError,
  type ModelEvalResult,
  type QuestionWritingOutcome,
} from "./result.js";

const JUDGE_PROMPT = loadPrompt("eval-reference-answer", 1);

function caseError(error: unknown, outcome: CallOutcome): CaseError {
  if (outcome === "truncated") return "truncated";
  if (outcome === "failed") return "failed-call";
  return error instanceof LlmOutputError ? "invalid-output" : "pipeline-error";
}

export interface ModelEvalInput {
  provider: LlmProvider;
  /** The provider's exact model ID under test. */
  model: string;
  /** The model under test, at the effort the app uses. */
  llm: LlmClient;
  /** Writes and marks the reference answers for question writing. Defaults to `llm`. */
  judge?: LlmClient;
  judgeModel?: string;
  fixtures: ModelEvalFixtures;
  fixturesSha256: string;
  /** What effort or reasoning setting the clients use, as recorded in the result. */
  effort: string;
  tunables?: Tunables;
  /** Defaults to now. */
  now?: Date;
  /** Called as each case finishes, for progress output. */
  onCase?: (task: string, id: string, passed: number, total: number) => void;
}

export async function runModelEval(input: ModelEvalInput): Promise<ModelEvalResult> {
  const log = new EvalCallLog();
  const startedAt = (input.now ?? new Date()).toISOString();
  const judgeClient = input.judge ?? input.llm;

  // Extraction: one full pipeline run per case.
  const extraction: ModelEvalResult["tasks"]["extraction"]["cases"] = [];
  for (const fixture of input.fixtures.extraction) {
    let step = "classify";
    const llm = log.wrap(input.llm, "extraction", () => step);
    const mark = log.calls.length;
    let checks: ExtractionCheck[];
    let error: CaseError | undefined;
    try {
      const map = await extractMap(
        llm,
        fixture.documents.map((doc) => ({ name: doc.name, pages: [...doc.pages] })),
        { items: [], edges: [], learnTogether: [] },
        {
          embedder: null,
          ...(input.tunables && { tunables: input.tunables }),
          progress: (next) => {
            step = next;
          },
          confirmInferred: async () => true,
        },
      );
      checks = scoreExtraction(map, fixture.documents, fixture.reference);
    } catch (thrown) {
      error = caseError(thrown, log.outcomeSince(mark));
      checks = failedExtractionChecks(fixture.reference);
    }
    const passed = checks.filter((c) => c.passed).length;
    extraction.push({
      id: fixture.id,
      passed,
      total: checks.length,
      ...(error && { error }),
      checks,
    });
    input.onCase?.("extraction", fixture.id, passed, checks.length);
  }

  // Question writing: draft and review as the app does, then the judge's rubric check.
  const questionWriting: ModelEvalResult["tasks"]["questionWriting"]["cases"] = [];
  const db = openDatabase(":memory:");
  try {
    // The app records each review; here the records go to a throwaway database.
    const reviews = new QuestionReviews(db, new TutorLog(db).localLearner());
    for (const fixture of input.fixtures.questionWriting) {
      const mark = log.calls.length;
      const author = log.wrap(input.llm, "questionWriting", () => "generate");
      const reviewer = log.wrap(input.llm, "questionWriting", () => "review");
      const judge = log.wrap(judgeClient, "judge", () => "question-check");
      const outcome = await checkQuestion(fixture, author, reviewer, judge, reviews);
      // Core review turns a failed call into a drop reason; name the call's outcome instead.
      const calls = log.outcomeSince(mark);
      const result: QuestionWritingOutcome = {
        id: fixture.id,
        ...outcome,
        passed: outcome.passed && calls === "ok",
        ...(calls !== "ok" && { error: calls === "truncated" ? "truncated" : "failed-call" }),
      };
      questionWriting.push(result);
      input.onCase?.("questionWriting", fixture.id, result.passed ? 1 : 0, 1);
    }
  } finally {
    db.close();
  }

  // Marking: one call per answer, compared part by part.
  const marking: ModelEvalResult["tasks"]["marking"]["cases"] = [];
  const marker = log.wrap(input.llm, "marking", () => "free-text");
  for (const fixture of input.fixtures.marking) {
    const question = fixture.question as Extract<QuestionSpec, { answerType: "text" }>;
    for (const answer of fixture.answers) {
      const mark = log.calls.length;
      let result: MarkingResult | null = null;
      let error: CaseError | undefined;
      try {
        result = await markFreeText(marker, question, answer.answer);
      } catch (thrown) {
        error = caseError(thrown, log.outcomeSince(mark));
      }
      const parts: PartAgreement[] = markingAgreement(result, question.rubric, answer.reference);
      const passed = parts.filter((p) => p.agrees).length;
      const id = `${fixture.id}/${answer.id}`;
      marking.push({ id, passed, total: parts.length, ...(error && { error }), parts });
      input.onCase?.("marking", id, passed, parts.length);
    }
  }

  const sum = (cases: { passed: number; total: number }[]) => {
    const passed = cases.reduce((n, c) => n + c.passed, 0);
    const total = cases.reduce((n, c) => n + c.total, 0);
    return { passed, total, passRate: passRate(passed, total) };
  };
  const qwPassed = questionWriting.filter((c) => c.passed).length;
  const tasks: ModelEvalResult["tasks"] = {
    extraction: { ...sum(extraction), cases: extraction },
    questionWriting: {
      passed: qwPassed,
      total: questionWriting.length,
      passRate: passRate(qwPassed, questionWriting.length),
      cases: questionWriting,
    },
    marking: { ...sum(marking), cases: marking },
  };
  const parts = marking.flatMap((c) => c.parts);
  const agreed = (key: "retrievalAgrees" | "carriedFromAgrees") => {
    const scored = parts.filter((p) => p[key] !== undefined);
    return { agreed: scored.filter((p) => p[key]).length, total: scored.length };
  };

  const promptVersions: Record<string, string> = {
    ...Object.fromEntries(SHORT_ANSWER_PROMPTS.map((ref) => [ref.name, `v${ref.version}`])),
    ...log.promptHashes(),
  };
  return {
    format: MODEL_EVAL_FORMAT,
    provider: input.provider,
    entry: {
      id: input.model,
      runDate: startedAt.slice(0, 10),
      promptVersions,
      passRates: {
        extraction: tasks.extraction.passRate,
        questionWriting: tasks.questionWriting.passRate,
        marking: tasks.marking.passRate,
      },
    },
    startedAt,
    effort: input.effort,
    judge: {
      model: input.judgeModel ?? input.model,
      prompt: `${JUDGE_PROMPT.name}.v${promptRef(JUDGE_PROMPT).version}`,
    },
    fixturesSha256: input.fixturesSha256,
    tasks,
    markingDiagnostics: {
      retrieval: agreed("retrievalAgrees"),
      carriedFrom: agreed("carriedFromAgrees"),
    },
    usage: {
      total: log.totals(),
      extraction: log.totals("extraction"),
      questionWriting: log.totals("questionWriting"),
      marking: log.totals("marking"),
      judge: log.totals("judge"),
    },
  };
}

const JudgeAnswer = z.strictObject({
  answerable: z.boolean(),
  answer: z.string().nullable(),
});

async function checkQuestion(
  fixture: ModelEvalFixtures["questionWriting"][number],
  author: LlmClient,
  reviewer: LlmClient,
  judge: LlmClient,
  reviews: QuestionReviews,
): Promise<Omit<QuestionWritingOutcome, "id">> {
  const checked = await generateCheckedShortAnswer(author, reviewer, fixture.items, reviews);
  if (checked.status === "dropped") {
    return { passed: false, reviewed: false, dropReasons: checked.reasons };
  }
  const question = checked.question;
  if (question.answerType !== "text") {
    return { passed: false, reviewed: true, question, dropReasons: [] };
  }
  const base = { reviewed: true, question };
  let reference;
  try {
    reference = await completeJson(
      judge,
      {
        system: JUDGE_PROMPT.text,
        messages: [
          {
            role: "user",
            content: JSON.stringify({ prompt: question.prompt, source: fixture.sourcePassage }),
          },
        ],
      },
      JudgeAnswer,
      { wholeReply: true },
    );
  } catch (error) {
    return { ...base, passed: false, error: judgeError(error) };
  }
  if (!reference.answerable || !reference.answer?.trim()) {
    return { ...base, passed: false, answerableFromSource: false };
  }
  let right: MarkingResult;
  let wrong: MarkingResult;
  try {
    right = await markFreeText(judge, question, reference.answer);
    wrong = await markFreeText(judge, question, fixture.wrongAnswer);
  } catch (error) {
    return {
      ...base,
      passed: false,
      answerableFromSource: true,
      referenceAnswer: reference.answer,
      error: judgeError(error),
    };
  }
  const fullForReference = allFull(right, question.rubric);
  const zeroForWrong = allZero(wrong, question.rubric);
  return {
    ...base,
    passed: fullForReference && zeroForWrong,
    answerableFromSource: true,
    referenceAnswer: reference.answer,
    fullForReference,
    zeroForWrong,
  };
}

function judgeError(error: unknown): CaseError {
  if (error instanceof TruncatedReplyError) return "truncated";
  return error instanceof LlmOutputError ? "invalid-output" : "failed-call";
}
