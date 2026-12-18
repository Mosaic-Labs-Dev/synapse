// Runs extraction step 1 on one syllabus PDF and writes the topic outline
// outside the repo, for checking by hand.
//
//   npm run extract:syllabus -- <syllabus.pdf> [--out <folder>]

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { readSyllabus } from "@vanilla/core";
import { llmFromEnv } from "../llm-provider.js";
import { trackUsage } from "./usage.js";
import { readPdf } from "../pdf.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" } },
});
const file = positionals[0];
if (!file) {
  console.error("Usage: npm run extract:syllabus -- <syllabus.pdf> [--out <folder>]");
  process.exit(1);
}
const { llm: rawLlm, missingKey } = llmFromEnv();
if (!rawLlm) {
  console.error(`${missingKey} is not set. Add it to .env (see .env.example).`);
  process.exit(1);
}
const llm = await trackUsage(rawLlm, "syllabus");

const path = resolve(file);
const outDir = resolve(values.out ?? `${dirname(path)}-out`);
const syllabus = await readSyllabus(llm, await readPdf(path));

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, "syllabus.json"), JSON.stringify(syllabus, null, 2));
const lines = [
  `# ${syllabus.courseTitle} (${syllabus.academicYear ?? "year not stated"})`,
  "",
  `Exam format: ${syllabus.examFormat ?? "not stated"}`,
  "",
  ...syllabus.topics.map(
    (t) => `- **${t.title}** (${t.lectures.join(", ") || "no lectures listed"}): ${t.summary}`,
  ),
];
await writeFile(join(outDir, "syllabus.md"), lines.join("\n") + "\n");
console.log(`${syllabus.topics.length} topics. Wrote results to ${outDir}`);
