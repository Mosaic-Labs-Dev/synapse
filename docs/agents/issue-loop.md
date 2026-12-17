# Working an issue

The rules are in [AGENTS.md](../../AGENTS.md). This is the procedure, step by step.

> **Build-only mode.** The project is in [build-only mode](../../AGENTS.md#current-mode-build-only): skip the red-team steps (3 and 7), build any eligible issue without waiting for `red-teamed`, and merge your own PR into `dev` once CI is green. Anything uncertain becomes an open issue, not a stop.

## 1. Pick and claim

Eligible issues are open, unassigned or assigned to the person you work for, labelled `size:S` or `size:M`, and every issue in their `Blocked by #N` lines (or GitHub's "blocked by" relationship) is closed or has its PR merged into `dev` ([the dev branch](overnight-run.md#the-dev-branch)). Take them in this order:

1. `P0`, then `critical-path`, then `P1`, then `P2`. Skip `P3` unless told otherwise.
2. Within a priority, issues that unblock the most other open issues first.
3. Then the lowest issue number.

Skip and comment on an issue that has no "Done when" criteria, or is `size:L` (split it first, or ask for it to be split). Never take an issue that has an open PR linked to it.

Claiming means: comment `Working on this.` on the issue, then create the branch and open a draft PR after the first push. In an unattended run, `scripts/overnight/next-task.mjs` picks the task and `claim.mjs` claims it for you, and you take only the one you were given ([overnight-run.md](overnight-run.md)).

## 2. Read first

Before writing code, read and list in your plan:

- the issue and every issue and PR it links;
- every ADR it links, and the ADRs for its area (search `docs/decisions/README.md` for the area);
- the rows in `docs/parameters.md` for every value you will touch;
- the code you will change and its tests.

If an accepted ADR and the issue disagree, the ADR wins. Stop, comment on the issue, and open a `type:decision-review` issue.

## 3. Note what's uncertain

Paused in build-only mode: don't red-team the issue. If a value or claim it relies on has no source, open a `research-needed` issue, link it, and carry on with the value marked `TBD`.

## 4. Plan

Post the plan as the first comment on the draft PR:

```
Plan
- Change: <files and what changes>
- Tests: <what proves each "Done when" item>
- Values: <each value, its parameter ID, and its source> (or "none")
- Shared core: <where it lives, and why, if not in packages/core>
- Out of scope: <things noticed but not done, with new issue numbers>
```

## 5. Build

- Branch `<type>/<issue>-<short-name>` from the latest `dev`, and open the PR against `dev` (`gh pr create --draft --base dev`).
- Shared core first; adapters stay thin ([ADR-0064](../decisions/0064-share-everything-thin-platform-adapters.md)).
- Every value comes from `docs/parameters.md` or `tunables.yaml`. No unexplained literals in logic.
- New decisions get an ADR in the same PR (copy `docs/decisions/0000-template.md`, take the next free number on `main`). New or changed values get a parameter row in the same PR.
- Schema changes are new numbered migrations, numbered above the highest one on `dev` (ADR-0148).
- Push often. Messy commits are fine; the PR title is what lands.

## 6. Verify

- `npm run check` passes.
- Each "Done when" item is covered by a test or a stated manual check.
- If behaviour changed, the README or docs changed in the same PR.

## 7. Red-team the PR

Paused in build-only mode: skip this step.

## 8. Hand off

- Mark the PR ready. Once its checks are green, merge it into `dev` with `node scripts/overnight/merge-to-dev.mjs <owner/repo> <pr>`. If it conflicts with `dev`, merge `origin/dev` into the branch (never rebase), run `npm run check`, push and try again. Never merge into `main`.
- Post the report from AGENTS.md on the issue.
- Start the next issue from the latest `dev`, never from your last branch.

## When blocked

- **Missing value or evidence:** open a `research-needed` issue ([research-needed.md](research-needed.md)) and finish the code with the value read from `tunables.yaml` and the parameter row marked `TBD`. The issue stays open for tracking.
- **Waiting on another issue:** add `Blocked by #N` to the issue body, comment, stop.
- **CI fails on something you didn't change:** open a `type:bug` issue with the log, comment, stop. If `main` itself is red, that's `P0`.
- **Can't finish:** push the work in progress to the draft PR, comment where it stands, and post the report with `Status: stopped`.

Never work around a block by guessing, widening scope, or changing tests, CI or settings.

## Judgement calls

Values are never guessed (see When blocked). Other choices the ADRs and docs don't settle, such as a module boundary, an API shape or an implementation approach, can go ahead with your best recommendation, as long as you make them easy to undo:

1. Keep the choice in one module or one commit, so reverting it is small.
2. Open a `type:decision-review` issue with: the decision, the options, your recommendation and why, the evidence, what you built, the PRs and branches affected, and **exactly how to roll it back**.
3. Link it from the PR. Any ADR you write for it stays `Proposed`.

If an issue contradicts an accepted ADR, that is not a judgement call: stop and open a decision-review issue.

## Answering the red team

When the red team sends a PR back (`needs-changes`), answer each unsupported row on its merits, with evidence: code, tests, data or sources.

- **It's right:** fix it in the PR.
- **It needs evidence nobody has yet:** open a `research-needed` issue and link it.
- **You disagree:** reply under the review with a short rebuttal that cites the evidence. Don't give in to avoid an argument, and don't dismiss a point without a reason.
- **It's a real judgement call, or the same point has gone two rounds:** open a `type:decision-review` issue that states both sides, link it, and move on.

Then run `npm run check`, push, remove `needs-changes` and `red-teamed`, and post a comment starting with `Status: ready for red team` that lists what changed and which points you contest. Record lasting outcomes in the relevant ADR or doc.

## Time

Record how many minutes the issue took in the report. These records are how the size estimates get checked against reality; nobody has to guess them.
