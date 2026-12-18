# Brief: bring PR #278 (chat event order, issue #238) up to date with dev

Code change. Branch `fix/238-chat-event-order` holds the original work by its author; this branch is cut from current dev.

1. `git fetch origin fix/238-chat-event-order` then `git merge --no-edit origin/fix/238-chat-event-order`. Never rebase. Keep the author's commits.
2. Resolve conflicts keeping both sides (`docs/decisions/README.md`, `docs/parameters.md`, `packages/core/src/db/README.md`).
3. Renumber the NEW items, never existing ones: the migration `packages/core/migrations/0005_chat_event_order.sql` must take the next number above the highest on dev (ADR-0148 refuses lower numbers); the ADR number (0089 is probably taken, check `docs/decisions/`); any parameter ID or `<a id>` anchor that duplicates one on dev. Fix every link and test reference to what you renumber.
4. Read the PR's comments with `gh issue view 278 --comments` and the Codex review. Make small, clear fixes only; list anything bigger in your final message.
5. Do not invent values. Anything without a source stays TBD in `packages/core/tunables.yaml` with a `docs/parameters.md` row.
6. Run `npm run check`; fix what it reports. Add or keep tests that cover the acceptance criteria in #238 (ties in the same millisecond keep question, answer and notes in order, including with two writers).
7. Remove this file with `git rm` in your first commit. Conventional Commits, e.g. `fix(database): bring #278 up to date with dev`.

Final message: what you renumbered, check result, anything left for a person.
