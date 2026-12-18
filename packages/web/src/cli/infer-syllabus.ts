// Builds a syllabus from the bottom up when none was uploaded: clusters the
// merged items into emergent topics, names them, and writes the result
// outside the repo.
//
//   npm run extract:infer-syllabus -- <merged-items.json> <links.json> [--out <folder>]

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { inferSyllabus, loadTunables, type Edge, type LectureItemSet } from "@vanilla/core";
import { llmFromEnv } from "../llm-provider.js";
import { trackUsage } from "./usage.js";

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
const { llm: rawLlm, missingKey } = llmFromEnv();
if (!rawLlm) {
  console.error(`${missingKey} is not set. See .env.example.`);
  process.exit(1);
}
const llm = await trackUsage(rawLlm, "infer-syllabus");

const lectures = (JSON.parse(await readFile(resolve(itemsPath), "utf8")) as LectureItemSet[]).sort(
  (a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }),
);
const { edges } = JSON.parse(await readFile(resolve(linksPath), "utf8")) as { edges: Edge[] };
const outDir = resolve(values.out ?? dirname(resolve(itemsPath)));
const { syllabus, itemTopics, sections, crossLectureLinks } = await inferSyllabus(
  llm,
  lectures,
  edges,
  await loadTunables(),
);

await mkdir(outDir, { recursive: true });
await writeFile(
  join(outDir, "inferred-syllabus.json"),
  JSON.stringify({ syllabus, itemTopics, sections, crossLectureLinks }, null, 2),
);
const byId = new Map(lectures.flatMap((l) => l.items).map((i) => [i.id, i]));
const lines = [`# ${syllabus.courseTitle} (inferred syllabus: please confirm)`, ""];
for (const topic of syllabus.topics) {
  const topicSections = sections[topic.id] ?? [];
  const count = topicSections.reduce((n, s) => n + s.length, 0);
  lines.push(
    `## ${topic.title} (${count} items; ${topic.lectures.join(", ")})`,
    "",
    topic.summary,
    "",
  );
  topicSections.forEach((ids, n) => {
    const subtopics = [...new Set(ids.map((id) => byId.get(id)?.subtopic ?? id))];
    lines.push(`- Section ${n + 1} (${ids.length} items): ${subtopics.join("; ")}`);
  });
  lines.push("");
}
lines.push(
  "## Links between neighbouring lectures",
  "",
  ...crossLectureLinks.map((c) => `- ${c.from} and ${c.to}: ${c.count}`),
  "",
);
await writeFile(join(outDir, "inferred-syllabus.md"), lines.join("\n"));
console.log(`${syllabus.topics.length} topics. Wrote results to ${outDir}`);
