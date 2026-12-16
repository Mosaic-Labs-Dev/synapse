# What should the next question remember?

Vanilla, 16 December 2026. A synthetic input comparison for [#655](https://github.com/Mosaic-Labs-Dev/vanilla/issues/655) and [review #656](https://github.com/Mosaic-Labs-Dev/vanilla/issues/656). This is an engineering check of one model, with no learner records, uploaded courses or human outcomes.

## Method and observations

The [fixture](../../scripts/study-context.mjs) asks for one new flow-rate problem. An earlier failed exercise used 6 mL in 3 minutes. Its request asked for a pump named Tern and symbol Q. Thirteen unrelated perimeter exercises precede the latest explanation. The profile requests earlier conventions if available. Each condition gets the same passage, profile, teaching plan and output validator. Only the recent turns change.

Run `node --import tsx scripts/study-context.mjs` after installing dependencies to reproduce the **offline** byte counts with a stub response. Bytes cover the serialized user message only. The three histories are constructed by hand. Separate [redirect tests](../../packages/web/test/guided.test.ts) exercise the production shortlist and lesson filter.

For the live observation, a private client called [OpenAI Responses](https://platform.openai.com/docs/api-reference/responses/create) with `gpt-6.2-sol`, storage disabled, a 900 output-token ceiling per request, one call per condition and no repair calls. The ceiling was an experiment cost precaution. Token counts came from each response's usage fields and include the shared instructions on input. No API credentials, client configuration or raw replies are needed for the offline check.

| History | User bytes | Input tokens | Output tokens | Tern and Q | Independent arithmetic check |
| --- | ---: | ---: | ---: | --- | --- |
| Latest lesson | 498 | 1,495 | 129 | No | 42 L in 6 min gives 7 L/min |
| All 15 turns | 2,559 | 2,039 | 151 | Yes | 20 mL in 5 min gives 4 mL/min |
| Two relevant turns | 758 | 1,563 | 151 | Yes | 28 L in 7 min gives 4 L/min |

All first replies passed structural validation. The filtered request saved 476 input tokens against the full request, about 23%. It cost 68 more input tokens than the latest lesson alone. Both longer histories retained the preference. The full-history rubric specified a correct answer with units without clearly accepting a bare value when the prompt gave the unit. This is a risk for grading consistency. The [marker](../../packages/core/src/marking/free-text.ts) explicitly accepts bare numbers when the requested unit is given.

## What this supports

For a fixed check, send that candidate's passage and recent work. Keep the last 15 as an upper bound before filtering. Keep broader candidates on a fresh choice or redirect. Recover a current preference through the logo and keep local grades even after the visible prompts expire. See the [request](../../packages/core/src/activity.ts), [history projection](../../packages/core/src/guided.ts) and [proposed policy](../decisions/0139-guided-continuity.md).

Confidence is high for the recorded sizes and arithmetic of these three examples. A single run in fixed order with a conspicuous naming request cannot establish reliable preference retention, grading, cost savings on other inputs, or an improvement in learning. Filtering can lose useful conventions introduced elsewhere. A later evaluation should randomize order, check unfamiliar subjects and conflicting past preferences, and score independent solutions, transfer, repeated prompts, actual billed usage and cross-topic omissions. Keep [#581](https://github.com/Mosaic-Labs-Dev/vanilla/issues/581) separate for independent verification.
