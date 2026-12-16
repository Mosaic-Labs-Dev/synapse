# Which lessons should a learner get after skipping setup?

**Propose Quick when there is no recorded choice.** Show the current setting and make it easy to change. A skip tells us nothing about a learner's preference, spending limit or need for a diagram. [C75](../parameters.md#c75) is a reversible judgement pending [human review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/471).

## Compare the options

| Method | What it would do on first use | Where it can fail |
|---|---|---|
| Fixed Quick | Start with text and questions. Allow a later switch to Visual or Full. | A learner who needs a visual explanation might never discover it. Keep required question figures and accessible alternatives available. |
| Fixed Visual or Full | Allow extra media without waiting for history. | Preparing optional diagrams or video may consume allowance or time before anyone requests them. A richer setting permits media, without requiring it for every item. |
| Budget-based suggestion | With an explicit API budget, usage estimates and a study horizon, compare the projected cost of each level with the remaining budget. Fall back to Quick if any input is missing. | An API tier supplies no spending cap. A chat subscription supplies no comparable per-call balance. Unknown prices, plan resets and unused work can invalidate projections. |
| History-based suggestion | Start with Quick. After the learner has tried alternatives, compare later unaided performance on comparable material, time and observed resource use. Ask before switching. | Zero video use under Quick may reflect zero opportunities. A learner may also request video only on hard items. Neither comparison identifies the effect of video. |

Respect a restored preference even on a skipped visit. With no exam date, leave it absent under [ADR-0046](../decisions/0046-no-exam-date-long-term-retention.md). Do not turn a planning horizon into a billing period. In chat, record interruptions separately from API charges under [ADR-0067](../decisions/0067-model-quality-cost-picker.md). [#323](https://github.com/Mosaic-Labs-Dev/vanilla/issues/323) and [#324](https://github.com/Mosaic-Labs-Dev/vanilla/issues/324) still need cost evidence.

## Evidence checked on 16 December 2026

- **Defaults can matter.** J. M. Jachimowicz, S. Duncan, E. U. Weber and E. J. Johnson (2019), [When and why defaults influence decisions](https://doi.org/10.1017/bpp.2018.43), *Behavioural Public Policy* 3(2), 159–186. The [Agency Fund evidence scan][scan] reports 58 datasets from 55 studies, with null results and two reversals. This is secondary access. The journal article was inaccessible. Moderate support for making the choice visible, weak support for predicting any learner's response.
- **Independent count of archived estimates.** Yefeng Yang, Malgorzata Lagisz and Shinichi Nakagawa (2023), [Enriching meta-analyses through scoping review, bibliometrics, and alternative impact metrics][archive], arXiv project materials. In their [Mertens data copy][data], filter 447 rows by `intervention_technique == "Default"`. The 128 contrasts span 112 distinct `study_id` values. Counting the sign of `cohens_d` gives 122 positive, one zero and five negative. These are dependent estimates across varied settings. Signs alone establish neither significance nor transfer to learning. High confidence in the count, low in applicability. This is a separate dataset from the preceding summary.
- **A visual cue can help.** John Zbaracki (2026), [How Does Gesture Help Children Learn Math?][gesture], University of Iowa dissertation project, [analysis notebook][notebook]. Sixty-four children in grades two and three were randomized to instruction with or without gesture. The author reports better equation solving with gesture after accounting for pretest performance and fluency. The participant data are restricted. This tests a cue within video instruction. It cannot rank a generated video against a text lesson.
- **Benefits vary by outcome.** davi-ao (repository account), [Eye-movement modelling as a tool to foster digital competencies and misconception change when reading multiple documents in L2][eyes], public study summary, [analysis][analysis] and [data][eye-data]. We counted 57 analytic records. Undergraduates watched eye-movement examples or instructional video before reading web pages. The authors report better misconception change but no detected benefit for source memory or integrated understanding. This compares videos, with no per-minute or cost comparison.

Confidence in both video comparisons for this decision is low. We checked project summaries and supporting files. Peer review and competing interests for these reports remain unverified. We did not rerun the educational experiments. The original animation comparisons cited in [#378](https://github.com/Mosaic-Labs-Dev/vanilla/issues/378) were unavailable. No verified source here ranks the three settings on exam marks per minute.

## Check against the implementation

At 0afa790 the [learner](../../packages/core/src/learner/types.ts) has an optional exam date and no richness field. The [scorer](../../packages/core/src/selector/score.ts) combines lesson time and gain assumptions. [B17](../parameters.md#b17) assigns text and illustrated text the same time while [B23](../parameters.md#b23) favours illustrated text. Neither measures cost. The [selector entry point](../../packages/core/src/selector/select.ts) still awaits #61.

In [#122](https://github.com/Mosaic-Labs-Dev/vanilla/issues/122), distinguish an explicit Quick choice from a fallback and test skip, restore and edit across hosts. Apply the choice before both selection and [advance preparation](../decisions/0032-heavy-formats-prepared-ahead.md). A text worked example need not be excluded. [#462](https://github.com/Mosaic-Labs-Dev/vanilla/issues/462) covers the unresolved demo format. Compare all methods against fixed Quick on later marks per minute including waits. Report switches, interruptions, money spent and unused generation separately.

[scan]: https://github.com/agency-fund/besci-skills/blob/6d5bcb5e27e1b05d228fed315556c5c39ec61504/skills/select-default-option/references/evidence.md#L5-L28
[archive]: https://github.com/Yefeng0920/MA_Map_Bib/blob/15269d01afbd86a46583cd7ba3d878f89985e65a/README.md#L1-L7
[data]: https://github.com/Yefeng0920/MA_Map_Bib/blob/15269d01afbd86a46583cd7ba3d878f89985e65a/Data/Mertens_2021.csv
[gesture]: https://github.com/jzbaracki/Gesture-Instruction-Causal-Investigation/blob/545655e428e14377c7a5d287bdeafab21da7ee4b/README.md
[notebook]: https://github.com/jzbaracki/Gesture-Instruction-Causal-Investigation/blob/545655e428e14377c7a5d287bdeafab21da7ee4b/gesture_math_behavioral_analyses.Rmd
[eyes]: https://github.com/davi-ao/emmes-digital-competencies-misconception-change/blob/3de482f57081f89023f12e5567142e9bfa2c5a87/README.md
[analysis]: https://github.com/davi-ao/emmes-digital-competencies-misconception-change/blob/3de482f57081f89023f12e5567142e9bfa2c5a87/code/analysis.Rmd
[eye-data]: https://github.com/davi-ao/emmes-digital-competencies-misconception-change/blob/3de482f57081f89023f12e5567142e9bfa2c5a87/data/data_final_transformed.csv
