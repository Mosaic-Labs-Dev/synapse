import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const scripts = join(import.meta.dirname, "../../../scripts/overnight");
const sha = "a".repeat(40);
const check = { name: "check", status: "completed", conclusion: "success" };
const review = { author_association: "MEMBER", body: `Red team (PR)\nPassed commit: ${sha}\n` };
const pr = {
  number: 7,
  title: "fix(infra): test",
  state: "open",
  base: { ref: "dev" },
  head: { sha },
  labels: [{ name: "red-teamed" }],
  mergeable: true,
};
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "overnight-"));
  // Run the real commands against an offline repository. A second merge attempt
  // stops the stub so a regression cannot keep the runner alive indefinitely.
  writeFileSync(
    join(dir, "gh"),
    `#!/bin/sh
echo "$*" >> calls
case "$*" in
  *'/issues?state=open'*) printf %s "$ISSUES" ;;
  *'/issues?state=closed'*) printf %s "$CLOSED" ;;
  *'/pulls?state=closed'*) printf %s "$MERGED" ;;
  *'/issues/4/comments'*) printf %s "$REVIEWS" ;;
  *graphql*) printf %s "$EDIT" ;;
  *claimed*) touch lane/STOP; exit 1 ;;
  *'/pulls/7/merge'*) test "$(grep -c /merge calls)" -eq 1 || touch lane/STOP; exit 1 ;;
  *'/pulls/7'*) echo "$PR" ;;
  *'/pulls?state=open'*) echo "[$PR]" ;;
  *'/check-runs'*--slurp*) echo "[{\\"check_runs\\":$RUNS}]" ;;
  *'/check-runs'*) echo "{\\"check_runs\\":$RUNS}" ;;
  *'/comments'*) printf %s "[$COMMENTS]" ;;
  *) echo '[]' ;;
esac
`,
    { mode: 0o755 },
  );
  for (const name of ["git", "codex"])
    writeFileSync(join(dir, name), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(
  script: string,
  args: string[],
  pull: object = pr,
  runs: object[] = [check],
  comments: object[] = [review],
  fixtures: NodeJS.ProcessEnv = {},
) {
  const result = spawnSync(
    script.endsWith(".sh") ? "bash" : process.execPath,
    [join(scripts, script), ...args],
    {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: dir + ":" + process.env.PATH,
        VANILLA_AGENT_STATE: dir,
        VANILLA_REPO: "o/r",
        PR: JSON.stringify(pull),
        RUNS: JSON.stringify(runs),
        COMMENTS: JSON.stringify(comments),
        ISSUES: "[]",
        CLOSED: "[]",
        MERGED: "[]",
        ...fixtures,
      },
    },
  );
  return { ...result, calls: readFileSync(join(dir, "calls"), "utf8") };
}
const merge = ["o/r", "7"];
const pick = ["o/r", "red-team"];

it("requires a successful check job in both paths and retains the other checks", () => {
  for (const runs of [
    [{ ...check, name: "title" }],
    [{ ...check, conclusion: "skipped" }],
    [{ ...check, conclusion: "neutral" }],
    [check, { ...check, name: "title", conclusion: "failure" }],
  ]) {
    expect(run("next-task.mjs", pick, pr, runs)).toMatchObject({ status: 0, stdout: "" });
    expect(run("merge-to-dev.mjs", merge, pr, runs).calls).not.toContain("/merge");
  }
});
it("sends conflicts back before waiting for checks and defers unknown mergeability", () => {
  const unknown = { ...pr, mergeable: null };
  expect(run("next-task.mjs", pick, unknown).stdout).toBe("");
  expect(run("merge-to-dev.mjs", merge, unknown).status).toBe(3);
  const conflict = { ...pr, mergeable: false };
  expect(run("next-task.mjs", pick, conflict, []).stdout).toMatch(/^merge 7 /);
  const result = run("merge-to-dev.mjs", merge, conflict, []);
  expect(result.status).toBe(4);
  // A conflict is reported with a comment, never labelled needs-changes.
  expect(result.calls).not.toContain("labels[]=needs-changes");
  expect(result.calls).toContain("conflicts with `dev`");
  expect(result.calls).not.toContain("check-runs");
});
it("requests a fresh review after a push and refuses a stale or untrusted pass", () => {
  const pushed = { ...pr, head: { sha: "b".repeat(40) } };
  expect(run("next-task.mjs", pick, pushed).stdout).toMatch(/^review-pr 7 /);
  expect(run("merge-to-dev.mjs", merge, pushed).calls).not.toContain("/merge");
  expect(
    run("merge-to-dev.mjs", merge, pr, [check], [{ ...review, author_association: "NONE" }]).calls,
  ).not.toContain("/merge");
  expect(run("merge-to-dev.mjs", [...merge, sha], { ...pushed, labels: [] }).calls).not.toContain(
    "/merge",
  );
});
it("keeps the direct build-only command available without a review", () => {
  expect(run("merge-to-dev.mjs", merge, { ...pr, labels: [] }, [check], []).calls).toContain(
    `/merge -f merge_method=squash -f sha=${sha}`,
  );
});
it("pins the reviewed revision and skips a refused merge without posting claims", () => {
  const result = run("run.sh", ["codex", "red-team", "lane"]);
  expect(result.status).toBe(0);
  expect(result.calls.match(/\/merge /g)).toHaveLength(1);
  expect(result.calls).toContain(`sha=${sha}`);
  expect(result.calls).not.toContain("POST");
  expect(readFileSync(join(dir, "lane/skip"), "utf8")).toBe("pr:7\n");
});

