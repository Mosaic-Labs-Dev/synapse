// Runs extraction step 0 on a folder of PDFs and writes the results outside
// the repo, for checking by hand.
//
//   npm run extract:classify -- <folder> [--hide-names] [--out <folder>]
//
// Results go to <folder>-out/ by default: classification.json and a table in
// classification.md. Course files and results must never be committed.

import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { classifyDocument, findGaps, loadTunables, type ClassifiedFile } from "@vanilla/core";
import { llmFromEnv } from "../llm-provider.js";
import { trackUsage } from "./usage.js";
import { readPdf } from "../pdf.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { "hide-names": { type: "boolean" }, out: { type: "string" } },
});
const folder = positionals[0];
if (!folder) {
  console.error("Usage: npm run extract:classify -- <folder> [--hide-names] [--out <folder>]");
  process.exit(1);
}

const { provider, llm: rawLlm, missingKey } = llmFromEnv();
if (!rawLlm) {
  console.error(`${missingKey} is not set. Add it to .env (see .env.example).`);
  process.exit(1);
}
const llm = await trackUsage(rawLlm, "classify");

const dir = resolve(folder);
const outDir = resolve(values.out ?? `${dir}-out`);
const tunables = await loadTunables();
const names = (await readdir(dir)).filter((n) => n.toLowerCase().endsWith(".pdf")).sort();
console.log(`Classifying ${names.length} PDFs with ${provider}...`);

const files: ClassifiedFile[] = [];
const failures: { fileName: string; error: string }[] = [];
// A few at a time, to stay well inside rate limits.
for (let i = 0; i < names.length; i += 4) {
  await Promise.all(
    names.slice(i, i + 4).map(async (name) => {
      try {
        const doc = await readPdf(join(dir, name));
        files.push(await classifyDocument(llm, doc, tunables, { hideName: values["hide-names"] }));
        console.log(`  done: ${name}`);
      } catch (error) {
        failures.push({ fileName: name, error: (error as Error).message });
        console.log(`  failed: ${name}`);
      }
    }),
  );
}
files.sort((a, b) => a.fileName.localeCompare(b.fileName));
const gaps = findGaps(files);

const suffix = values["hide-names"] ? "-hidden-names" : "";
await mkdir(outDir, { recursive: true });
await writeFile(
  join(outDir, `classification${suffix}.json`),
  JSON.stringify({ files, gaps, failures }, null, 2),
);
await writeFile(join(outDir, `classification${suffix}.md`), toMarkdown(files, gaps, failures));
console.log(`Wrote results to ${outDir}`);

function toMarkdown(rows: ClassifiedFile[], gapList: typeof gaps, failed: typeof failures): string {
  const cell = (v: unknown) => String(v ?? "").replaceAll("|", "\\|");
  const lines = [
    "| File | Kind | Year | Number | Confidence | Pages with text | What it is |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(
      (r) =>
        `| ${cell(r.fileName)} | ${r.kind} | ${cell(r.year)} | ${cell(r.number)}${r.numberEnd ? `-${r.numberEnd}` : ""} | ${r.confidence} | ${r.pagesWithText}/${r.pageCount} | ${cell(r.description)} |`,
    ),
    "",
    "Gaps:",
    ...(gapList.length ? gapList.map((g) => `- ${g.message}`) : ["- none"]),
  ];
  if (failed.length) lines.push("", "Failed:", ...failed.map((f) => `- ${f.fileName}: ${f.error}`));
  return lines.join("\n") + "\n";
}
