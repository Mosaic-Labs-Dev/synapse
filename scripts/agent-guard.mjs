#!/usr/bin/env node
/* global process */
// Pre-tool hook for coding agents (Claude Code and Codex use the same hook format).
// Reads the tool call as JSON on stdin and blocks shell commands that would break
// the rules in AGENTS.md. Exit code 2 blocks the call; the message on stderr is
// shown to the agent. This is a guardrail, not a security boundary.
//
// Try it: echo '{"tool_input":{"command":"git push origin main"}}' | node scripts/agent-guard.mjs
import { execSync } from "node:child_process";

const RULES = [
  {
    test: (c) => /\bgit\s+push\b[^|;&]*(\s--force\b|\s-f\b|\s--force-with-lease\b|\s\+\S)/.test(c),
    why: "force-pushing is not allowed",
  },
  {
    test: (c) => /\bgit\s+push\b[^|;&]*(\s|:)(main|master)(\s|$)/.test(c),
    why: "pushing to main is not allowed; open a pull request",
  },
  {
    test: (c) => /\bgit\s+push\b/.test(c) && /^(main|master)$/.test(currentBranch()),
    why: "you are on main; create a branch before pushing",
  },
  {
    test: (c) =>
      /\bgit\s+(reset\s+--hard|clean\s+-[a-z]*f|checkout\s+--\s+\.|restore\s+\.)/.test(c),
    why: "destructive reset or clean; stash or commit to a branch instead",
  },
  {
    test: (c) => /\bgit\s+(filter-branch|filter-repo)\b/.test(c),
    why: "rewriting history is not allowed",
  },
  {
    test: (c) =>
      /\bgh\s+pr\s+merge\b/.test(c) ||
      /\bgh\s+api\b.*\/pulls\/\d+\/merge\b/.test(c) ||
      /\bauto_merge\b/.test(c),
    why: "agents don't merge pull requests; a maintainer does",
  },
  {
    test: (c) =>
      /\bgh\s+label\s+(create|edit|delete)\b/.test(c) ||
      /\bgh\s+api\b.*\/(protection|rulesets)\b/.test(c) ||
      /setup-(labels|repo-settings)\.sh/.test(c),
    why: "changing labels or repo settings needs a maintainer",
  },
  {
    test: (c) =>
      /co-authored-by:\s*(claude|codex|chatgpt|copilot)|noreply@anthropic\.com|generated (with|by) \[?(claude|codex)|claude\.ai\/code|chatgpt\.com\/codex|claude-projects-attribution/i.test(
        c,
      ),
    why: "AI attribution (co-author trailers, 'Generated with' lines, session links) is not allowed; author everything as the person you work for",
  },
  {
    test: (c) =>
      /(^|[\s;&|<>])(cat|less|more|head|tail|cp|source|\.)\s+\S*\.env(\.[a-z]+)?(\s|$)/.test(c) &&
      !/\.env\.example/.test(c),
    why: "reading .env files is not allowed; secrets stay out of the session",
  },
];

function currentBranch() {
  try {
    return execSync("git rev-parse --abbrev-ref HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let command = "";
  try {
    command = String(JSON.parse(raw)?.tool_input?.command ?? "");
  } catch {
    process.exit(0); // Not a tool call we understand: let the tool's own checks decide.
  }
  const broken = RULES.find((r) => r.test(command));
  if (broken) {
    process.stderr.write(
      `Blocked by scripts/agent-guard.mjs: ${broken.why}. See AGENTS.md. Stop and report instead of working around this.\n`,
    );
    process.exit(2);
  }
  process.exit(0);
});
