#!/usr/bin/env node
/* global process */
// Picks the next task for an unattended agent, by role (docs/agents/overnight-run.md).
// Prints one line "<mode> <number> <base> <reviewed-sha>" ("-" where empty), or nothing
// when there is no work for this role right now. Read-only: it only calls `gh api`.
//
// Work lands in the `dev` branch; a maintainer promotes dev to main.
//
//   red-team: "merge <pr> dev <sha>"            a red-teamed PR into dev with green checks
//             "review-pr <pr> - -"          a ready PR not yet red-teamed
//             "review-issue <issue> - -"    an issue not yet red-teamed (any kind)
//   builder:  "fix-pr <pr> <branch> -"      a PR the red team sent back (needs-changes)
//             "build <issue> dev -"         a red-teamed issue whose blockers are all done
//             "research <issue> dev -"      with nothing to build, an open research-needed issue
//
// Usage: node scripts/overnight/next-task.mjs <owner/repo> <builder|red-team> [skip-file]
import { checkState, reviewedCommit } from "./merge-checks.mjs";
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
// Always print four fields (mode, number, base, unused) so run.sh can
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

const closes = (pr) =>
  [...(pr.body ?? "").matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)].map((m) =>
    Number(m[1]),
  );
const prFor = new Map(); // issue number -> open PR that closes it
for (const pr of pulls) for (const n of closes(pr)) prFor.set(n, pr);

// Issues stay open until dev is promoted to main, so an issue whose PR is already
// merged into dev counts as done.
const inDev = new Set();
for (const pr of pages(`repos/${repo}/pulls?state=closed&base=dev`))
  if (pr.merged_at) for (const n of closes(pr)) inDev.add(n);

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
const openBlockers = (n) => blockers.get(n).filter((b) => openIssues.has(b) && !inDev.has(b));
const unblocks = (n) => [...blockers.values()].filter((b) => b.includes(n)).length;
const rank = (item) => {
  const r = RANK.findIndex((p) => has(item, p));
  return r === -1 ? RANK.length : r;
};
const order = (a, b) =>
  rank(a) - rank(b) || unblocks(b.number) - unblocks(a.number) || a.number - b.number;
const free = (item, kind) => !has(item, "claimed") && !skipped.has(`${kind}:${item.number}`);

if (role === "red-team") {
  // 0. PRs it has passed that can go into dev now (checks green, no conflicts known).
  const stale = new Set();
  for (const p of pulls.filter((p) => p.base.ref === "dev" && has(p, "red-teamed"))) {
    if (p.draft || has(p, "needs-changes") || !free(p, "pr")) continue;
    const pr = api(`repos/${repo}/pulls/${p.number}`);
    if (
      pr.state !== "open" ||
      pr.base.ref !== "dev" ||
      pr.draft ||
      !free(pr, "pr") ||
      !has(pr, "red-teamed") ||
      has(pr, "needs-changes") ||
      pr.mergeable == null
    )
      continue;
    if (!pr.mergeable) out("merge", pr.number, "dev", pr.head.sha);
    const sha = reviewedCommit(repo, pr.number);
    if (sha !== pr.head.sha) stale.add(pr.number);
    else if (checkState(repo, sha) === "green") out("merge", pr.number, "dev", sha);
  }

  // 1. Ready PRs waiting for review: unblock merges first.
  const prs = pulls
    .filter((p) => !p.draft && free(p, "pr"))
    .filter((p) => (!has(p, "red-teamed") || stale.has(p.number)) && !has(p, "needs-changes"))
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

  // 2. Issues that are ready to build: every blocker closed or merged into dev.
  //    Build-only mode (AGENTS.md): no red-team pass is needed first.
  const ready = issues
    .filter((i) => free(i, "issue"))
    .filter((i) => !i.labels.some((l) => NOT_BUILT.includes(l.name)))
    .filter((i) => !prFor.has(i.number) && !inDev.has(i.number))
    .filter((i) => openBlockers(i.number).length === 0)
    .sort(order);
  if (ready.length) out("build", ready[0].number, "dev");

  // 3. Nothing to build: research an open research-needed issue instead. These are
  //    worked even before the red team has reviewed them, so builders are never idle.
  const research = issues
    .filter((i) => has(i, "research-needed") && free(i, "issue"))
    .filter((i) => !["status:blocked", "status:needs-info"].some((l) => has(i, l)))
    .filter((i) => !prFor.has(i.number) && !inDev.has(i.number))
    .sort(order);
  if (research.length) out("research", research[0].number, "dev");
}
