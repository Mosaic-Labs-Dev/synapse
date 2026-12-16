// Compares embedding models on the merge step (#57): for every merge the full
// run made, is the surviving item among the duplicate's C8 nearest items from
// earlier lectures? Also reports speed.
//
//   npm run extract:embedder-compare -- <items.json> <merges.json>
//
// The merges were found partly through OpenAI embeddings, so recall here is
// biased in OpenAI's favour. Matching it is a strong result for a local model.

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadTunables, type Embedder, type LectureItems, type MergeRecord } from "@vanilla/core";
import { OpenAiEmbedder } from "../embedder-openai.js";
import { LocalEmbedder } from "../embedder-local.js";

const [itemsPath, mergesPath] = process.argv.slice(2);
if (!itemsPath || !mergesPath) {
  console.error("Usage: npm run extract:embedder-compare -- <items.json> <merges.json>");
  process.exit(1);
}

const lectures = (JSON.parse(await readFile(resolve(itemsPath), "utf8")) as LectureItems[]).sort(
  (a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }),
);
const merges = (JSON.parse(await readFile(resolve(mergesPath), "utf8")) as MergeRecord[]).filter(
  (m) => m.pass === "llm-judge",
);
const items = lectures.flatMap((l) => l.items);
const lectureOf = new Map(lectures.flatMap((l, k) => l.items.map((i) => [i.id, k])));
const index = new Map(items.map((item, i) => [item.id, i]));
const texts = items.map((i) => `${i.label}. ${i.subtopic ?? ""}. ${i.exampleQuestion ?? ""}`);
const k = (await loadTunables()).number("C8");

const embedders: [string, Embedder][] = [
  ["MiniLM-L6 quantised (q8)", new LocalEmbedder("Xenova/all-MiniLM-L6-v2", "q8")],
  ["MiniLM-L6 full precision", new LocalEmbedder("Xenova/all-MiniLM-L6-v2", "fp32")],
  ["BGE-small quantised (q8)", new LocalEmbedder("Xenova/bge-small-en-v1.5", "q8")],
  ["BGE-small full precision", new LocalEmbedder("Xenova/bge-small-en-v1.5", "fp32")],
];
if (process.env.OPENAI_API_KEY) {
  embedders.unshift([
    "OpenAI text-embedding-3-small",
    new OpenAiEmbedder(process.env.OPENAI_API_KEY),
  ]);
}

console.log(`${items.length} items, ${merges.length} merges judged by the LLM, k = ${k}\n`);
for (const [name, embedder] of embedders) {
  await embedder.embed(["warm up"]); // model download and load are not timed
  const started = Date.now();
  const vectors = await embedder.embed(texts);
  const seconds = (Date.now() - started) / 1000;
  const ranks = merges.map((m) => {
    const d = index.get(m.mergedId)!;
    const s = index.get(m.survivorId)!;
    const earlier = items
      .map((_, i) => i)
      .filter((i) => lectureOf.get(items[i]!.id)! < lectureOf.get(m.mergedId)!);
    const target = cosine(vectors[d]!, vectors[s]!);
    return 1 + earlier.filter((i) => i !== s && cosine(vectors[d]!, vectors[i]!) > target).length;
  });
  const within = (n: number) =>
    Math.round((100 * ranks.filter((r) => r <= n).length) / ranks.length);
  const sorted = [...ranks].sort((a, b) => a - b);
  console.log(
    `${name}: survivor in top ${k}: ${within(k)}%, top 5: ${within(5)}%, top 1: ${within(1)}%; ` +
      `median rank ${sorted[Math.floor(sorted.length / 2)]}; ${seconds.toFixed(1)} s for ${items.length} items`,
  );
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return dot / Math.sqrt(na * nb);
}
