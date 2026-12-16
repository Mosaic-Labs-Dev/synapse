# Red-team review

Every issue gets a red-team pass before anyone builds it, and every PR gets one before it is marked ready. The question for every line is **"where did this come from?"** Issues need it too: their goals, "Done when" lists and research findings carry values and claims that the code will then take for granted.

## Red-teaming an issue

Before planning, read the issue as if someone else wrote it and flag:

1. **Values** the issue asks for or assumes (a threshold, a weight, a time, a size). Is each in `docs/parameters.md` with a source, or the subject of a `research-needed` issue?
2. **Claims** about learning, students, exams, models or performance. Is there a source, and does it say that?
3. **Assumptions** in the goal or the "Done when" list. Would the work still be right if they were false?
4. **Fit with the design.** Does it agree with the accepted ADRs it touches? Is it one issue's worth of work? Are its `Blocked by` lines complete?
5. **Research findings**, for a `research-needed` issue or any issue that summarises research: does each cited source exist and actually report what the issue says, for a comparable population and setting?

Post the table (format below) on the issue, headed `Red team (issue)`. Then:

- **Fixed** rows: edit the issue text so it is right, and say what changed.
- **Ticketed** rows: open a `research-needed` (or `type:decision-review`) issue and add `Blocked by #N` to this issue if the work can't be done without it.
- If any row is still **unsupported**, don't build. Follow "When blocked" in AGENTS.md.
- If nothing is unsupported, add the `red-teamed` label to the issue.

## Red-teaming a pull request

Run it on the diff (`git diff origin/main...HEAD`, or against the base branch when stacked), not on your memory of what you meant. Ideally a separate agent runs it: in Claude Code, the `red-team` subagent; in an unattended run, a reviewer from a different tool than the one that wrote the code (see [overnight-run.md](overnight-run.md)).

### What to flag in a diff

Go through the diff and list every one of these:

1. **Numbers.** Every literal that isn't 0, 1, an index or a unit conversion: thresholds, weights, priors, limits, timeouts, defaults, sample sizes. Does it have a row in `docs/parameters.md`? Does that row cite a source?
2. **Claims.** Every statement in an ADR, comment, docstring or PR body that says something is true about learning, students, exams, models or performance. Is there a link or DOI? Does the source actually say that?
3. **Assumptions.** Things the code takes for granted: independence, distributions, input shapes, that a model's output is correct, that a student behaves a certain way. Is it stated in an ADR? Is it tested or marked as untested?
4. **Design drift.** Anything that contradicts or quietly extends an accepted ADR, reintroduces a dropped idea, or adds hosted, account or telemetry behaviour ([ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md)).
5. **Shared-core breaks.** Logic placed in one app's adapter that the other app would need ([ADR-0064](../decisions/0064-share-everything-thin-platform-adapters.md)).
6. **Store rules.** IDs that aren't UUIDv7, rows without `learner_id` or UTC time, non-portable types, edited merged migrations ([ADR-0069](../decisions/0069-sqlite-store-portable-to-postgres.md)).
7. **Tests.** "Done when" items with no test; tests that assert the implementation rather than the behaviour; skipped or loosened tests.
8. **Scope.** Changes not needed for the issue.

## Verdicts

Each finding gets one verdict:

- **Supported:** a source or the maths backs it. Give the link or parameter ID.
- **Fixed:** changed in this PR.
- **Ticketed:** a `research-needed`, `type:decision-review` or `type:bug` issue now exists. Give the number.
- **Unsupported:** none of the above. A PR with any unsupported row is not ready.

## Output

Post this on the PR (or, for an issue, on the issue) as a comment, then add the `red-teamed` label if there are no unsupported rows:

```
Red team

| # | Where | What | Where did it come from? | Verdict |
|---|---|---|---|---|
| 1 | core/src/selector/score.ts:42 | threshold 0.8 | parameters.md C52, team judgement, unverified | Ticketed #123 |
| 2 | ADR-0074 "spacing doubles retention" | claim | no source given | Fixed: cited Cepeda et al. 2006, doi:10.1037/0033-2909.132.3.354 |

Unsupported: 0
```

If there are no findings, say so and list what you checked. An empty table with no explanation doesn't count.
