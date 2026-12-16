# What does partial credit predict about later recall?

[Research #339](https://github.com/Mosaic-Labs-Dev/vanilla/issues/339) · [Decision #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) · [B24](../parameters.md#b24) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md)

## The comparison

A learner can retrieve a method and lose marks in the arithmetic. Another
can copy the method from a hint and earn the same share. The
[per-item mark](../decisions/0039-per-item-marking.md) alone cannot distinguish
these cases. The [ability update](../decisions/0071-ability-update-moment-matching.md)
uses that share, but [FSRS](../../packages/core/src/model/fsrs.ts) takes a grade.

For an existing memory, compare a stated item-level pass rule, a forecast that
uses the earned share, a discounted update, deferral and Hard. Keep the same
history and later unaided probe in each comparison, even when a candidate
leaves the memory unchanged. Distinguish uncertainty about retrieval from the
[marker's confidence](../decisions/0043-scale-updates-by-marking-confidence.md).
