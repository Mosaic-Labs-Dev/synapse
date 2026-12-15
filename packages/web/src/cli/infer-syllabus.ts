// Builds a syllabus from the bottom up when none was uploaded: clusters the
// merged items into emergent topics, names them, and writes the result
// outside the repo.
//
//   npm run extract:infer-syllabus -- <merged-items.json> <links.json> [--out <folder>]

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { inferSyllabus, loadTunables, type Edge, type LectureItemSet } from "@synapse/core";
import { llmFromEnv } from "../llm-provider.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" } },
});
const [itemsPath, linksPath] = positionals;
if (!itemsPath || !linksPath) {
  console.error(
    "Usage: npm run extract:infer-syllabus -- <merged-items.json> <links.json> [--out <folder>]",
  );
  process.exit(1);
}
const { llm, missingKey } = llmFromEnv();
if (!llm) {
  console.error(`${missingKey} is not set. See .env.example.`);
  process.exit(1);
}

const lectures = (JSON.parse(await readFile(resolve(itemsPath), "utf8")) as LectureItemSet[]).sort(
  (a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }),
);
const { edges } = JSON.parse(await readFile(resolve(linksPath), "utf8")) as { edges: Edge[] };
const outDir = resolve(values.out ?? dirname(resolve(itemsPath)));
const { syllabus, itemTopics } = await inferSyllabus(llm, lectures, edges, await loadTunables());

await mkdir(outDir, { recursive: true });
await writeFile(
  join(outDir, "inferred-syllabus.json"),
  JSON.stringify({ syllabus, itemTopics }, null, 2),
);
const items = lectures.flatMap((l) => l.items);
const lines = [`# ${syllabus.courseTitle} (inferred syllabus: please confirm)`, ""];
for (const topic of syllabus.topics) {
  const inTopic = items.filter((i) => itemTopics[i.id] === topic.id);
  const subtopics = [...new Set(inTopic.map((i) => i.subtopic ?? i.label))];
  lines.push(
    `## ${topic.title} (${inTopic.length} items; ${topic.lectures.join(", ")})`,
    "",
    topic.summary,
    "",
    ...subtopics.map((s) => `- ${s}`),
    "",
  );
}
await writeFile(join(outDir, "inferred-syllabus.md"), lines.join("\n"));
console.log(`${syllabus.topics.length} topics. Wrote results to ${outDir}`);
