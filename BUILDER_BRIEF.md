# Brief: bring PR #646 (study attempts consistent with rubrics, issue #253) up to date with dev

Code change. Branch `fix/253-attempt-consistency` (check the real name with `gh api repos/Mosaic-Labs-Dev/vanilla/pulls/646 --jq .head.ref`) holds the original author's work; this branch is cut from current dev.

1. EDGE CASES FIRST. Before merging or fixing anything, read the PR diff, ADR-0135 on that branch, and every caller of the attempt write boundary on dev (`packages/core/src/db/attempt-store.ts`, `tutor-log.ts` and everything that calls them, including MCP tools, web routes and the study loop, plus #769 changes). The rule is: if any part result, total or marking confidence is stored, all rubric parts must have a result; a total must equal the sum of score x available points; an entirely ungraded answer is allowed; the rubric is frozen after the first answer. List the edge cases that could break callers: callers that send partial part results, skipped parts, MCQ and numerical marking in code, multiple parts, retries, closed sessions and clock recovery. Write a failing test for each real edge case you find BEFORE changing code, and put the list in the PR description.
2. `git fetch origin <that branch>` then `git merge --no-edit origin/<that branch>`. Never rebase.
3. Resolve conflicts keeping both sides. Renumber NEW items only: ADR number (0135 may be taken), parameter IDs and anchors, migration numbers (none expected). Fix links.
4. Fix callers that would now break (for example by recording a skipped part as an explicit zero) without loosening the rule. If a fix is bigger than a few lines per caller, stop and list it for a person instead.
5. Read the PR comments (`gh issue view 646 --comments`) and make small clear fixes only.
6. No invented values; anything without a source stays TBD with a row in `docs/parameters.md`.
7. `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.

Final message: edge cases found and tested, callers changed, anything renumbered, anything left for a person.
