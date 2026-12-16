#!/usr/bin/env node
/* global process */
// Claims or releases an issue or PR for one agent, so agents sharing one GitHub
// account never work on the same thing (docs/agents/overnight-run.md).
//
// claim:   adds the `claimed` label and a "Claimed by <agent>" comment, then checks
//          that this agent's comment is the oldest claim. Exit 0 if it won, 1 if
//          another agent got there first (its own comment is then removed).
// release: removes this agent's claim comment, and the label if no claim is left.
//
// Usage: node scripts/overnight/claim.mjs <owner/repo> <number> <agent-id> <claim|release>
import { execFileSync } from "node:child_process";

const [repo, number, agent, action] = process.argv.slice(2);
if (!repo || !number || !agent || !["claim", "release"].includes(action)) {
  process.stderr.write("usage: claim.mjs <owner/repo> <number> <agent-id> <claim|release>\n");
  process.exit(2);
}
const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8" });
const PREFIX = "Claimed by ";

const claims = () =>
  JSON.parse(gh(`repos/${repo}/issues/${number}/comments?per_page=100`))
    .filter((c) => c.body.startsWith(PREFIX))
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
const mine = (c) => c.body.split("\n")[0] === `${PREFIX}${agent}`;
const removeMine = () => {
  for (const c of claims().filter(mine))
    gh("-X", "DELETE", `repos/${repo}/issues/comments/${c.id}`);
};

if (action === "claim") {
  gh("-X", "POST", `repos/${repo}/issues/${number}/labels`, "-f", "labels[]=claimed");
  gh("-X", "POST", `repos/${repo}/issues/${number}/comments`, "-f", `body=${PREFIX}${agent}`);
  const first = claims()[0];
  if (first && mine(first)) process.exit(0);
  removeMine();
  process.exit(1);
}

removeMine();
if (claims().length === 0) {
  try {
    gh("-X", "DELETE", `repos/${repo}/issues/${number}/labels/claimed`);
  } catch {
    // Already gone.
  }
}
