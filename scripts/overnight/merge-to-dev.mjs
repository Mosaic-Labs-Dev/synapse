#!/usr/bin/env node
/* global process */
// Merges one pull request into `dev`, for the overnight runner (docs/agents/overnight-run.md).
// Agents never run this themselves; run.sh does, after the red team passes a PR.
// It only merges a PR that targets dev, is ready, is not labelled needs-changes, has an
// approving review from an account other than its author on its latest commit, and has
// green checks. Nothing ever merges into main this way.
//
// Exit codes: 0 merged, 3 not ready yet (try again later), 4 sent back (conflict),
// 1 refused or failed.
//
// Usage: node scripts/overnight/merge-to-dev.mjs <owner/repo> <pr>
import { execFileSync } from "node:child_process";

const [repo, num] = process.argv.slice(2);
if (!repo || !/^\d+$/.test(num ?? "")) {
  process.stderr.write("usage: merge-to-dev.mjs <owner/repo> <pr>\n");
  process.exit(1);
}
const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8" });
const api = (path) => JSON.parse(gh(path));
const say = (msg, code) => {
  process.stderr.write(`#${num}: ${msg}\n`);
  process.exit(code);
};

const pr = api(`repos/${repo}/pulls/${num}`);
const labels = pr.labels.map((l) => l.name);
if (pr.merged) say("already merged", 0);
if (pr.state !== "open") say("not open", 1);
if (pr.base.ref !== "dev") say(`targets ${pr.base.ref}, not dev; only dev is merged`, 1);
if (pr.draft) say("still a draft", 1);
if (labels.includes("needs-changes")) say("sent back by the red team", 1);
const latest = new Map();
for (const r of api(`repos/${repo}/pulls/${num}/reviews?per_page=100`))
  if (r.user && r.user.login !== pr.user.login && r.state !== "COMMENTED")
    latest.set(r.user.login, r);
if (![...latest.values()].some((r) => r.state === "APPROVED" && r.commit_id === pr.head.sha))
  say("no approval from another account on the latest commit", 3);

const runs = api(`repos/${repo}/commits/${pr.head.sha}/check-runs`).check_runs;
if (runs.length === 0 || runs.some((r) => r.status !== "completed")) say("checks still running", 3);
if (runs.some((r) => !["success", "skipped", "neutral"].includes(r.conclusion)))
  say("checks failed", 1);

if (pr.mergeable === null) say("GitHub is still computing mergeability", 3);
if (pr.mergeable === false) {
  gh("-X", "POST", `repos/${repo}/issues/${num}/labels`, "-f", "labels[]=needs-changes");
  gh(
    "-X",
    "POST",
    `repos/${repo}/issues/${num}/comments`,
    "-f",
    "body=This conflicts with `dev`. Merge `origin/dev` into the branch (don't rebase), resolve the conflict and run `npm run check`.",
  );
  say("conflicts with dev; sent back to a builder", 4);
}

// An explicit message keeps trailers and generated text out of the history.
const closes = [
  ...(pr.body ?? "").matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#\d+/gi),
].map((m) => m[0]);
gh(
  "-X",
  "PUT",
  `repos/${repo}/pulls/${num}/merge`,
  "-f",
  "merge_method=squash",
  "-f",
  `sha=${pr.head.sha}`,
  "-f",
  `commit_title=${pr.title} (#${num})`,
  "-f",
  `commit_message=${closes.join("\n")}`,
);
say("merged into dev", 0);
