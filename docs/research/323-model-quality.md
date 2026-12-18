# Which models can run Vanilla, and how many tokens does it use?

Research for [#323](https://github.com/Mosaic-Labs-Dev/vanilla/issues/323) (C64, C66) and [#324](https://github.com/Mosaic-Labs-Dev/vanilla/issues/324) (C65). Checked on 2026-12-18.

## Summary

- **No model has been measured on Vanilla's tasks.** This note lists the models the two providers currently offer, with dated prices. It does not rank them on quality: no provider measurement on the fixture tasks exists, and no API key was used for this work. Provider marketing and general benchmarks do not measure extraction against a course, question writing against a rubric, or marking agreement.
- **A testable quality bar is proposed below:** three pass rates on fixture tasks (extraction, question writing, marking), each with its minimum read from `tunables.yaml` ([C116](../parameters.md#c116), [C117](../parameters.md#c117), [C118](../parameters.md#c118)). All three minimums are TBD.
- **Recommended default rule:** among the models that pass all three bars, preselect the one with the lowest estimated cost per course plus study hour. Until a model has passed, keep the defaults that are already in the code (`claude-opus-5-5`, `gpt-6.2-sol`), marked **unverified**.
- **Recommended allow-list method:** show a model only if it is both in the provider's live model list for the student's key and in a shipped list of models that passed the bar. New provider models stay hidden until they are evaluated. Retired models disappear because the provider stops listing them. [ADR-0158](../decisions/0158-default-model-and-quality-gated-list.md) records the proposal.
- **Token volumes (C65) are estimates, not measurements.** They are derived from the code paths: fixed system prompts per step, the number of calls per step and how often each document's text is sent. The [footprint log](../../packages/core/src/llm/footprint.ts) measures the first two on the geometry replay. The course text dominates extraction input. Per-hour volume depends on questions per hour, which has no source yet.

## What the maintainer has decided

On 2026-12-18 the maintainer set the scope for this research:

- The app will not show exact spend ([#188](https://github.com/Mosaic-Labs-Dev/vanilla/issues/188) is dropped). It may still show a rough cost per course and per study hour, so C65 is still needed.
- Settings preselect **one default model**. The student can choose another from a dropdown of the models available from their provider. The dropdown lists **only models of high enough quality** to run Vanilla's extraction, question writing and marking.

This replaces the Budget, Standard and Best tiers in [ADR-0067](../decisions/0067-model-quality-cost-picker.md). [ADR-0158](../decisions/0158-default-model-and-quality-gated-list.md) proposes that change. The chat path (the chat's own model, with no picker) is unchanged.

## Current models and list prices

All prices are US dollars per million tokens, standard (not batch) rates, checked on **2026-12-18**.

### Anthropic

Source: [pricing](https://platform.claude.com/docs/en/about-claude/pricing) and [models overview](https://platform.claude.com/docs/en/about-claude/models/overview).

| Model (API ID) | Input | Cache hit | Output | Notes from the provider |
| --- | --- | --- | --- | --- |
| `claude-fable-5-2` | 8 | 0.20 | 40 | "For demanding reasoning and long-horizon agentic work" |
| `claude-opus-5-5` | 4 | 0.20 | 20 | "If you're unsure which model to use, start with Claude Opus 5.5 for most workloads" |
| `claude-sonnet-5-5` | 2 | 0.10 | 10 | "The best combination of speed and intelligence" |
| `claude-haiku-5-5` | 0.10 (prompts ≤ 100,000 tokens), 0.50 (longer) | 0.01 / 0.05 | 0.50 / 2.50 | "For high-volume, latency-sensitive tasks such as classification, extraction, and routing" |

The pricing page also lists earlier models that are still available: Fable 5.1 and 5, Opus 5 and 4.5 to 4.8, Sonnet 5 and 4.6, and Haiku 4.5. The Mythos models have limited availability and need verification by Anthropic, so a student's key may not reach them. Opus 4 and 4.1 and Sonnet 4 and 4.5 are retired on the Claude API. All four current models accept text and images, have a 1M-token context window and use adaptive thinking ([models overview](https://platform.claude.com/docs/en/about-claude/models/overview)).

On Haiku 5.5, a request whose prompt is over 100,000 tokens pays the higher rate for the whole request ([pricing, long context](https://platform.claude.com/docs/en/about-claude/pricing#long-context-pricing)). A long lecture or paper sent in one request could cross that line. Whether any fixture course does is **not checked**.

### OpenAI

Source: [pricing](https://developers.openai.com/api/docs/pricing), short-context rates (up to 272,000 input tokens).

| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| `gpt-6.3-astra` | 8.00 | 0.40 | 40.00 |
| `gpt-6.2-astra` | 8.00 | 0.40 | 40.00 |
| `gpt-6.2-sol` | 2.00 | 0.10 | 10.00 |
| `gpt-6.1-sol` | 2.00 | 0.10 | 10.00 |
| `gpt-6.1-terra` | 1.00 | 0.05 | 5.00 |
| `gpt-6-luna` | 0.10 | 0.01 | 0.50 |
| `gpt-6-astra` | 10.00 | 1.00 | 50.00 |
| `gpt-6-sol` | 2.00 | 0.20 | 10.00 |

The page also lists the GPT-5.6, 5.5, 5.4, 5.2, 5.1, 4.1 and 4o families. OpenAI's [reasoning guide](https://developers.openai.com/api/docs/guides/reasoning) names `gpt-6.3-astra` as the recommended starting point among its reasoning models. The web adapter currently defaults to `gpt-6.2-sol` because the flagship "cost too much for extraction testing" ([`llm-openai.ts`](../../packages/web/src/llm-openai.ts)).

### Whether a key can reach a model

A listed price does not mean a student's key can call the model. Both providers publish a list endpoint that answers for the key used:

- Anthropic's [Models API](https://platform.claude.com/docs/en/api/models/list) returns each available model with `max_input_tokens`, `max_tokens`, a `capabilities` object and a `line` field for grouping models in a picker. Anthropic asks callers to read `line` rather than parse it from the ID ([models overview](https://platform.claude.com/docs/en/about-claude/models/overview#using-the-models-api)).
- OpenAI's [`GET /v1/models`](https://developers.openai.com/api/reference/resources/models/methods/list) returns `id`, `created`, `owned_by` and an optional `shutdown_date`. It gives no price or capability fields.

Neither list says anything about quality, so neither can serve as the allow-list on its own.

## A testable quality bar

"High enough quality to run Vanilla" needs a test that any model can be put through, the same way each time, with the result stored. The proposal has three parts, one per task the maintainer named. Each is a pass rate on a fixed set of fixture cases. Each minimum is a tunable with no value yet.

| Task | Case | Pass means | Minimum |
| --- | --- | --- | --- |
| Extraction | One upload set run through the full pipeline ([ADR-0050](../decisions/0050-extraction-pipeline.md)), checked against a hand-built reference map | The code checks pass (classification matches, no ungrounded quotes, no rejected links or tags), and the items and prerequisite links match the reference within the agreed matching rule | [C116](../parameters.md#c116), TBD |
| Question writing | One item with its source passage and the question prompt | The draft passes `reviewQuestion` and an independent rubric check: it is answerable from the source, the marking rubric awards the reference answer full marks and a reference wrong answer zero | [C117](../parameters.md#c117), TBD |
| Marking | One rubric and one student answer with an independent reference mark | The model's mark per rubric part equals the reference mark | [C118](../parameters.md#c118), TBD |

A model passes the bar when it meets all three minimums. Report every failure, including calls that fail JSON validation twice (`LlmOutputError`) and calls the model stops early. A failed call counts as a failed case, not a skipped one. Run the same cases at the effort or reasoning setting the app will use, since thinking depth changes both quality and output tokens ([Anthropic, effort](https://platform.claude.com/docs/en/build-with-claude/effort); [OpenAI, reasoning](https://developers.openai.com/api/docs/guides/reasoning)).

What the repo has for these cases now:

- **Extraction:** only the [geometry fixture](../../packages/core/test/fixtures/geometry/README.md). It is a scripted miniature, and its own README says it "does not measure model accuracy". It can drive a real model through the pipeline, but a two-lecture course with three marks is too small to separate models. A public course with a known licence is needed ([#324](https://github.com/Mosaic-Labs-Dev/vanilla/issues/324) asks for the same thing).
- **Question writing:** `generateShortAnswer` and `reviewQuestion` exist; their tests use scripted replies. No rubric-checked reference set exists.
- **Marking:** [research note 164](https://github.com/Mosaic-Labs-Dev/vanilla/blob/3513747/docs/research/164-marking-agreement.md) found that across 510 auditing responses, commercial model pairs disagreed with the reference on 24.0–35.8% of agreed criterion scores, and human pairs on 26.6–29.4%. That suggests a marking minimum near human agreement, but the data are on another task and give no number for Vanilla. It is not used to set C118.

Why minimums rather than a ranking: the dropdown only needs to separate "good enough" from "not good enough". A ranking would also need matched cost per usable result, which the red-team comment on #323 points out can reverse the order of token prices when output length or retries differ.

## Which models pass

**None has been tested.** The table below is the provisional state for the shipped allow-list. "Untested" is not a judgement of quality.

| Provider | Model | State |
| --- | --- | --- |
| Anthropic | `claude-opus-5-5` | Untested. Current code default; provider's recommended starting model |
| Anthropic | `claude-fable-5-2`, `claude-sonnet-5-5`, `claude-haiku-5-5` | Untested |
| OpenAI | `gpt-6.2-sol` | Untested. Current code default |
| OpenAI | `gpt-6.3-astra`, `gpt-6.1-terra`, `gpt-6-luna` and the rest | Untested |

Until the evaluation runs, the app cannot claim any model is good enough. While the evaluated list is empty, the dropdown shows only the default model with a note that more appear once tested (maintainer decision, [#833](https://github.com/Mosaic-Labs-Dev/vanilla/issues/833)). This replaces an earlier proposal to list current-generation models as not yet checked.

## The default model

The maintainer asked for one preselected model. Two pieces of evidence bear on which:

- The objective is expected marks per minute of study ([ADR-0003](../decisions/0003-objective-exam-marks-per-minute.md)), and the student pays. Once a model meets the bar, a more expensive model adds cost without any measured gain in marks. So the recommended rule is **the cheapest model that passes all three bars**, compared on estimated cost per course plus a typical study hour (C65).
- Preselection tends to stick. The red-team comment on #323 notes that keeping a preselected option is consistent with both preference and inaction, so the share of students who keep it says little about whether it suits them ([C66](../parameters.md#c66)). Local preference changes could be logged per learner ([ADR-0006](../decisions/0006-per-student-data-only.md)), but with no telemetry ([ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md)) they cannot be compared across students. This note does not evaluate explicit choice against preselection; no data exist for it.

Until a model has passed the bar, keep the defaults already in code: `claude-opus-5-5` for Anthropic and `gpt-6.2-sol` for OpenAI. Anthropic's own guidance names Opus 5.5 as the starting model. The OpenAI choice was a cost decision for testing, not a quality one. Both are **unverified** for Vanilla.

## Keeping the list current

Providers add and retire models often: the Anthropic pricing page alone lists four retired models and three with limited availability. The proposed method, in ADR-0158:

1. **Ship an evaluated list** with the app: per provider, each model ID that passed the bar, with the date of the run, the prompt versions used and its pass rates. Pin exact IDs. Anthropic says "every Claude model ID is a pinned snapshot" from the 4.6 generation on ([models overview](https://platform.claude.com/docs/en/about-claude/models/overview)); OpenAI's IDs in the pricing table are also unversioned names, and whether they are pinned is **not checked**.
2. **At settings time, ask the provider** which models the key can use (the list endpoints above) and show the intersection. A retired model drops out on its own. OpenAI's `shutdown_date` lets the app warn before that happens.
3. **When a new model appears** in the provider list but not in the evaluated list, do not show it. Run the evaluation on it in a release. A rule such as "allow anything in the same `line`" would pass untested models and is not proposed.
4. **When the student's saved model disappears,** fall back to the default and say so.
5. **Re-run the evaluation when a prompt version changes** ([versioned prompts, #157](https://github.com/Mosaic-Labs-Dev/vanilla/issues/157)), since a pass is a pass for a model with a given prompt.

The list is data, not code. It updates with an app release, which keeps the app local with no calls to Vanilla's own servers ([ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md)). The cost is that the list is only as fresh as the installed version.

## Token volumes (C65)

### What was measured and what was not

No provider usage was measured. An Anthropic key was present in the build environment, but it belonged to the build infrastructure, not to this project's measurement budget, so it was not used. The numbers below are **estimates** derived from code. They need replacing with provider usage fields from real runs ([#324](https://github.com/Mosaic-Labs-Dev/vanilla/issues/324)).

What the code does measure, with the new [`FootprintLog`](../../packages/core/src/llm/footprint.ts) on the geometry replay ([test](../../packages/core/test/footprint.test.ts)):

| Extraction step | Calls on the geometry replay | System prompt per call (characters) | What else each call sends |
| --- | --- | --- | --- |
| Classify | 4 (one per file) | 931 | The first [C46](../parameters.md#c46) pages of the file |
| Syllabus | 1 | 575 (804 when reading pages) | The syllabus text |
| Lecture items | 2 (one per lecture) | 1,412 | The syllabus topic list and the whole lecture text |
| Merge judge | 1 | 528 | Up to [C88](../parameters.md#c88) new items with their candidates |
| Links | 2 (one per lecture) | 1,689 | All earlier items, this lecture's items and their checked passages |
| Past paper | 2 (structure, tags) | 1,204 and 392 (284 for an extra guess call) | The paper text, then the item list and the part texts |
| Missing syllabus | 0 here | 561 | Items grouped by inferred topic |

The footprint log counts every call, including failed calls and the correction call `completeJson` makes after invalid JSON. Either can be billed, so both belong in the estimate. The existing `RunUsage` in [`run-cost.ts`](../../packages/core/src/extraction/run-cost.ts) records only calls that return, so a run summary undercounts when a call fails ([#832](https://github.com/Mosaic-Labs-Dev/vanilla/issues/832)).

### Extraction per course: estimate

From the table, the input for one course is about:

- each lecture's text **once** (item extraction) plus its quoted passages again (links);
- each past paper's text once, plus its part texts again (tagging);
- the first C46 pages of every file once (classification);
- the system prompts: about 0.3k to 1.7k characters per call, times the number of calls (roughly 2 per lecture, 2 to 3 per paper, 1 per file, plus merge batches);
- a second full request for every call that needs a JSON correction.

So extraction input is roughly the course's own text, between one and two times over, plus a few thousand characters per file. Output is the extracted items, links and tags, plus any thinking.

To turn characters into tokens:

- Anthropic: "1M tokens is roughly 555k words or 2.5M Unicode characters on the current tokenizer" ([models overview](https://platform.claude.com/docs/en/about-claude/models/overview)), about 2.5 characters per token.
- OpenAI: "1 token is approximately 4 characters" for English, and "the same text can produce different token counts depending on the model" ([OpenAI help](https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them)).

These ratios differ by more than half for the same text, which is why #324 asks for provider usage fields rather than one tokenizer. Use them only for a rough range. The course size (pages, characters) is not known in advance for a real course either. The app could estimate extraction cost from the uploaded text before running it.

### Study per hour: estimate

Per practice question the code makes about three calls: generate (`short-answer` prompt, 642 characters plus the item's source and style examples), review (824 characters plus the draft) and mark (free text 795, photo 958 plus an image). A lesson adds a generation call (`text-lesson` 547 or `worked-example` 676) and a review call (765). Input per call is small: a prompt, one item's source passage and the answer.

Tokens per hour are then (calls per question × tokens per call) × questions per hour, plus lessons per hour × tokens per lesson. **Questions per hour has no source.** It depends on answer times and pacing, which are learned per student. The per-hour figure stays TBD. It is provisional until question and lesson generation are complete ([#101](https://github.com/Mosaic-Labs-Dev/vanilla/issues/101), [#153](https://github.com/Mosaic-Labs-Dev/vanilla/issues/153), [#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154)).

### Thinking tokens

Thinking or reasoning tokens are billed as output on both providers, whether or not their text is shown:

- Anthropic: "the tokens Claude spends reasoning are billed as output tokens, even when the thinking text isn't returned to you" and "the summary's tokens aren't billed. The full thinking tokens are" ([thinking](https://platform.claude.com/docs/en/build-with-claude/thinking)). The thinking page does not name a separate usage field for thinking tokens; whether one exists was **not found**. `output_tokens` includes them.
- OpenAI: reasoning tokens "are billed as output tokens" and are reported in `usage.output_tokens_details.reasoning_tokens` ([reasoning guide](https://developers.openai.com/api/docs/guides/reasoning)).

All four current Anthropic models use adaptive thinking, which is always on for Fable 5.2 and Opus 5.5 ([models overview](https://platform.claude.com/docs/en/about-claude/models/overview)). The web adapters do not set effort, so each model runs at its default (`medium` for Opus 5.5, `high` for Sonnet 5.5). Thinking may therefore be a large share of output, and it differs by model and effort. Report it separately when measuring. `LlmUsage` in core has only `inputTokens` and `outputTokens`. It would need `reasoningTokens` and cached-input fields to report these apart ([#832](https://github.com/Mosaic-Labs-Dev/vanilla/issues/832)).

## Limits

- No model quality was measured; every model is untested on Vanilla's tasks.
- No token usage was measured; character counts on a miniature fixture plus provider rules of thumb are not token counts.
- Prices change. Each price above is as of 2026-12-18 and must be re-checked before use ([C106](../parameters.md#c106), [#696](https://github.com/Mosaic-Labs-Dev/vanilla/issues/696)).
- Batch and prompt-caching discounts are not applied. The code does not set prompt caching, and extraction runs interactively.
- No public course has been chosen for measurement, so the licence and size questions in #324 are still open.

## Evaluation harness (#831)

Added 2026-12-18. The harness that measures the quality bar now exists; **no model has been run through it yet**, so every model is still untested and C116–C118 stay TBD.

- **Fixtures** ([packages/core/test/fixtures/model-quality](../../packages/core/test/fixtures/model-quality/README.md)): a short course on motion in a straight line, written for this repository under its MIT licence. Extraction: two lectures and an outline, with a hand-built reference map of 8 items, 6 stated links and 2 non-links (16 checks). Question writing: 6 cases, each with items, the source passage and a known wrong answer. Marking: 4 questions, 14 answers, 25 rubric parts, with partial credit and the follow-through cases of [ADR-0159](../decisions/0159-diagnose-the-faulty-step-only.md). All references are team-built and **unverified** ([#846](https://github.com/Mosaic-Labs-Dev/vanilla/issues/846)).
- **Why not a public course:** the course host could not be reached from the build environment, and the obvious candidate, OpenStax *College Physics 2e*, is CC BY-NC-SA 4.0 and its pages forbid use in generative AI products without permission ([page](https://openstax.org/books/college-physics-2e/pages/2-1-displacement), checked 2026-12-18). An external course is tracked in [#845](https://github.com/Mosaic-Labs-Dev/vanilla/issues/845).
- **Runner:** `npm run eval:models -- --provider anthropic --model <id>` reads `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` and runs every case through the same core code as the app (`extractMap`, `generateCheckedShortAnswer`, `markFreeText`), with the app's own provider clients, so at the app's effort (the provider default; the clients set none). Failed and cut-off calls fail their case and are counted. It writes a JSON result whose `entry` has the shape of an `EVALUATED_MODELS` entry, with per-task token usage (output includes thinking; OpenAI also reports reasoning tokens apart), and a markdown summary. It never edits `EVALUATED_MODELS`.
- **Scoring rules** are in the fixtures README and are team judgement, **unverified** ([decision review #848](https://github.com/Mosaic-Labs-Dev/vanilla/issues/848)): extraction is scored per reference check; items match by overlapping source position; marks compare in whole marks; the question-writing judge defaults to the model under test.
- **Sensitivity:** `npm run eval:sensitivity -- <result.json>...` shows which models pass each task at each observed pass rate, or at candidate minimums given with `--extraction`, `--question-writing` and `--marking`. It chooses no minimum.
- **Runs per model:** one. How many runs to make and how to combine them is open ([#847](https://github.com/Mosaic-Labs-Dev/vanilla/issues/847)).
- A manual-only workflow, [Model evaluation](../../.github/workflows/model-eval.yml), runs the evaluation for given model IDs with the repository's provider key and uploads the results as an artifact.

## Follow-up

- [#831](https://github.com/Mosaic-Labs-Dev/vanilla/issues/831): the fixture cases and runner are built (above); run the candidate models and set the minimums C116–C118.
- [#845](https://github.com/Mosaic-Labs-Dev/vanilla/issues/845), [#846](https://github.com/Mosaic-Labs-Dev/vanilla/issues/846), [#847](https://github.com/Mosaic-Labs-Dev/vanilla/issues/847): an external course, independent reference marks, and runs per model.
- [#848](https://github.com/Mosaic-Labs-Dev/vanilla/issues/848): decision review of the scoring rules.
- [#324](https://github.com/Mosaic-Labs-Dev/vanilla/issues/324) (already open): measure extraction and study token volumes with provider usage fields on a licensed public course (C65). [#348](https://github.com/Mosaic-Labs-Dev/vanilla/issues/348) covers whether the per-hour estimate waits for question generation.
- [#832](https://github.com/Mosaic-Labs-Dev/vanilla/issues/832): count failed calls, reasoning tokens and cached input in run usage.
- [#833](https://github.com/Mosaic-Labs-Dev/vanilla/issues/833): decision review of which models the dropdown shows before any has passed.
