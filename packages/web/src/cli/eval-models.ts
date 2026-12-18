// Puts one model through the quality-bar fixtures (ADR-0158, #831). Costs
// money on the provider key; nothing runs it automatically.
//
//   npm run eval:models -- --provider anthropic --model <id> [--judge-model <id>] [--out <folder>]
//
// Reads ANTHROPIC_API_KEY or OPENAI_API_KEY. Writes <provider>-<model>-<date>.json
// and .md to eval-results/ by default.

import { evalModels, EvalUsageError } from "../model-eval.js";

try {
  await evalModels(process.argv.slice(2));
} catch (error) {
  // Only fixed messages are printed: a provider error could echo request details.
  console.error(error instanceof EvalUsageError ? error.message : "The evaluation failed.");
  if (!(error instanceof EvalUsageError) && error instanceof Error) console.error(error.name);
  process.exit(1);
}
