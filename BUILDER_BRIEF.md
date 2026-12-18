# Brief for #788

Build the issue as written. Notes from the maintainer:

- Read ADR-0152 and ADR-0153 first. A past-paper part with no primary topic is stored as a gap, and it never counts towards any topic's share (C36).
- The weight and frequency are a new tunable. Add it to `packages/core/tunables.yaml` as `null` and add a `docs/parameters.md` row marked TBD that links research issue #789. Do not choose a number. While it is null the feature must stay off: no stretch part is ever offered, and a test covers that.
- Offering a stretch part is a practice-pick decision. Put it in `packages/core/src/practice-pick.ts` (shared by the web app and the chat tools), and keep the web and MCP changes thin.
- A mark on a stretch part must not change any topic's estimate. Add a test for that.
- You may add migration 0078 only if you really need one. Check the highest number in `packages/core/migrations/` first.
- Remove this file with `git rm` in your first commit.
