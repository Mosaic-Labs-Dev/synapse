// Token usage and estimated cost for one extraction command (#90).
//
// A run is one invocation of a command. The summary goes to stderr when the
// process exits, including after an error, and never leaves the machine
// (ADR-0068).

import {
  formatRunSummary,
  loadModelPrices,
  RunUsage,
  summarizeRun,
  type LlmClient,
} from "@vanilla/core";

/**
 * Wrap the command's client so every call is recorded under `step`, and print
 * the run summary to stderr on exit. Prices come from model-prices.yaml (C106).
 */
export async function trackUsage(
  llm: LlmClient,
  step: string,
  print: (text: string) => void = (text) => console.error(text),
): Promise<LlmClient> {
  const prices = await loadModelPrices();
  const usage = new RunUsage();
  process.once("exit", () => {
    if (usage.entries.length) print(formatRunSummary(summarizeRun(usage.entries, prices)));
  });
  return usage.forStep(step, llm);
}
