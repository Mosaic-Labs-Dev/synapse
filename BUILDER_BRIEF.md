# Brief: bring PR #333 (explain missed rubric parts after marking, issue #163) up to date with dev

Code change. Branch `feat/163-missed-parts` holds the original author's work; this branch is cut from current dev. The branch is far behind dev and marking has changed a lot (see ADRs 0039, 0074, 0076 and the marking code on dev, including MCQ and numerical marking in code, #268, #752, #769).

1. `git fetch origin feat/163-missed-parts` then `git merge --no-edit origin/feat/163-missed-parts`. Never rebase. Keep the author's commits. Resolve conflicts keeping both sides.
2. Renumber NEW items only: the ADR (0097 may be taken, check `docs/decisions/`), parameter IDs and anchors, tunables keys. Fix links.
3. Integrate with the CURRENT marking schemas: the explanation step must keep the original scores, marking confidence, diagnoses and full-credit feedback unchanged and only add explanations for parts that missed credit. Make it work with how marking results look on dev now, and with the shared explanation-related code already there (read `packages/core/src/marking/` first). Do not duplicate what dev already provides.
4. Read every review comment on #333 (`gh issue view 333 --comments`, plus the review text via `gh api repos/Mosaic-Labs-Dev/vanilla/pulls/333/reviews`) and address each point that is still valid after the update. Add a test for each. Feedback was overlooked while the branch drifted, so list every review point and how you handled it in the PR description.
5. Check edge cases before finishing: a perfect answer (no explanation call), all parts missed, partial credit, choice items with a keyed option, numerical answers, duplicate items, a failed or malformed model reply (retry, then fail cleanly without changing scores), no network or key.
6. No invented values; anything without a source stays TBD with a `docs/parameters.md` row.
7. `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.

Final message: review points and how each was handled, edge cases tested, anything renumbered, anything left for a person.
