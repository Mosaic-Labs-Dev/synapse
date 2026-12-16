#!/usr/bin/env node
/* global process */
// Picks the next issue for an unattended agent run (docs/agents/overnight-run.md).
// Prints one line of JSON, or nothing when there is no work:
//   {"mode":"build","issue":N,"title":"...","base":"main"|"<branch>","stackedOn":PR|null}
//   {"mode":"review","issue":N,"title":"..."}   (red-team the issue only, don't build it)
// Every open issue can be red-teamed; only some can be built. Read-only: it only calls `gh api`.
//
// Usage: node scripts/overnight/next-issue.mjs <owner/repo> [skip-list-file] [reviewed-list-file]
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const repo = process.argv[2];
if (!repo) {
  process.stderr.write("usage: next-issue.mjs <owner/repo> [skip-list-file]\n");
  process.exit(1);
}
const readList = (file) =>
  new Set(
    file && existsSync(file)
      ? readFileSync(file, "utf8").split(/\s+/).filter(Boolean).map(Number)
      : [],
  );
const skipped = readList(process.argv[3]);
const reviewed = readList(process.argv[4]);

const api = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" }));
const pages = (path) => {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = api(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
};

// Issues agents never build (they can still red-team them): epics, open questions,
// decisions for people, and work that is waiting on someone or too big to do in one go.
const EXCLUDED = new Set([
  "type:epic",
  "type:decision-review",
  "type:question",
  "status:blocked",
  "status:needs-info",
  "size:L",
]);
const RANK = ["P0", "critical-path", "P1", "P2", "P3"];

const me = api("user").login;
const issues = pages(`repos/${repo}/issues?state=open`).filter((i) => !i.pull_request);
const openIssues = new Set(issues.map((i) => i.number));
const pulls = pages(`repos/${repo}/pulls?state=open`);

// Which open PR closes which issue ("Closes #N", "Fixes #N", "Resolves #N").
const prFor = new Map();
for (const pr of pulls) {
  for (const m of (pr.body ?? "").matchAll(
    /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi,
  )) {
    prFor.set(Number(m[1]), pr);
  }
}

const blockersOf = (issue) => {
  const ids = new Set();
  for (const m of (issue.body ?? "").matchAll(
    /\b(?:blocked by|depends on)\s+((?:#\d+[\s,and]*)+)/gi,
  )) {
    for (const n of m[1].matchAll(/#(\d+)/g)) ids.add(Number(n[1]));
  }
  try {
    for (const b of api(`repos/${repo}/issues/${issue.number}/dependencies/blocked_by`))
      ids.add(b.number);
  } catch {
    // Native issue dependencies are optional.
  }
  return [...ids];
};

const prIsReady = (pr) => {
  if (pr.draft) return false;
  const runs = api(`repos/${repo}/commits/${pr.head.sha}/check-runs`).check_runs;
  return (
    runs.length > 0 && runs.every((r) => r.conclusion === "success" || r.conclusion === "skipped")
  );
};

const rank = (issue) => {
  const names = issue.labels.map((l) => l.name);
  const r = RANK.findIndex((p) => names.includes(p));
  return r === -1 ? RANK.length : r;
};

const buildable = issues
  .filter((i) => !skipped.has(i.number))
  .filter((i) => !i.labels.some((l) => EXCLUDED.has(l.name)))
  .filter((i) => i.assignees.every((a) => a.login === me))
  .filter((i) => !prFor.has(i.number));

const blockers = new Map(issues.map((i) => [i.number, blockersOf(i)]));
const unblocks = (n) => [...blockers.values()].filter((b) => b.includes(n)).length;
const order = (a, b) =>
  rank(a) - rank(b) || unblocks(b.number) - unblocks(a.number) || a.number - b.number;

// The build task for an issue, or null if it can't be built yet.
const buildTask = (issue) => {
  const open = blockers.get(issue.number).filter((n) => openIssues.has(n));
  if (open.length === 0) {
    return {
      mode: "build",
      issue: issue.number,
      title: issue.title,
      base: "main",
      stackedOn: null,
    };
  }
  if (open.length === 1) {
    const pr = prFor.get(open[0]);
    if (pr && prIsReady(pr)) {
      return {
        mode: "build",
        issue: issue.number,
        title: issue.title,
        base: pr.head.ref,
        stackedOn: pr.number,
      };
    }
  }
  return null;
};

// Walk all open issues in priority order. Buildable issues are built (and red-teamed
// as part of that); any other issue not yet red-teamed gets a review-only pass.
const isBuildable = new Set(buildable.map((i) => i.number));
for (const issue of [...issues].sort(order)) {
  if (isBuildable.has(issue.number)) {
    const task = buildTask(issue);
    if (task) {
      process.stdout.write(JSON.stringify(task) + "\n");
      process.exit(0);
    }
  }
  const done =
    reviewed.has(issue.number) ||
    skipped.has(issue.number) ||
    issue.labels.some((l) => l.name === "red-teamed");
  if (!done) {
    process.stdout.write(
      JSON.stringify({ mode: "review", issue: issue.number, title: issue.title }) + "\n",
    );
    process.exit(0);
  }
}
