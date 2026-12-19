// Runs the model quality evaluation (ADR-0158, #831) with a provider key from
// the environment, and writes the result as JSON plus a markdown summary. The
// key goes only to the provider client: it is never printed or written, and
// any output that would contain it is refused.
//
// It never edits EVALUATED_MODELS. A model is added there in a later PR, once
// the minimums C116–C118 are set.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  DEFAULT_MODEL_EVAL_FIXTURES_DIR,
  formatEvalSummary,
  formatSensitivityReport,
  LLM_PROVIDERS,
  loadModelEvalFixtures,
  ModelEvalResult,
  runModelEval,
  type CandidateMinimums,
  type LlmClient,
  type LlmProvider,
} from "@vanilla/core";
import { llmClient } from "./llm-provider.js";

/** The app sets no effort or reasoning option, so each model runs at its provider default. */
export const APP_EFFORT =
  "provider default (the app's Anthropic and OpenAI clients set no effort or reasoning option)";

const KEY_VARIABLE: Record<LlmProvider, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
};

export const EVAL_MODELS_USAGE =
  "Usage: npm run eval:models -- --provider <anthropic|openai> --model <id> [--judge-model <id>] [--out <folder>] [--fixtures <folder>]";

export interface EvalModelsDeps {
  env?: NodeJS.ProcessEnv;
  /** Builds the provider client. Tests pass a fake. */
  client?: (input: { provider: LlmProvider; apiKey: string; model: string }) => LlmClient;
  log?: (line: string) => void;
  now?: Date;
}

/** Paths are relative to where `npm run` was started, not to this workspace. */
function fromCaller(path: string, env: NodeJS.ProcessEnv = process.env): string {
  return resolve(env.INIT_CWD ?? process.cwd(), path);
}

/** Thrown for a usage mistake; the message is safe to print. */
export class EvalUsageError extends Error {}

/** Refuses to let a secret reach a file or the console. */
function guard(text: string, secret: string): string {
  if (secret && text.includes(secret)) {
    throw new Error("Refusing to write output that contains the API key.");
  }
  return text;
}

export async function evalModels(
  argv: string[],
  deps: EvalModelsDeps = {},
): Promise<{ jsonPath: string; markdownPath: string; result: ModelEvalResult }> {
  const { values } = parseArgs({
    args: argv,
    options: {
      provider: { type: "string" },
      model: { type: "string" },
      "judge-model": { type: "string" },
      out: { type: "string" },
      fixtures: { type: "string" },
    },
  });
  const provider = values.provider as LlmProvider | undefined;
  if (!provider || !LLM_PROVIDERS.includes(provider) || !values.model?.trim()) {
    throw new EvalUsageError(EVAL_MODELS_USAGE);
  }
  const env = deps.env ?? process.env;
  const apiKey = env[KEY_VARIABLE[provider]];
  if (!apiKey) throw new EvalUsageError(`${KEY_VARIABLE[provider]} is not set.`);
  const model = values.model.trim();
  const judgeModel = values["judge-model"]?.trim() || model;
  const make = deps.client ?? llmClient;
  const log = (line: string) => (deps.log ?? console.log)(guard(line, apiKey));

  const { fixtures, sha256 } = await loadModelEvalFixtures(
    values.fixtures ? fromCaller(values.fixtures, env) : DEFAULT_MODEL_EVAL_FIXTURES_DIR,
  );
  log(`Evaluating ${provider} ${model} (judge ${judgeModel})...`);
  const llm = make({ provider, apiKey, model });
  const result = await runModelEval({
    provider,
    model,
    llm,
    ...(judgeModel !== model && {
      judge: make({ provider, apiKey, model: judgeModel }),
      judgeModel,
    }),
    fixtures,
    fixturesSha256: sha256,
    effort: APP_EFFORT,
    ...(deps.now && { now: deps.now }),
    onCase: (task, id, passed, total) => log(`  ${task} ${id}: ${passed} / ${total}`),
  });

  const outDir = fromCaller(values.out ?? "eval-results", env);
  await mkdir(outDir, { recursive: true });
  const base = `${provider}-${model.replace(/[^A-Za-z0-9._-]/g, "_")}-${result.entry.runDate}`;
  const jsonPath = join(outDir, `${base}.json`);
  const markdownPath = join(outDir, `${base}.md`);
  await writeFile(jsonPath, guard(JSON.stringify(result, null, 2) + "\n", apiKey));
  await writeFile(markdownPath, guard(formatEvalSummary(result), apiKey));
  const { passRates } = result.entry;
  log(
    `Pass rates: extraction ${passRates.extraction.toFixed(3)}, question writing ${passRates.questionWriting.toFixed(3)}, marking ${passRates.marking.toFixed(3)}`,
  );
  log(`Wrote ${jsonPath} and ${markdownPath}`);
  return { jsonPath, markdownPath, result };
}

export const EVAL_SENSITIVITY_USAGE =
  "Usage: npm run eval:sensitivity -- <result.json>... [--extraction 0.5,0.7] [--question-writing ...] [--marking ...] [--out <file.md>]";

function candidates(text: string | undefined, flag: string): number[] | undefined {
  if (text === undefined) return undefined;
  const values = text.split(",").map((v) => Number(v.trim()));
  if (!values.length || values.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) {
    throw new EvalUsageError(`--${flag} takes rates between 0 and 1, separated by commas.`);
  }
  return values;
}

/** The sensitivity report for result files, as markdown. Chooses no minimum. */
export async function evalSensitivity(argv: string[]): Promise<{ report: string; out?: string }> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      extraction: { type: "string" },
      "question-writing": { type: "string" },
      marking: { type: "string" },
      out: { type: "string" },
    },
  });
  if (!positionals.length) throw new EvalUsageError(EVAL_SENSITIVITY_USAGE);
  const chosen: CandidateMinimums = {};
  const extraction = candidates(values.extraction, "extraction");
  const questionWriting = candidates(values["question-writing"], "question-writing");
  const marking = candidates(values.marking, "marking");
  if (extraction) chosen.extraction = extraction;
  if (questionWriting) chosen.questionWriting = questionWriting;
  if (marking) chosen.marking = marking;
  const results = await Promise.all(
    positionals.map(async (file) =>
      ModelEvalResult.parse(JSON.parse(await readFile(fromCaller(file), "utf8"))),
    ),
  );
  const report = formatSensitivityReport(results, chosen);
  if (values.out) {
    const out = fromCaller(values.out);
    await writeFile(out, report);
    return { report, out };
  }
  return { report };
}
