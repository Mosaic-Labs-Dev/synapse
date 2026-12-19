# ADR-0158: With an API key, preselect one model and list only models that passed a quality bar

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** vishnu72-dev
- **Supersedes:** The quality and cost tiers in [ADR-0067](0067-model-quality-cost-picker.md), once accepted. The chat path in ADR-0067 is unchanged.
- **Superseded by:** None
- **Parameters:** [C64](../parameters.md#c64), [C65](../parameters.md#c65), [C66](../parameters.md#c66), [C116](../parameters.md#c116), [C117](../parameters.md#c117), [C118](../parameters.md#c118)

## Context

[ADR-0067](0067-model-quality-cost-picker.md) has the student pick a Budget, Standard or Best tier when they use their own API key. On 2026-12-18 the maintainer changed this: settings preselect one default model, and the student can choose another from a dropdown of their provider's models that lists only models good enough to run Vanilla's extraction, question writing and marking. The app will not show exact spend ([#188](https://github.com/Mosaic-Labs-Dev/vanilla/issues/188) dropped), but may show a rough cost per course and per study hour. [Research note #323](../research/323-model-quality.md) found that no model has been measured on Vanilla's tasks, and that neither provider's model list says anything about quality.

## Decision

With an API key, in the desktop app or on a self-hosted server:

- **Quality bar.** A model is good enough when, on fixed fixture cases, its pass rate meets the minimum for each of three tasks: extraction ([C116](../parameters.md#c116)), question writing ([C117](../parameters.md#c117)) and marking ([C118](../parameters.md#c118)). Failed and cut-off calls count as failed cases. The cases and minimums are open in [#831](https://github.com/Mosaic-Labs-Dev/vanilla/issues/831); all three minimums are TBD.
- **Evaluated list.** We will ship, as data, a list per provider of the exact model IDs that passed, each with the run date, prompt versions and pass rates ([C64](../parameters.md#c64), redefined from tiers to this list). We re-run a model when a prompt version it was tested with changes.
- **Dropdown.** At settings time the app asks the provider which models the student's key can use and shows the models on both lists. A model the provider adds is hidden until we evaluate it. A model the provider retires drops out; if it was the student's choice, the app falls back to the default and says so.
- **Default.** We will preselect the cheapest model that passes all three bars, by estimated cost per course plus study hour ([C65](../parameters.md#c65), [C66](../parameters.md#c66)). Until a model passes, the default stays as in code today: `claude-opus-5-5` for Anthropic and `gpt-6.2-sol` for OpenAI, both **unverified**.
- **Before any model passes,** the dropdown shows only the default model, with a short note that more models appear once they are tested. Models that have not been checked are not listed. The maintainer chose this on 2026-12-18 in [#833](https://github.com/Mosaic-Labs-Dev/vanilla/issues/833), replacing an earlier proposal to show current-generation models labelled as not yet checked. The default is always shown, so a provider list that cannot be read also leaves only the default.
- **Inside Claude or ChatGPT** nothing changes: the tutor uses the chat's model, with no picker (ADR-0067).

## Alternatives considered

- **Keep the three tiers (ADR-0067):** the maintainer replaced them with one default and a list, and nothing measured supports a tier ranking.
- **List every model the key can reach:** simplest, but it includes models that may fail at extraction or marking, which the maintainer ruled out.
- **Allow by model family (Anthropic's `line` field, OpenAI name prefixes):** keeps the list fresh without evaluation, but passes untested models. Not proposed.
- **Fetch the list from a Vanilla server:** fresher, but breaks local-only operation ([ADR-0068](0068-local-and-self-hosted-only-for-now.md)).
- **Default to the provider's recommended model:** easy to explain, but costs more than needed once a cheaper model passes, which works against marks per minute for a student who pays ([ADR-0003](0003-objective-exam-marks-per-minute.md)).

## Consequences

- The list is only as fresh as the installed app. New models appear only after an evaluation run and a release.
- The fixture cases become part of the repo and must be licensed for it ([#324](https://github.com/Mosaic-Labs-Dev/vanilla/issues/324)).
- Settings need the provider's list endpoint and a fallback for a missing saved model ([#126](https://github.com/Mosaic-Labs-Dev/vanilla/issues/126)).
- The cost shown per course and per hour needs measured token volumes, including thinking tokens and failed calls ([#324](https://github.com/Mosaic-Labs-Dev/vanilla/issues/324), [#832](https://github.com/Mosaic-Labs-Dev/vanilla/issues/832)).
- A preselected default tends to be kept, so its uptake says little about whether students prefer it ([#323](https://github.com/Mosaic-Labs-Dev/vanilla/issues/323)).

## Sources

- [Research note #323](../research/323-model-quality.md), checked 2026-12-18.
- Anthropic models overview and Models API: https://platform.claude.com/docs/en/about-claude/models/overview
- Anthropic pricing: https://platform.claude.com/docs/en/about-claude/pricing
- OpenAI pricing: https://developers.openai.com/api/docs/pricing
- OpenAI list models: https://developers.openai.com/api/reference/resources/models/methods/list
- The one-default, quality-gated design: maintainer decision, 2026-12-18. The cheapest-passing default rule and the fallback list: team judgement, **unverified**.
