# Brief: build issue #122

Read issue #122 (`gh issue view 122 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

Shared screens work: the question screen is now in `packages/ui/src/question-screen.ts` (#119, merged). Follow its style. Build ONLY the screen named below as a shared component in `packages/ui`, used by the web app now and ready for the desktop app (`packages/desktop`, being built in parallel; don't touch it). Replace the web app's rough version with it.
MAINTAINER DECISION (18 Dec): the answer input (text box, dictation, photo) is a separate component that app screens include and the chat widget leaves out.
Rules: no marking in UI (ADR-0074, ADR-0064); Skip/Explain never reveal the answer before an attempt (ADR-0014); keyboard-only operation and screen reader labels with tests. Keep the PR small; if you run short of time, finish and test what you have rather than starting more.

Question, feedback and answer-input screens are merged (#119, #120, #180). SCREEN: #122 first open: exam date and lesson richness. Skippable; defaults sourced in parameters.md (TBD if no source); both answers saved per learner through the shared core store (exam date uses the learner record's examDate; lesson richness needs a stored field: new migration above the highest on dev).

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
