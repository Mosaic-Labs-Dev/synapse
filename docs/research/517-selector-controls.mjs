// One-off measurement for #517. Run after npm run build, per the companion note.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { performance } from "node:perf_hooks";
import console from "node:console";
import { mock } from "node:test";
import { loadTunables, scoreCandidates } from "@synapse/core";
import { parsePapers, parseReviewMap } from "../../packages/sim/dist/course.js";
import * as policies from "../../packages/sim/dist/policies.js";
import { STUDENT_MODELS } from "../../packages/sim/dist/students.js";

// Read only the two literal fixtures. Never evaluate the test file.
const source = readFileSync(new URL("../../packages/sim/test/sim.test.ts", import.meta.url), "utf8");
function literal(name) {
  const match = source.match(new RegExp("const " + name + " = `([^`]+)`;"));
  assert.ok(match, "Recheck the course fixture");
  return match[1];
}
const map = parseReviewMap(literal("MAP"));
const course = { ...map, papers: parsePapers(literal("PAPERS"), map.items) };
assert.deepEqual(course.papers.map((p) => p.name), ["paper-a.pdf", "paper-b.pdf"]);
const tunables = await loadTunables();
const seeds = [3, 5];
const cells = STUDENT_MODELS.map((model) => ({
  model, daysToExam: 4, policy: "full-v1", breaks: "fixed",
  followStopRule: false, endOnWin: false, sweepName: "none",
}));

// The loaded production code is unchanged on disk. Replace the exported
// function for this process only. Score once per pick to preserve sampling.
let lowest = false;
let choices = 0;
let strictLosses = 0;
function choose(policy, ctx) {
  if (!lowest) return policies.choose(policy, ctx);
  assert.equal(policy, "full-v1");
  const ranked = scoreCandidates(ctx);
  if (!ranked.length) return undefined;
  choices++;
  if (ranked.at(-1).score < ranked[0].score) strictLosses++;
  return ranked.at(-1);
}
mock.module(new URL("../../packages/sim/dist/policies.js", import.meta.url), {
  exports: { ...policies, choose },
});
const { runCells } = await import("../../packages/sim/dist/experiment.js");
const fields = ["examMarks", "minutesStudied", "questions", "lessons", "reviews"];
function key(row) {
  return JSON.stringify([row.seed, row.model, row.daysToExam, row.policy, row.breaks,
    row.followStopRule, row.endOnWin, row.sweepName, row.world, row.student, row.heldOutPaper]);
}

const expected = seeds.flatMap((seed) => cells.flatMap((cell) =>
  course.papers.map((paper, student) =>
    key({ seed, ...cell, world: "evidence", student, heldOutPaper: paper.name }))));
function canonical(rows) {
  const result = new Map();
  for (const row of rows) {
    const id = key(row);
    assert.ok(!result.has(id), "Duplicate key");
    assert.ok(fields.every((f) => Number.isFinite(row[f])), "Nonfinite or missing outcome");
    result.set(id, fields.map((f) => row[f]));
  }
  assert.deepEqual([...result.keys()].sort(), [...expected].sort(), "Incomplete grid");
  return expected.map((id) => [id, result.get(id)]);
}

function run(reverse, bad) {
  lowest = bad;
  const start = performance.now();
  const rows = seeds.flatMap((seed) =>
    runCells({ course, tunables, students: course.papers.length, seed, kappa: 1,
        targets: [5], world: "evidence" }, reverse ? [...cells].reverse() : cells)
      .map((r) => ({ ...r, seed })));
  const out = canonical(reverse ? rows.reverse() : rows);
  const hash = createHash("sha256").update(JSON.stringify(out)).digest("hex");
  console.log({ hash, ms: Math.round(performance.now() - start) });
  return { rows, out };
}

const base = run(false, false);
assert.deepEqual(run(true, false).out, base.out);
const degraded = run(false, true);
assert.ok(strictLosses > 0);
assert.notDeepEqual(degraded.out, base.out);
assert.equal(choices, degraded.rows.reduce((n, row) => n + row.questions, 0));
assert.throws(() => canonical(base.rows.slice(1)), /Incomplete/);
assert.throws(() => canonical([...base.rows, base.rows[0]]), /Duplicate/);
assert.throws(() => canonical([{ ...base.rows[0], examMarks: NaN }, ...base.rows.slice(1)]), /Nonfinite/);
assert.throws(() => canonical([{ ...base.rows[0], heldOutPaper: "wrong" }, ...base.rows.slice(1)]), /Incomplete/);
console.log({ choices, strictLosses });
const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const pairs = base.out.map(([id, b], i) => {
  const [seed, model] = JSON.parse(id);
  const [other, d] = degraded.out[i];
  assert.equal(id, other);
  return { seed, model, changed: d.some((v,j) => v !== b[j]), base: b[0],
    marks: d[0] - b[0], minutes: d[1] - b[1] };
});
for (const seed of seeds) {
  for (const { model } of cells) {
    const pair = pairs.filter((x) => x.seed === seed && x.model === model);
    const avg = (field) => mean(pair.map((p) => p[field])).toFixed(4);
    console.log(seed, model, pair.filter((p) => p.changed).length, avg("base"), avg("marks"), avg("minutes"));
  }
}
