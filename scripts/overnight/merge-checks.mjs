// The scheduler and the final merge must apply the same checks to the same revision.
import { execFileSync } from "node:child_process";

function pages(path) {
  return JSON.parse(
    execFileSync("gh", ["api", path, "--paginate", "--slurp"], { encoding: "utf8" }),
  );
}

export function reviewedCommit(repo, number) {
  const comments = pages(`repos/${repo}/issues/${number}/comments`).flat();
  const review = comments.findLast(
    (c) =>
      ["OWNER", "MEMBER", "COLLABORATOR"].includes(c.author_association) &&
      c.body.split(/\r?\n/)[0] === "Red team (PR)",
  );
  return review?.body.split(/\r?\n/)[1]?.match(/^Passed commit: ([a-f0-9]+)$/)?.[1];
}

export function checkState(repo, sha) {
  const runs = pages(`repos/${repo}/commits/${sha}/check-runs`).flatMap((page) => page.check_runs);
  if (!runs.some((r) => r.name === "check") || runs.some((r) => r.status !== "completed"))
    return "pending";
  return runs.every((r) =>
    r.name === "check"
      ? r.conclusion === "success"
      : ["success", "skipped", "neutral"].includes(r.conclusion),
  )
    ? "green"
    : "failed";
}
