// The result file of one model evaluation (ADR-0158, #831), its markdown
// summary, and the sensitivity report over several results. The `entry` field
// has exactly the shape of one EVALUATED_MODELS entry; nothing here edits that
// list. A model is added in a later PR, once the minimums C116–C118 are set.

import { z } from "zod";
import { LLM_PROVIDERS, type EvaluatedModel } from "../llm/evaluated-models.js";
import { QuestionSpec } from "../queue/types.js";
import { QuestionDropReason } from "../questions/question-review.js";

export const MODEL_EVAL_FORMAT = "vanilla-model-eval/1";

const rate = z.number().min(0).max(1);
const count = z.number().int().nonnegative();

export const CaseError = z.enum(["truncated", "failed-call", "invalid-output", "pipeline-error"]);
export type CaseError = z.infer<typeof CaseError>;

/** One entry of EVALUATED_MODELS, checked. */
export const EvaluatedModelEntry = z.strictObject({
  id: z.string().regex(/\S/),
  runDate: z.iso.date(),
  promptVersions: z.record(z.string(), z.string()),
  passRates: z.strictObject({ extraction: rate, questionWriting: rate, marking: rate }),
});
// Fails to compile if the schema and the shipped type drift apart.
const _sameShape: z.ZodType<EvaluatedModel> = EvaluatedModelEntry;
void _sameShape;

const UsageTotals = z.strictObject({
  calls: count,
  failedCalls: count,
  truncatedCalls: count,
  callsWithoutUsage: count,
  inputTokens: count,
  outputTokens: count,
  reasoningTokens: count.nullable(),
});

const ExtractionCaseResult = z.strictObject({
  id: z.string(),
  passed: count,
  total: count,
  error: CaseError.optional(),
  checks: z.array(
    z.strictObject({
      kind: z.enum(["item", "edge", "non-edge"]),
      id: z.string(),
      passed: z.boolean(),
    }),
  ),
});

export const QuestionWritingOutcome = z.strictObject({
  id: z.string(),
  passed: z.boolean(),
  /** True when the core review released the draft. */
  reviewed: z.boolean(),
  dropReasons: z.array(QuestionDropReason).optional(),
  /** The released draft, kept so a person can review the rubric check. */
  question: QuestionSpec.optional(),
  answerableFromSource: z.boolean().optional(),
  referenceAnswer: z.string().optional(),
  fullForReference: z.boolean().optional(),
  zeroForWrong: z.boolean().optional(),
  error: CaseError.optional(),
});
export type QuestionWritingOutcome = z.infer<typeof QuestionWritingOutcome>;

const MarkingCaseResult = z.strictObject({
  id: z.string(),
  passed: count,
  total: count,
  error: CaseError.optional(),
  parts: z.array(
    z.strictObject({
      itemId: z.string(),
      reference: count,
      model: count.nullable(),
      agrees: z.boolean(),
      retrievalAgrees: z.boolean().optional(),
      carriedFromAgrees: z.boolean().optional(),
    }),
  ),
});

const task = <T extends z.ZodType>(cases: T) =>
  z.strictObject({ passed: count, total: count, passRate: rate, cases: z.array(cases) });

const agreement = z.strictObject({ agreed: count, total: count });

export const ModelEvalResult = z.strictObject({
  format: z.literal(MODEL_EVAL_FORMAT),
  provider: z.enum(LLM_PROVIDERS),
  /** Ready to copy into EVALUATED_MODELS once the model passes C116–C118. */
  entry: EvaluatedModelEntry,
  startedAt: z.iso.datetime(),
  /** The effort or reasoning setting the run used: the app's. */
  effort: z.string(),
  judge: z.strictObject({ model: z.string(), prompt: z.string() }),
  fixturesSha256: z.string().regex(/^[0-9a-f]{64}$/),
  tasks: z.strictObject({
    extraction: task(ExtractionCaseResult),
    questionWriting: task(QuestionWritingOutcome),
    marking: task(MarkingCaseResult),
  }),
  /** Agreement on ADR-0159 verdicts where the reference names one. Not part of C118. */
  markingDiagnostics: z.strictObject({ retrieval: agreement, carriedFrom: agreement }),
  usage: z.strictObject({
    total: UsageTotals,
    extraction: UsageTotals,
    questionWriting: UsageTotals,
    marking: UsageTotals,
    judge: UsageTotals,
  }),
});
export type ModelEvalResult = z.infer<typeof ModelEvalResult>;

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

