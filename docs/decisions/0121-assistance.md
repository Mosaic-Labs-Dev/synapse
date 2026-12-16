# 0121. Separate requests for help from demonstrated recall

**Status** Proposed for [#331](https://github.com/Mosaic-Labs-Dev/vanilla/issues/331). [Human review #516](https://github.com/Mosaic-Labs-Dev/vanilla/issues/516). No behaviour changes while under review.

## Context

A request can precede any attempt, follow a scored answer or arrive after help in another window. Missing host events leave assistance unknown. The request alone cannot establish a rubric score or a retrieval grade. The [help studies and code audit](../research/331-assistance.md) document mixed associations and missing observations. Neither supports a universal penalty.

## Proposal

Preserve the sequence of events. Use an independently scorable, unaided attempt made before help once. A later explanation cannot erase an observed failure or turn assisted success into clear unaided recall. A skip without an attempt supplies no response to the ability model. Retain uncertain observations for review. Keep the existing memory grade rules in [proposed ADR-0077](0077-fsrs-review-grades.md) separate from the [ability update](0071-ability-update-moment-matching.md).

For ability, withhold an assisted score or one whose independence is unclear. For an existing memory, distinguish success with help from a direct rubric finding of failure despite help under [B24](../parameters.md#b24). Leave new memory onset to [C43](../parameters.md#c43). Keep missing display or submission times unknown. Do not use tool arrival to fit [B3](../parameters.md#b3) or infer rapid guessing under [B4](../parameters.md#b4).

Moving on without revealing an answer preserves [ADR-0014](0014-confidence-signals.md). Showing an answer before an attempt, including via an explanation, would need a superseding decision. No such change is proposed.

## Alternatives and withdrawal

Treating every request as failure can penalise help seeking. Giving full credit after help can overstate recall. Deferring uncertain responses can also bias estimates if the omitted trials differ. Compare these alternatives on the same later unaided trials and report coverage before adopting any weight. Withhold this proposal or retire this entry and its references. Preserve earlier observations and all existing scoring rules.
