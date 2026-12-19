// Shows which evaluated models pass under candidate minimums for C116–C118
// (ADR-0158, #831). Chooses no minimum.
//
//   npm run eval:sensitivity -- <result.json>... [--extraction 0.5,0.7] [--question-writing ...] [--marking ...] [--out <file.md>]

import { evalSensitivity, EvalUsageError } from "../model-eval.js";

try {
  const { report, out } = await evalSensitivity(process.argv.slice(2));
  console.log(out ? `Wrote ${out}` : report);
} catch (error) {
  console.error(error instanceof EvalUsageError ? error.message : String(error));
  process.exit(1);
}
