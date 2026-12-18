# Brief: bring five research-note PRs up to date (batch a, issue #801)

This is a merge job for documents, not a feature build. Work one PR at a time, in the order listed, on this branch (cut from current dev). For each PR:

1. `git fetch origin <branch>` then `git merge --no-edit origin/<branch>`. Never rebase. This keeps the original author's commits.
2. Resolve conflicts by keeping both sides. The usual ones are rows in `docs/parameters.md`, lines in `docs/decisions/README.md` and `docs/research/README.md`, and `packages/core/tunables.yaml`.
3. After each merge check for clashes and fix them by renumbering the NEW item, never an existing one: duplicate `<a id="cNN">` anchors and parameter IDs in `docs/parameters.md`, duplicate keys in `tunables.yaml`, duplicate ADR numbers in `docs/decisions/`, and migration numbers if any (next free is above the highest in `packages/core/migrations/`). Update links to anything you renumber.
4. Read the PR's last review comment with `gh api repos/${{ github.repository }}/issues/<PR>/comments` is not available to you; instead run `gh issue view <PR> --comments`. If it asks for a small, clear fix to the document, make it. If it asks for anything bigger, leave it and list it in your final message.
5. Do not change what a report concludes. Never invent a value: a parameter with no source stays TBD.
6. Commit each merge with a Conventional Commit, for example `docs(research): bring #<PR> up to date with dev`.

PRs in this batch:

- PR #316, branch `docs/289-partial-credit`
- PR #409, branch `docs/385-option-count`
- PR #425, branch `docs/403-fading-schedule`
- PR #470, branch `docs/378-lesson-richness`
- PR #479, branch `docs/472-extraction-sampling`

Run `npm run check` at the end and fix anything it reports. Remove this file with `git rm` in your first commit. Final message: per PR, merged or not, anything you renumbered, and anything left for a person.
