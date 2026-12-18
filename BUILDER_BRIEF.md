# Brief: build issue #323

Read issue #323 (`gh issue view 323 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

RESEARCH task for #323 and #324 (no app feature code beyond a measurement script if needed).

MAINTAINER DECISIONS (18 Dec) that shape the research:
- The app will NOT show exact spend (#188 is dropped). A rough cost estimate per course / per study hour may still be shown, so #324 is still wanted.
- Settings: Vanilla preselects ONE default model; the student can change it in a dropdown of available models from their provider; the dropdown lists ONLY models of high enough quality to run Vanilla (extraction, question writing, marking).

Deliver:
1. A cited research note in `docs/research/` (DOI or URL for each claim; date every price; mark anything unchecked as unverified) covering: which current Anthropic and OpenAI models (check the providers' live model lists and pricing pages) meet a minimum quality bar for Vanilla's tasks, and a proposed, testable definition of that bar (for example pass rates on the repo's fixture tasks: extraction against the geometry fixture, question writing against rubrics, marking agreement). Recommend the default model and why. Recommend how the app should keep the allow-list current as providers add models.
2. For #324: token volumes per course extraction and per study hour. Measure with real provider usage fields if an API key is available in your environment and the cost stays small (a few runs on the fixture course); otherwise derive estimates from the code paths (prompt sizes, calls per question) and say clearly they are estimates. Report thinking tokens separately.
3. Proposed parameter rows (C64, C65, C66 and any new ones) and an ADR draft for the allow-list rule, in the same PR. Values with no evidence stay TBD with the reason. Do not invent quality scores.
Open follow-up research-needed issues for anything left unresolved and list them.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
