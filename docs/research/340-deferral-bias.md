# What can deferring a memory update change?

[Study #340](https://github.com/Mosaic-Labs-Dev/vanilla/issues/340) · [Decision pending in #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) · [B24](../parameters.md#b24) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md)

## Comparison

For an existing memory, the [worked example](166-fsrs-grades.md#why-the-distinction-matters) predicts recall of 0.774 after deferral and 0.684 after Again. If the same learner's true probability on the same later probe is q, the signed errors are 0.774 − q and 0.684 − q. Deferral raises the forecast here. Either forecast could be too high or too low. The order can even change with probe delay, since an update resets the review clock.

Measure three policies on the same observations.

- **Defer** uses the proposed B24 mapping. Count a separately established failure once. Keep ambiguous evidence and leave the memory untouched.
- **Again** changes one decision. A flagged wrong guess without a separate verdict also counts as a lapse.
- **Discount** gives that additional lapse weight w by taking the Again branch with probability w and otherwise deferring. Evaluate both branches exactly for the whole interval 0 < w < 1. This compares intact FSRS states without averaging timestamps or inventing a fractional rating. All three treat a guess that happened to be correct alike.

For any one-step statistic T, the expected value under discounting is T(defer) + w × [T(again) − T(defer)]. For a nonlinear loss or a selector pick, compute T separately in each branch before mixing. This identity gives a full sensitivity analysis for this particular randomised rule. Other ways to discount evidence, including how to handle partial marks, are separate questions in [#339](https://github.com/Mosaic-Labs-Dev/vanilla/issues/339).

Count updates over **all eligible item attempts** in each format. Score forecasts on common later unaided probes, including those after deferrals. Keep the probe fixed even when the selector would immediately choose a different item. Compare the next pick on matched histories with the same alternatives and ability draws in a separate branch. A repeated pick can displace another item, but its value depends on the consequences of studying each item.
