// Token usage and estimated cost of one extraction run (C106, ADR-0067).
//
// A run is one invocation of an extraction command. Wrap the client each step
// uses with `forStep`, then print `formatRunSummary` at the end. Nothing here
// leaves the machine: the summary is plain text for stderr or a local file
// (ADR-0068).

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import type { LlmClient, LlmUsage } from "../llm/llm.js";

export const DEFAULT_MODEL_PRICES_PATH = fileURLToPath(
  new URL("../../model-prices.yaml", import.meta.url),
);

/** One model's list price, with where and when it was read. */
export const ModelPrice = z.strictObject({
  provider: z.string().min(1),
  model: z.string().min(1),
  /** US dollars per million input tokens. */
  inputPerMillion: z.number().nonnegative(),
  /** US dollars per million output tokens. */
  outputPerMillion: z.number().nonnegative(),
  /** The pricing page the numbers were copied from. */
  source: z.url(),
  /** The day the page was checked, YYYY-MM-DD. */
  checkedOn: z.iso.date(),
});
export type ModelPrice = z.infer<typeof ModelPrice>;

const PriceFile = z.strictObject({ prices: z.array(ModelPrice).nullable() });

/** Parse a price file. An empty or null list means no price is known yet. */
export function parseModelPrices(yamlText: string): ModelPrice[] {
  const prices = PriceFile.parse(parseYaml(yamlText)).prices ?? [];
  const seen = new Set<string>();
  for (const { model } of prices) {
    if (seen.has(model)) throw new Error(`Model ${model} has more than one price`);
    seen.add(model);
  }
  return prices;
}

export async function loadModelPrices(path = DEFAULT_MODEL_PRICES_PATH): Promise<ModelPrice[]> {
  return parseModelPrices(await readFile(path, "utf8"));
}

/** What one model call used. `usage` is missing when the client didn't report it. */
export type UsageEntry = { step: string; model: string | undefined; usage: LlmUsage | undefined };

/** Records every call made through the clients it hands out. */
export class RunUsage {
  readonly entries: UsageEntry[] = [];

  /** A client that records each reply's usage under `step`. */
  forStep(step: string, llm: LlmClient): LlmClient {
    return {
      complete: async (request) => {
        const response = await llm.complete(request);
        this.entries.push({ step, model: response.model, usage: response.usage });
        return response;
      },
    };
  }
}

export type UsageTotal = {
  calls: number;
  /** Calls whose client reported no token counts; their tokens are not in the totals. */
  unreported: number;
  inputTokens: number;
  outputTokens: number;
};

export type ModelCost = UsageTotal & {
  model: string | undefined;
  /** Estimated US dollars, or null when no price is known for the model. */
  cost: number | null;
  price: ModelPrice | undefined;
};

export type RunSummary = {
  steps: ({ step: string } & UsageTotal)[];
  models: ModelCost[];
  total: UsageTotal;
  /** Sum over priced models only. Null when no model used has a price. */
  knownCost: number | null;
  /** True when some tokens could not be priced or were not reported. */
  incomplete: boolean;
};

function emptyTotal(): UsageTotal {
  return { calls: 0, unreported: 0, inputTokens: 0, outputTokens: 0 };
}

function add(total: UsageTotal, usage: LlmUsage | undefined) {
  total.calls += 1;
  if (!usage) total.unreported += 1;
  else {
    total.inputTokens += usage.inputTokens;
    total.outputTokens += usage.outputTokens;
  }
}

function grouped<K>(entries: UsageEntry[], key: (e: UsageEntry) => K) {
  const groups = new Map<K, UsageTotal>();
  for (const entry of entries) {
    const k = key(entry);
    const total = groups.get(k) ?? emptyTotal();
    add(total, entry.usage);
    groups.set(k, total);
  }
  return groups;
}

/**
 * Totals per step and per model. The cost is an estimate from reported input
 * and output tokens at list price only: cached-input discounts and any other
 * billing classes are not counted.
 */
export function summarizeRun(entries: UsageEntry[], prices: ModelPrice[]): RunSummary {
  const byModel = new Map(prices.map((p) => [p.model, p]));
  const models = [...grouped(entries, (e) => e.model)].map(([model, total]): ModelCost => {
    const price = model === undefined ? undefined : byModel.get(model);
    const cost = price
      ? (total.inputTokens * price.inputPerMillion + total.outputTokens * price.outputPerMillion) /
        1e6
      : null;
    return { model, ...total, cost, price };
  });
  const total = emptyTotal();
  for (const entry of entries) add(total, entry.usage);
  const priced = models.filter((m) => m.cost !== null);
  return {
    steps: [...grouped(entries, (e) => e.step)].map(([step, t]) => ({ step, ...t })),
    models,
    total,
    knownCost: priced.length ? priced.reduce((sum, m) => sum + m.cost!, 0) : null,
    incomplete: total.unreported > 0 || priced.length < models.length,
  };
}

function tokens(t: UsageTotal) {
  const unreported = t.unreported ? `, ${t.unreported} call(s) reported no usage` : "";
  return `${t.calls} call(s), ${t.inputTokens} input and ${t.outputTokens} output tokens${unreported}`;
}

/** Plain-text summary for the end of a command. */
export function formatRunSummary(summary: RunSummary): string {
  const lines = ["Extraction usage"];
  for (const s of summary.steps) lines.push(`  step ${s.step}: ${tokens(s)}`);
  for (const m of summary.models) {
    const name = m.model ?? "unknown model";
    const cost = m.price
      ? `estimate $${m.cost!.toFixed(4)} (price checked ${m.price.checkedOn}, ${m.price.source})`
      : `cost unknown (no price for ${name})`;
    lines.push(`  model ${name}: ${tokens(m)}; ${cost}`);
  }
  const known = summary.knownCost === null ? "unknown" : `$${summary.knownCost.toFixed(4)}`;
  const partial = summary.incomplete && summary.knownCost !== null ? " (partial)" : "";
  lines.push(`  total: ${tokens(summary.total)}; estimated cost ${known}${partial}`);
  return lines.join("\n");
}
