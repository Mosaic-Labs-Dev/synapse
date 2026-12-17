# Red-team review

> **Paused.** The project is in [build-only mode](../../AGENTS.md#current-mode-build-only): nobody red-teams issues or PRs for now. This guide is kept for when reviews resume.

Any issue and any PR can be red-teamed: issues before anyone builds them (including epics, decision reviews and questions, which are reviewed but not built), and PRs before they are marked ready. The question throughout is **"where did this come from?"** Issues need it as much as code: their goals, "Done when" lists and research findings carry values and claims that the work will then take for granted.

## How deep to go

There is no fixed depth. Decide it from what is at stake, and say in the output what depth you chose and why.

- **Go deep** when a value or claim drives what the tutor does for students (selection, marking, the student model, exam weights), when other issues depend on it (`critical-path`, many `Blocked by` links), when it is a decision a person will make from your findings, or when it can't easily be changed later. Deep means research: find the primary sources and read what they actually report, look for evidence against as well as for, check whether the population and setting match ours, and measure from our own data (the simulator, extracted maps, past papers) where you can.
- **Stay light** for low-stakes or easily reversed work (docs wording, tooling, display-only values): check the obvious claims and values and move on.
- If going deep would take far longer than the issue itself, do what the stakes justify now and open a `research-needed` issue for the rest.

The lists below are prompts for what to look at, not a checklist to fill in. Skip what doesn't apply and add what does.

## Red-teaming an issue

Read the issue as if someone else wrote it. Things worth questioning:

- **Values** it asks for or assumes (a threshold, a weight, a time, a size). Are they in `docs/parameters.md` with a source, or the subject of a `research-needed` issue?
- **Claims** about learning, students, exams, models or performance. Is there a source, and does it say that?
- **Assumptions** in the goal or "Done when". Would the work still be right if they were false?
- **Fit with the design.** Does it agree with the accepted ADRs it touches? Is it the right size? Are its dependencies complete?
- **Research findings** in the issue: does each source exist and report what the issue says, for a comparable population and setting?
- **For an epic, decision or question:** are the options and their evidence complete and fair? What is missing that a person would need to decide?

Post the table (format below) on the issue, headed `Red team (issue)`. Then:

- **Issues to be built:** fix what's wrong in the issue text and say what changed; open a `research-needed` issue for what needs evidence, with a `Blocked by #N` line if the work can't go ahead without it. Don't build while any row is unsupported.
- **Epics, decisions and questions:** comment only. Don't edit the text or the dependencies; people own these. Open `research-needed` issues for gaps worth researching and link them.
- If nothing is unsupported, add the `red-teamed` label.

## Red-teaming a pull request

Run it on the diff (`git diff origin/dev...HEAD`, or against whatever branch the PR targets), not on your memory of what you meant. Ideally a separate agent runs it: in Claude Code, the `red-team` subagent; in an unattended run, a separate red-team agent (see [overnight-run.md](overnight-run.md)).

Things worth questioning in a diff:

- **Numbers:** literals other than 0, 1, indexes and unit conversions. Do they have a `docs/parameters.md` row with a source?
- **Claims** in ADRs, comments, docstrings and the PR body. Is there a source, and does it say that?
- **Assumptions** the code takes for granted (independence, distributions, input shapes, that a model's output is right, how students behave). Stated in an ADR? Tested, or marked untested?
- **Design drift** from accepted ADRs, dropped ideas coming back, or hosted, account or telemetry behaviour ([ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md)).
- **Shared-core breaks:** logic in one app's adapter that the other app would need ([ADR-0064](../decisions/0064-share-everything-thin-platform-adapters.md)).
- **Store rules:** UUIDv7 IDs, `learner_id` and UTC time, portable types, no edits to merged migrations ([ADR-0069](../decisions/0069-sqlite-store-portable-to-postgres.md)).
- **Tests:** "Done when" items with no test, tests of the implementation rather than the behaviour, skipped or loosened tests.
- **Scope:** changes the issue didn't need.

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
Depth: <light | deep>, because <what is at stake>

| # | Where | What | Where did it come from? | Verdict |
|---|---|---|---|---|
| 1 | core/src/selector/score.ts:42 | threshold 0.8 | parameters.md C52, team judgement, unverified | Ticketed #123 |
| 2 | ADR-0074 "spacing doubles retention" | claim | no source given | Fixed: cited Cepeda et al. 2006, doi:10.1037/0033-2909.132.3.354 |

Unsupported: 0
```

If there are no findings, say so and list what you checked. An empty table with no explanation doesn't count.
