// No configuration file, remote provider or learner data in this test.
import process from "node:process";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../service.mjs";
assert.equal(process.env.OPENAI_API_KEY, undefined);
assert.equal(process.env.OPENAI_BASE_URL, undefined);
const quote = "An odd integer has remainder one after division by two.";
const replies = [
  {
    kind: "lecture",
    title: "Arithmetic",
    description: "Number",
    year: null,
    number: 1,
    numberEnd: null,
    confidence: 1,
    reason: "A definition.",
  },
  {
    sections: [{ title: "Division", firstPage: 1, lastPage: 1 }],
    items: [
      {
        section: 0,
        slug: "odd",
        label: "Odd numbers",
        topicPath: [],
        subtopic: "Remainder",
        sourceQuote: quote,
        pages: [1],
        exampleQuestion: "What is left over?",
        topicId: null,
      },
    ],
  },
  { links: [] },
  { courseTitle: "Numbers", topics: [{ index: 0, title: "Integers", summary: "Remainders" }] },
  { target: 0, kind: "text", prompt: "Group an odd number of counters into pairs. One remains." },
  {
    target: 0,
    kind: "worded",
    prompt: "What is the remainder when 7 is divided by 2?",
    criteria: "Accept 1 or one.",
    marks: 1,
    difficulty: 0,
  },
  { parts: [{ itemId: "target", score: 1, markingConfidence: 1, feedback: "Correct." }] },
];
globalThis.fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  assert.equal(body.store, false);
  const text = JSON.stringify(replies.shift());
  return globalThis.Response.json({
    object: "response",
    status: "completed",
    output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }],
  });
};
process.parentPort.once("message", ({ data }) => {
  start(data, {
    OPENAI_API_KEY: "fake-test",
    SYNAPSE_DATA_DIR: mkdtempSync(join(tmpdir(), "vanilla-test-")),
  }).catch(() => process.exit(1));
});