const before = "2026-12-15T00:00:00Z";
const after = "2026-12-17T00:00:00Z";
const epic = {
  node_id: "epic",
  number: 4,
  body: "Depends on #3",
  updated_at: after,
  labels: [{ name: "type:epic" }, { name: "needs-changes" }],
};
const issueReview = {
  author_association: "MEMBER",
  body: "Red team (issue)\nPending decision #294",
  created_at: "2026-12-16T00:00:00Z",
};
const decision = { number: 294, labels: [{ name: "type:decision-review" }] };
const edit = (lastEditedAt: string | null) => JSON.stringify({ data: { node: { lastEditedAt } } });
function pickIssue(fixtures: NodeJS.ProcessEnv = {}) {
  return run("next-task.mjs", pick, { ...pr, draft: true }, [], [], {
    ISSUES: JSON.stringify([epic]),
    REVIEWS: JSON.stringify([issueReview]),
    CLOSED: JSON.stringify([{ number: 3, closed_at: before, labels: [] }]),
    EDIT: edit(null),
    ...fixtures,
  });
}

it("skips an unchanged epic after its latest review, even with later comments and label changes", () => {
  const reviews = [
    { ...issueReview, created_at: before },
    issueReview,
    { body: "Still waiting", created_at: after },
  ];
  const next = { number: 5, labels: [] };
  expect(
    pickIssue({
      ISSUES: JSON.stringify([epic, next]),
      REVIEWS: JSON.stringify(reviews),
      EDIT: edit(issueReview.created_at),
    }),
  ).toMatchObject({ status: 0, stdout: "review-issue 5 - -\n" });
  expect(pickIssue()).toMatchObject({ status: 0, stdout: "" });
});

it("allows a first review or an edit after review, but still waits on open blockers", () => {
  for (const fixtures of [{ REVIEWS: "[]" }, { EDIT: edit(after) }]) {
    expect(pickIssue(fixtures)).toMatchObject({ status: 0, stdout: "review-issue 4 - -\n" });
  }
  expect(
    pickIssue({
      ISSUES: JSON.stringify([epic, { number: 3, labels: [{ name: "claimed" }] }]),
      EDIT: edit(after),
    }),
  ).toMatchObject({ status: 0, stdout: "" });
});

it("revisits a resolved blocker or decision linked only in the last review", () => {
  for (const fixtures of [
    { CLOSED: JSON.stringify([{ ...decision, closed_at: after }]) },
    {
      ISSUES: JSON.stringify([
        epic,
        { number: 8, labels: [{ name: "research-needed" }, { name: "claimed" }] },
      ]),
      REVIEWS: JSON.stringify([
        { ...issueReview, body: "Red team (issue)\nhttps://github.com/o/r/issues/8" },
      ]),
      MERGED: JSON.stringify([{ body: "Closes #8", merged_at: after }]),
    },
    { CLOSED: JSON.stringify([{ number: 3, closed_at: after, labels: [] }]) },
    { MERGED: JSON.stringify([{ body: "Closes #3", merged_at: after }]) },
  ]) {
    expect(pickIssue(fixtures)).toMatchObject({ status: 0, stdout: "review-issue 4 - -\n" });
  }
  expect(pickIssue({ CLOSED: JSON.stringify([{ ...decision, closed_at: before }]) })).toMatchObject(
    { status: 0, stdout: "" },
  );
});
