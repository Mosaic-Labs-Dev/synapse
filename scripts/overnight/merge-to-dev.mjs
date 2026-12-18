#!/usr/bin/env node
/* global process */
// Merges one pull request into `dev`. In build-only mode (AGENTS.md) a builder runs it
// on its own PR once CI is green; no approval or red-team label is needed.
// It only merges a PR that targets dev, is ready (not a draft) and has green checks.
// Nothing ever merges into main this way.
//
// Exit codes: 0 merged, 3 not ready yet (try again later), 4 sent back (conflict),
// 1 refused or failed.
//
// Usage: node scripts/overnight/merge-to-dev.mjs <owner/repo> <pr> [reviewed-sha]
import { checkState, reviewedCommit } from "./merge-checks.mjs";
import { execFileSync } from "node:child_process";

const [repo, num, expectedSha] = process.argv.slice(2);
if (!repo || !/^\d+$/.test(num ?? "")) {
  process.stderr.write("usage: merge-to-dev.mjs <owner/repo> <pr> [reviewed-sha]\n");
  process.exit(1);
}
const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8" });
const api = (path) => JSON.parse(gh(path));
const say = (msg, code) => {
  process.stderr.write(`#${num}: ${msg}\n`);
  process.exit(code);
};

const pr = api(`repos/${repo}/pulls/${num}`);
if (pr.merged) say("already merged", 0);
if (pr.state !== "open") say("not open", 1);
if (pr.base.ref !== "dev") say(`targets ${pr.base.ref}, not dev; only dev is merged`, 1);
if (pr.draft) say("still a draft", 1);

const labelled = (name) => pr.labels.some((label) => label.name === name);
if (labelled("needs-changes")) say("changes requested", 1);
if (expectedSha !== undefined && (!labelled("red-teamed") || pr.head.sha !== expectedSha))
  say("review no longer applies", 1);

if (pr.mergeable == null) say("GitHub is still computing mergeability", 3);
// A conflict is only reported. It is not labelled needs-changes: that label means a
// reviewer asked for changes, and it would block the merge after the conflict is fixed.
if (pr.mergeable === false) {
  gh(
    "-X",
    "POST",
    `repos/${repo}/issues/${num}/comments`,
    "-f",
    "body=This conflicts with `dev`. Merge `origin/dev` into the branch (don't rebase), resolve the conflict and run `npm run check`.",
  );
  say("conflicts with dev; sent back to a builder", 4);
}

// Direct builder merges need no review. A review-based merge must still
// match the checkout recorded by the reviewer, even after dispatch.
const sha = labelled("red-teamed") ? reviewedCommit(repo, num) : pr.head.sha;
if (!sha || sha !== pr.head.sha) say("head has not passed review", 1);
const checks = checkState(repo, sha);
if (checks === "pending") say("waiting for checks", 3);
if (checks === "failed") say("checks failed", 1);

// An explicit message keeps trailers and generated text out of the history.
const closes = [
  ...(pr.body ?? "").matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#\d+/gi),
].map((m) => m[0]);
const result = JSON.parse(
  gh(
    "-X",
    "PUT",
    `repos/${repo}/pulls/${num}/merge`,
    "-f",
    "merge_method=squash",
    "-f",
    `sha=${sha}`,
    "-f",
    `commit_title=${pr.title} (#${num})`,
    "-f",
    `commit_message=${closes.join("\n")}`,
  ),
);
if (!result.merged) say("merge refused", 1);
say("merged into dev", 0);
