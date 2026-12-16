#!/usr/bin/env node
/* global process */
// Picks the next task for an unattended agent, by role (docs/agents/overnight-run.md).
// Prints one line "<mode> <number> <base> <stackedOn>" ("-" where empty), or nothing
// when there is no work for this role right now. Read-only: it only calls `gh api`.
//
//   red-team: "review-pr <pr> - -"         a ready PR not yet red-teamed
//             "review-issue <issue> - -"    an issue not yet red-teamed (any kind)
//   builder:  "fix-pr <pr> <branch> -"      a PR the red team sent back (needs-changes)
//             "build <issue> <base> <pr>"   a red-teamed issue that is ready to build
//             "research <issue> main -"     with nothing to build, an open research-needed issue
//
// Usage: node scripts/overnight/next-task.mjs <owner/repo> <builder|red-team> [skip-file]
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const [repo, role, skipFile] = process.argv.slice(2);
if (!repo || !["builder", "red-team"].includes(role)) {
  process.stderr.write("usage: next-task.mjs <owner/repo> <builder|red-team> [skip-file]\n");
  process.exit(1);
}
// Lines in the skip file are "<kind>:<number>", e.g. "issue:93" or "pr:120".
const skipped = new Set(
  skipFile && existsSync(skipFile)
    ? readFileSync(skipFile, "utf8").split(/\s+/).filter(Boolean)
    : [],
);

const api = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" }));
const pages = (path) => {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = api(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
};
const has = (item, name) => item.labels.some((l) => l.name === name);
// Always print four fields (mode, number, base, stackedOn) so run.sh can
// read them positionally; missing ones are "-".
const out = (...fields) => {
  const four = [0, 1, 2, 3].map((i) => fields[i] ?? "-");
  process.stdout.write(four.join(" ") + "\n");
  process.exit(0);
};

// Builders never build these; red teams still review them.
const NOT_BUILT = [
  "type:epic",
  "type:decision-review",
  "type:question",
  "status:blocked",
  "status:needs-info",
  "size:L",
];
const RANK = ["P0", "critical-path", "P1", "P2", "P3"];

const issues = pages(`repos/${repo}/issues?state=open`).filter((i) => !i.pull_request);
const openIssues = new Set(issues.map((i) => i.number));
const pulls = pages(`repos/${repo}/pulls?state=open`);

const prFor = new Map(); // issue number -> open PR that closes it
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
const blockers = new Map(issues.map((i) => [i.number, blockersOf(i)]));
const openBlockers = (n) => blockers.get(n).filter((b) => openIssues.has(b));
const unblocks = (n) => [...blockers.values()].filter((b) => b.includes(n)).length;
const rank = (item) => {
  const r = RANK.findIndex((p) => has(item, p));
  return r === -1 ? RANK.length : r;
};
const order = (a, b) =>
  rank(a) - rank(b) || unblocks(b.number) - unblocks(a.number) || a.number - b.number;
const free = (item, kind) => !has(item, "claimed") && !skipped.has(`${kind}:${item.number}`);

if (role === "red-team") {
  // 1. Ready PRs waiting for review: unblock merges first.
  const prs = pulls
    .filter((p) => !p.draft && free(p, "pr"))
    .filter((p) => !has(p, "red-teamed") && !has(p, "needs-changes"))
    .sort((a, b) => a.number - b.number);
  if (prs.length) out("review-pr", prs[0].number);

  // 2. Issues not yet red-teamed, of any kind. An issue sent back (needs-changes) is
  //    reviewed again once every issue it is blocked by is closed.
  const todo = issues
    .filter((i) => free(i, "issue") && !has(i, "red-teamed"))
    .filter((i) => !has(i, "needs-changes") || openBlockers(i.number).length === 0)
    .sort(order);
  if (todo.length) out("review-issue", todo[0].number);
} else {
  // 1. PRs the red team sent back.
  const fixes = pulls
    .filter((p) => has(p, "needs-changes") && free(p, "pr"))
    .sort((a, b) => a.number - b.number);
  if (fixes.length) out("fix-pr", fixes[0].number, fixes[0].head.ref);

  // 2. Red-teamed issues that are ready to build.
  const ready = issues
    .filter((i) => has(i, "red-teamed") && free(i, "issue"))
    .filter((i) => !i.labels.some((l) => NOT_BUILT.includes(l.name)))
    .filter((i) => !prFor.has(i.number))
    .sort(order);
  for (const issue of ready) {
    const open = openBlockers(issue.number);
    if (open.length === 0) out("build", issue.number, "main");
    if (open.length === 1) {
      // Stack on the blocker's PR once the red team has passed it.
      const pr = prFor.get(open[0]);
      if (pr && !pr.draft && has(pr, "red-teamed"))
        out("build", issue.number, pr.head.ref, pr.number);
    }
  }

  // 3. Nothing to build: research an open research-needed issue instead. These are
  //    worked even before the red team has reviewed them, so builders are never idle.
  const research = issues
    .filter((i) => has(i, "research-needed") && free(i, "issue"))
    .filter((i) => !["status:blocked", "status:needs-info"].some((l) => has(i, l)))
    .filter((i) => !prFor.has(i.number))
    .sort(order);
  if (research.length) out("research", research[0].number, "main");
}
