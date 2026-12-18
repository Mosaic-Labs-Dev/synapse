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
  expect(result.calls).toContain("labels[]=needs-changes");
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
