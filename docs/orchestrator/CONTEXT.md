# Synapse contributor context

Use the [decision index](../decisions/README.md) to distinguish accepted choices from proposals. The repository is named Vanilla. Product and package names stay as they are until [the rename](https://github.com/Mosaic-Labs-Dev/vanilla/issues/133) lands.

## What to preserve

- The objective is [expected exam-day marks per minute](../decisions/0003-objective-exam-marks-per-minute.md). [Retrieval, spacing, feedback and worked examples](../decisions/0004-evidence-based-methods.md) guide teaching. [Return visits](../decisions/0005-engagement-return-not-length.md) matter more than session length. Test selection rules across [multiple simulated learners](../decisions/0055-simulate-before-shipping-selection-rules.md) before shipping.
- Keep student data [separate](../decisions/0006-per-student-data-only.md), [local or self-hosted](../decisions/0068-local-and-self-hosted-only-for-now.md). Use the student's own model or key. Put learning logic and [SQLite storage](../decisions/0069-sqlite-store-portable-to-postgres.md) in core. Add numbered migrations and preserve existing data.
- [Share screens and core logic](../decisions/0064-share-everything-thin-platform-adapters.md). Keep host adapters thin. [The design epic](https://github.com/Mosaic-Labs-Dev/vanilla/issues/86) and [token brief](https://github.com/Mosaic-Labs-Dev/vanilla/issues/116) call for warm paper, dark ink, grain, serif headings, sans-serif controls and light and dark variants. Check [accessibility](https://github.com/Mosaic-Labs-Dev/vanilla/issues/183) and [reduced motion](https://github.com/Mosaic-Labs-Dev/vanilla/issues/123). The [design mockups](../design/README.md) show grainy gradients, a hand-drawn frame and black ink on off-white paper. They are working drafts. The brief leaves exact tokens open.
- Cite evidence for claims and [register every value](../parameters.md). Keep unknown values unset. Open a research issue for evidence gaps. A new [decision record](../decisions/0000-template.md) can supersede an accepted decision. Keep proposals pending human review until accepted.

## How a change reaches review

Check the [current agent instructions](https://github.com/Mosaic-Labs-Dev/vanilla/blob/main/AGENTS.md) and [contributor rules](https://github.com/Mosaic-Labs-Dev/vanilla/blob/main/CONTRIBUTING.md). This run started under [the overnight guide](https://github.com/Mosaic-Labs-Dev/vanilla/blob/7b2efad/docs/agents/overnight-run.md#the-dev-branch). [PR #199](https://github.com/Mosaic-Labs-Dev/vanilla/pull/199) introduced the integration branch for automated work.

1. Check assignees, claims, dependencies and linked PRs, including work already integrated in `dev`. Claim one free issue per worker. Review the issue's evidence before building.
2. Start a typed topic branch from current `dev`. Open a draft into `dev` with a plan, issue link, tests, trade-offs and review focus. Include relevant docs, decisions and parameters in the same change.
3. Run `npm run check` with Node 24. Inspect the diff, post the [review table](https://github.com/Mosaic-Labs-Dev/vanilla/blob/main/docs/agents/red-team.md) and verify CI and the Conventional Commit title check. Resolve gaps before handoff.
4. Leave merging to others. A promotion PR from `dev` to `main` lists the integrated changes and their closing references. Only the default branch closes issues automatically. Never push directly to either shared branch.

See [the handoff](https://github.com/Mosaic-Labs-Dev/vanilla/issues/198) for current work.
