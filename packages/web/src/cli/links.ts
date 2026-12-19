// Runs extraction steps 4 and 5 on the items from extract:items, and writes
// the links plus a random sample for hand-checking, outside the repo.
//
//   npm run extract:links -- <items.json> [--sample 50] [--out <folder>]

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { checkLinks, proposeLinks, type Edge, type Item, type LectureItems } from "@vanilla/core";
import { llmFromEnv } from "../llm-provider.js";
import { trackUsage } from "./usage.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" }, sample: { type: "string" } },
});
const itemsPath = positionals[0];
if (!itemsPath) {
  console.error("Usage: npm run extract:links -- <items.json> [--sample 50] [--out <folder>]");
  process.exit(1);
}
const { llm: rawLlm, missingKey } = llmFromEnv();
if (!rawLlm) {
  console.error(`${missingKey} is not set. Add it to .env (see .env.example).`);
  process.exit(1);
}
const llm = await trackUsage(rawLlm, "links");

// Lectures in course order, by file name.
const lectures = (JSON.parse(await readFile(resolve(itemsPath), "utf8")) as LectureItems[]).sort(
  (a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }),
);
const items = lectures.flatMap((l) => l.items);
const outDir = resolve(values.out ?? dirname(resolve(itemsPath)));

const proposed = await proposeLinks(llm, lectures);
const result = checkLinks(lectures, proposed);
console.log(
  `${proposed.length} links proposed: ${result.edges.length} kept (${result.edges.filter((e) => e.ambiguous).length} ambiguous), ${result.indirect.length} indirect, ` +
    `${result.rejected.length} rejected, ${result.learnTogether.length} learn-together groups.`,
);

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, "links.json"), JSON.stringify({ proposed, ...result }, null, 2));

const byId = new Map<string, Item>(items.map((i) => [i.id, i]));
const lectureOf = new Map(lectures.flatMap((l) => l.items.map((i) => [i.id, short(l.fileName)])));
// Show the reason for the winning proposal even when duplicates disagree.
const key = (e: Edge) => JSON.stringify([e.from, e.to, e.confidence, e.source]);
const reasonOf = new Map<string, string>();
for (const proposal of proposed) {
  if (proposal.scope?.rejection) continue;
  if (!reasonOf.has(key(proposal))) reasonOf.set(key(proposal), proposal.reason);
}
const row = (e: Edge, n?: number) =>
  `| ${n ?? ""} | ${label(e.from)} | ${label(e.to)} | ${e.confidence}${e.ambiguous ? " (ambiguous)" : ""} | ${e.source} | ${reasonOf.get(key(e)) ?? ""} | | |`;
const header = [
  "| # | Prerequisite (you need this...) | Item (...to do this) | Confidence | Source | Model's reason | Correct? | Direct? |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
];

const sampleSize = Number(values.sample ?? 50);
// Ambiguous links first, since those most need a human; then a random sample of the rest.
const ambiguous = result.edges.filter((e) => e.ambiguous);
const sample = [
  ...ambiguous,
  ...seededShuffle(
    result.edges.filter((e) => !e.ambiguous),
    7,
  ),
].slice(0, sampleSize);
await writeFile(
  join(outDir, "links-handcheck.md"),
  [
    `# Prerequisite links: ${sample.length} for hand-checking (ambiguous ones first, then a random sample)`,
    "",
    "For each row, mark **Correct?** y/n (does a student really need the first item to do the second?)",
    "and **Direct?** y/n (or is there an item in between?).",
    "",
    ...header,
    ...sample.map((e, i) => row(e, i + 1)),
    "",
  ].join("\n"),
);
await writeFile(
  join(outDir, "links.md"),
  [
    "# All kept links",
    "",
    ...header,
    ...result.edges.map((e) => row(e)),
    "",
    "## Learn together",
    "",
    ...result.learnTogether.map((g) => `- ${g.itemIds.map(label).join("; ")}`),
    "",
    "## Log",
    "",
    ...result.log.map((l) => `- ${l}`),
    "",
  ].join("\n"),
);
console.log(`Wrote results to ${outDir}`);

function label(id: string): string {
  const item = byId.get(id);
  return `${item?.label ?? id} (${lectureOf.get(id) ?? "?"})`.replaceAll("|", "\\|");
}

function short(fileName: string): string {
  return /\bL(\d+)\b/.exec(fileName)?.[0] ?? fileName;
}

/** A fixed-seed shuffle, so the same run always gives the same sample. */
function seededShuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let state = seed;
  const random = () => (state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
