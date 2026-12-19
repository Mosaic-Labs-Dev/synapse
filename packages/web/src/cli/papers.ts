// Runs extraction step 6 on past papers: splits them into parts, tags the
// parts with the merged items, and writes the results outside the repo.
//
//   npm run extract:papers -- <merged-items.json> <classification.json> <paper.pdf>... [--out <folder>]
//
// The paper's year comes from step 0's classification.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  readPastPaper,
  type ClassifiedFile,
  type LectureItemSet,
  type PaperResult,
} from "@vanilla/core";
import { llmFromEnv } from "../llm-provider.js";
import { trackUsage } from "./usage.js";
import { readPdf } from "../pdf.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" } },
});
const [itemsPath, classificationPath, ...papers] = positionals;
if (!itemsPath || !classificationPath || papers.length === 0) {
  console.error(
    "Usage: npm run extract:papers -- <merged-items.json> <classification.json> <paper.pdf>... [--out <folder>]",
  );
  process.exit(1);
}
const { llm: rawLlm, missingKey } = llmFromEnv();
if (!rawLlm) {
  console.error(`${missingKey} is not set. See .env.example.`);
  process.exit(1);
}
const llm = await trackUsage(rawLlm, "papers");

const lectures = JSON.parse(await readFile(resolve(itemsPath), "utf8")) as LectureItemSet[];
const items = lectures.flatMap((l) => l.items);
const { files } = JSON.parse(await readFile(resolve(classificationPath), "utf8")) as {
  files: ClassifiedFile[];
};
const outDir = resolve(values.out ?? join(dirname(resolve(itemsPath)), "papers"));

const results: PaperResult[] = await Promise.all(
  papers.map(async (path) => {
    const year = files.find((f) => f.fileName === basename(path))?.year ?? null;
    const result = await readPastPaper(llm, await readPdf(resolve(path)), year, items);
    console.log(
      `${result.fileName}: ${result.parts.length} parts, ${result.unmapped.length} with no primary item, ` +
        `${result.rejectedTags.length} unknown tags dropped`,
    );
    return result;
  }),
);

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, "papers.json"), JSON.stringify(results, null, 2));

const byId = new Map(items.map((i) => [i.id, i]));
const label = (id: string) => byId.get(id)?.label ?? id;
const lines: string[] = ["# Past papers: parts and item tags", ""];
for (const r of results) {
  lines.push(`## ${r.fileName} (${r.year ?? "year unknown"})`, "");
  for (const s of r.sections) {
    lines.push(
      `- Section "${s.name}": ${s.choose ? `answer ${s.choose} of ${s.questionNumbers.length}` : "answer all"}`,
    );
  }
  lines.push(
    "",
    "| Part | Share of paper | Asks | Primary items | Other items |",
    "| --- | --- | --- | --- | --- |",
  );
  for (const part of r.parts) {
    const t = r.tags.find((x) => x.partId === part.id)!;
    lines.push(
      `| ${part.id} | ${(part.share * 100).toFixed(1)}% | ${part.text.replaceAll("|", "\\|")} | ${
        t.primary.map(label).join("; ") || "**none: gap**"
      } | ${t.secondary.map(label).join("; ")} |`,
    );
  }
  lines.push("");
}

// Items ranked by their average share of a paper across the papers read.
const totals = new Map<string, number>();
for (const r of results) {
  for (const [id, share] of Object.entries(r.itemShares)) {
    totals.set(id, (totals.get(id) ?? 0) + share / results.length);
  }
}
lines.push(
  "## Items by average share of a paper",
  "",
  "| Item | Average share |",
  "| --- | --- |",
  ...[...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([id, share]) => `| ${label(id)} | ${(share * 100).toFixed(1)}% |`),
  "",
);
await writeFile(join(outDir, "papers.md"), lines.join("\n"));
console.log(`Wrote results to ${outDir}`);
