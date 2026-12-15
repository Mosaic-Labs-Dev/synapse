// Runs extraction step 2 on lecture PDFs and writes the items outside the
// repo, for hand-checking. Needs the syllabus from extract:syllabus.
//
//   npm run extract:items -- <syllabus.json> <lecture.pdf>... [--out <folder>] [--fresh]
//
// Results are cached by the lecture's content and the syllabus, so re-running
// skips lectures that haven't changed (as graphify does). --fresh ignores the cache.

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  extractLectureItems,
  lectureItemsSystem,
  MeteredLlm,
  type ItemCheckStyle,
  type LectureItems,
  type Syllabus,
} from "@synapse/core";
import { llmFromEnv } from "../llm-provider.js";
import { readPdf } from "../pdf.js";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    fresh: { type: "boolean" },
    // "question" (default), "tests" or "none": see #55.
    style: { type: "string" },
  },
});
const [syllabusPath, ...lectures] = positionals;
if (!syllabusPath || lectures.length === 0) {
  console.error(
    "Usage: npm run extract:items -- <syllabus.json> <lecture.pdf>... [--out <folder>]",
  );
  process.exit(1);
}
const { llm: rawLlm, missingKey, model } = llmFromEnv();
const style = (values.style ?? "question") as ItemCheckStyle;
if (!rawLlm) {
  console.error(`${missingKey} is not set. Add it to .env (see .env.example).`);
  process.exit(1);
}

const llm = new MeteredLlm(rawLlm);
const syllabusText = await readFile(resolve(syllabusPath), "utf8");
const syllabus = JSON.parse(syllabusText) as Syllabus;
const outDir = resolve(values.out ?? dirname(resolve(syllabusPath)));
await mkdir(join(outDir, "cache"), { recursive: true });

const results: LectureItems[] = await Promise.all(
  lectures.map(async (path) => {
    const hash = createHash("sha256")
      .update(await readFile(resolve(path)))
      .update(syllabusText)
      .update(lectureItemsSystem(style))
      .update(model)
      .digest("hex");
    const cachePath = join(outDir, "cache", `items-${hash}.json`);
    if (!values.fresh && existsSync(cachePath)) {
      const cached = JSON.parse(await readFile(cachePath, "utf8")) as LectureItems;
      console.log(`${cached.fileName}: unchanged, using cached items`);
      return cached;
    }
    const result = await extractLectureItems(
      llm,
      await readPdf(resolve(path)),
      syllabus.topics,
      style,
    );
    await writeFile(cachePath, JSON.stringify(result));
    console.log(
      `${result.fileName}: ${result.items.length} items, ${result.ungrounded.length} ungrounded, ` +
        `${result.uncoveredSections.length} sections with no item`,
    );
    return result;
  }),
);

await writeFile(join(outDir, "items.json"), JSON.stringify(results, null, 2));
await writeFile(join(outDir, "items.md"), results.map(toMarkdown).join("\n"));
console.log(
  `${llm.calls} LLM calls: ${llm.inputTokens} input and ${llm.outputTokens} output tokens.`,
);
console.log(`Wrote results to ${outDir}`);

function toMarkdown(r: LectureItems): string {
  const byId = new Map(r.items.map((i) => [i.id, i]));
  const lines = [`# ${r.fileName}`, ""];
  for (const section of r.sections) {
    lines.push(`## ${section.title} (pages ${section.firstPage} to ${section.lastPage})`, "");
    if (section.itemIds.length === 0) lines.push("_No items: flagged for re-extraction._", "");
    for (const id of section.itemIds) {
      const item = byId.get(id)!;
      const flag = r.ungrounded.includes(id) ? " **(quote not found on cited pages)**" : "";
      lines.push(
        `- **${item.label}**${flag} (subtopic: ${item.subtopic}; p. ${item.source?.pages.join(", ")})`,
        `  - Quote: "${item.sourceQuote}"`,
        `  - Example question: ${item.exampleQuestion}`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}
