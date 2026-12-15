// Runs extraction step 3 on the items from extract:items, then writes the
// merged items and the merge log outside the repo.
//
//   npm run extract:merge -- <items.json> [--out <folder>] [--force]
//
// Writes merged-items.json (the input shape, duplicates removed), merges.json
// and merges.md. Refuses to replace an existing merged-items.json that has
// more items unless --force is given, so a partial run can't silently shrink
// the map (a guard borrowed from graphify).

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadTunables, mergeLectureItems, MeteredLlm, type LectureItems } from "@synapse/core";
import { embedderFromEnv } from "../embedder-openai.js";
import { llmFromEnv } from "../llm-provider.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" }, force: { type: "boolean" } },
});
const itemsPath = positionals[0];
if (!itemsPath) {
  console.error("Usage: npm run extract:merge -- <items.json> [--out <folder>] [--force]");
  process.exit(1);
}
const { llm: rawLlm, missingKey } = llmFromEnv();
if (!rawLlm) {
  console.error(`${missingKey} is not set. Add it to .env (see .env.example).`);
  process.exit(1);
}
const llm = new MeteredLlm(rawLlm);
const embedder = embedderFromEnv();
if (!embedder) console.warn("No OPENAI_API_KEY for embeddings: merging on labels only.");

const lectures = (JSON.parse(await readFile(resolve(itemsPath), "utf8")) as LectureItems[]).sort(
  (a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }),
);
const outDir = resolve(values.out ?? dirname(resolve(itemsPath)));
const result = await mergeLectureItems(llm, embedder, lectures, await loadTunables());
const before = lectures.reduce((n, l) => n + l.items.length, 0);
const after = result.lectures.reduce((n, l) => n + l.items.length, 0);
console.log(
  `${before} items -> ${after}: ${result.merges.length} merged ` +
    `(${result.merges.filter((m) => m.pass === "exact-label").length} by exact label), ${result.judged} judged by the LLM.`,
);

const outPath = join(outDir, "merged-items.json");
if (existsSync(outPath) && !values.force) {
  const existing = JSON.parse(await readFile(outPath, "utf8")) as { items: unknown[] }[];
  const existingCount = existing.reduce((n, l) => n + l.items.length, 0);
  if (after < existingCount) {
    console.error(
      `Refusing to replace ${outPath}: it has ${existingCount} items and this run has ${after}. Use --force to replace it.`,
    );
    process.exit(1);
  }
}

await mkdir(outDir, { recursive: true });
await writeFile(outPath, JSON.stringify(result.lectures, null, 2));
await writeFile(join(outDir, "merges.json"), JSON.stringify(result.merges, null, 2));
const labelOf = new Map(
  lectures.flatMap((l) => l.items.map((i) => [i.id, `${i.label} (${short(l.fileName)})`])),
);
await writeFile(
  join(outDir, "merges.md"),
  [
    `# Merges: ${before} items -> ${after}`,
    "",
    "| Duplicate (removed) | Kept | How | Reason | Correct? |",
    "| --- | --- | --- | --- | --- |",
    ...result.merges.map(
      (m) =>
        `| ${labelOf.get(m.mergedId)} | ${labelOf.get(m.survivorId)} | ${m.pass} | ${m.reason.replaceAll("|", "\\|")} | |`,
    ),
    "",
  ].join("\n"),
);
console.log(
  `${llm.calls} LLM calls: ${llm.inputTokens} input and ${llm.outputTokens} output tokens.`,
);
console.log(`Wrote results to ${outDir}`);

function short(fileName: string): string {
  return /\bL(\d+)\b/.exec(fileName)?.[0] ?? fileName;
}