/** A short markdown summary of one result, for a PR or research note. */
export function formatEvalSummary(result: ModelEvalResult): string {
  const { tasks, usage } = result;
  const lines = [
    `# Model evaluation: ${result.provider} \`${result.entry.id}\``,
    "",
    `Run ${result.startedAt}. Effort: ${result.effort}. Judge: \`${result.judge.model}\` with \`${result.judge.prompt}\`.`,
    `Fixtures sha256 \`${result.fixturesSha256}\`.`,
    "",
    "| Task | Passed | Pass rate | Minimum |",
    "| --- | --- | --- | --- |",
    `| Extraction (checks) | ${tasks.extraction.passed} / ${tasks.extraction.total} | ${percent(tasks.extraction.passRate)} | C116, TBD |`,
    `| Question writing (cases) | ${tasks.questionWriting.passed} / ${tasks.questionWriting.total} | ${percent(tasks.questionWriting.passRate)} | C117, TBD |`,
    `| Marking (rubric parts) | ${tasks.marking.passed} / ${tasks.marking.total} | ${percent(tasks.marking.passRate)} | C118, TBD |`,
    "",
    `Follow-through diagnostics (not scored): retrieval verdicts ${result.markingDiagnostics.retrieval.agreed} / ${result.markingDiagnostics.retrieval.total}, carriedFrom ${result.markingDiagnostics.carriedFrom.agreed} / ${result.markingDiagnostics.carriedFrom.total}.`,
    "",
    "## Calls and tokens",
    "",
    "Output tokens include thinking. Reasoning is shown apart only where the provider reports it.",
    "",
    "| Task | Calls | Failed | Cut off | No usage | Input tokens | Output tokens | Reasoning tokens |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const name of ["extraction", "questionWriting", "marking", "judge", "total"] as const) {
    const u = usage[name];
    lines.push(
      `| ${name} | ${u.calls} | ${u.failedCalls} | ${u.truncatedCalls} | ${u.callsWithoutUsage} | ${u.inputTokens} | ${u.outputTokens} | ${u.reasoningTokens ?? "not reported"} |`,
    );
  }
  const failures = [
    ...tasks.extraction.cases.filter((c) => c.passed < c.total).map((c) => `extraction ${c.id}`),
    ...tasks.questionWriting.cases.filter((c) => !c.passed).map((c) => `question ${c.id}`),
    ...tasks.marking.cases.filter((c) => c.passed < c.total).map((c) => `marking ${c.id}`),
  ];
  lines.push("", "## Cases not fully passed", "");
  lines.push(...(failures.length ? failures.map((f) => `- ${f}`) : ["None."]));
  lines.push(
    "",
    "The `entry` field of the JSON result has the shape of an `EVALUATED_MODELS` entry. It is not added automatically.",
  );
  return lines.join("\n") + "\n";
}

const TASK_KEYS = ["extraction", "questionWriting", "marking"] as const;
type TaskKey = (typeof TASK_KEYS)[number];
const PARAMETER: Record<TaskKey, string> = {
  extraction: "C116",
  questionWriting: "C117",
  marking: "C118",
};

export type CandidateMinimums = Partial<Record<TaskKey, number[]>>;

/**
 * Which models pass under candidate minimums. Chooses no minimum. Without
 * candidates for a task, the candidates are the pass rates the results contain,
 * since the passing set changes only at those values.
 */
export function formatSensitivityReport(
  results: readonly ModelEvalResult[],
  candidates: CandidateMinimums = {},
): string {
  const name = (r: ModelEvalResult) => `${r.provider}/${r.entry.id} (${r.entry.runDate})`;
  const lines = [
    "# Sensitivity of the passing set to the minimums C116–C118",
    "",
    "No minimum is chosen here; C116, C117 and C118 stay TBD. A model passes a task when its pass rate is at or above the minimum, and is offered only if it passes all three.",
    "",
    "## Pass rates",
    "",
    "| Model | Extraction | Question writing | Marking | Failed or cut-off calls |",
    "| --- | --- | --- | --- | --- |",
    ...results.map(
      (r) =>
        `| ${name(r)} | ${percent(r.entry.passRates.extraction)} | ${percent(r.entry.passRates.questionWriting)} | ${percent(r.entry.passRates.marking)} | ${r.usage.total.failedCalls + r.usage.total.truncatedCalls} |`,
    ),
  ];
  for (const key of TASK_KEYS) {
    const values = (candidates[key] ?? results.map((r) => r.entry.passRates[key]))
      .filter((v, i, all) => all.indexOf(v) === i)
      .sort((a, b) => a - b);
    lines.push("", `## ${PARAMETER[key]} (${key})`, "", "| Minimum | Models passing this task |");
    lines.push("| --- | --- |");
    for (const min of values) {
      const passing = results.filter((r) => r.entry.passRates[key] >= min).map(name);
      lines.push(`| ${percent(min)} | ${passing.length ? passing.join(", ") : "none"} |`);
    }
  }
  lines.push(
    "",
    "A model passes all three bars exactly when C116, C117 and C118 are each at or below its own pass rates in the first table.",
  );
  return lines.join("\n") + "\n";
}
