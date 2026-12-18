# Brief: build issue #119

Read issue #119 (`gh issue view 119 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

This covers the shared screens: #119 question screen, #120 feedback screen, #181 lesson and worked-example screen, #122 first open (exam date and lesson richness), and #180 answer input. Rough versions exist in `packages/ui/src` (question.ts, lesson.ts, course.ts, states.ts) and `packages/web/src` (study-page.ts, course-page.ts) and the chat widget in `packages/mcp/src` (question-widget.ts, question-app.ts). Make each a proper shared component in `packages/ui` used by the web app now and ready for the desktop app (#207, being built in parallel in `packages/desktop`; don't touch that package).

MAINTAINER DECISION (18 Dec): the ANSWER INPUT (#180: text box, dictation, photo) is a separate component that the app screens (web, desktop) include and the chat widget leaves out, because in chat the student answers in the chat box itself. The question screen must render fine without it.

Rules: no marking in UI (feedback screen takes a validated MarkingResult and QuestionSpec, ADR-0074, ADR-0064); Skip/Explain never reveal the answer before an attempt (ADR-0014); answer time uses the shared helper from #144 (merged) and re-rendering doesn't restart timing; first-open answers are saved through the core store, not the component; keyboard-only operation and screen reader labels with tests. Check each issue's done-when list and say which items you finished and which you left.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
