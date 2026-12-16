#!/usr/bin/env node
/* global process */
// Picks the next task for an unattended agent, by role (docs/agents/overnight-run.md).
// Prints one line "<mode> <number> <base> -" ("-" where empty; the last field is unused), or nothing
// when there is no work for this role right now. Read-only: it only calls `gh api`.
//
// Work lands in the `dev` branch; a maintainer promotes dev to main.
//
//   red-team: "merge <pr> dev -"            a PR into dev, approved by another account, green checks
//             "review-pr <pr> - -"          a ready PR not yet red-teamed
//             "review-issue <issue> - -"    an issue not yet red-teamed (any kind)
//   builder:  "fix-pr <pr> <branch> -"      a PR the red team sent back (needs-changes)
//             "build <issue> dev -"         a red-teamed issue whose blockers are all done
//             "research <issue> dev -"      with nothing to build, an open research-needed issue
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

// dev and main require one approving review, and GitHub doesn't let an account approve
// its own PR. So a red team on the builders' account reviews and labels, and a red team
// on its own account also approves; a PR merges into dev once someone else approved it.
const me = api("user").login;
const approved = (p) => {
  const latest = new Map(); // reviewer -> latest review
  for (const r of pages(`repos/${repo}/pulls/${p.number}/reviews`))
    if (r.user && r.user.login !== p.user.login && r.state !== "COMMENTED")
      latest.set(r.user.login, r);
  return [...latest.values()].some((r) => r.state === "APPROVED" && r.commit_id === p.head.sha);
};

if (role === "red-team") {
  // 0. Approved PRs that can go into dev now (checks green, no conflicts known).
  for (const p of pulls.filter((p) => p.base.ref === "dev")) {
    if (p.draft || has(p, "needs-changes") || !free(p, "pr") || !approved(p)) continue;
    const runs = api(`repos/${repo}/commits/${p.head.sha}/check-runs`).check_runs;
    const green =
      runs.length > 0 &&
      runs.every(
        (r) => r.status === "completed" && ["success", "skipped", "neutral"].includes(r.conclusion),
      );
    if (green) out("merge", p.number, "dev");
  }

  // 1. Ready PRs waiting for review: unblock merges first. A red team that can approve
  //    (not the PR's author) also reviews PRs already labelled red-teamed but not approved.
  const prs = pulls
    .filter((p) => !p.draft && free(p, "pr") && !has(p, "needs-changes"))
    .filter((p) => (p.user.login === me ? !has(p, "red-teamed") : !approved(p)))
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

  // 2. Red-teamed issues that are ready to build: every blocker closed or merged into dev.
  const ready = issues
    .filter((i) => has(i, "red-teamed") && free(i, "issue"))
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
