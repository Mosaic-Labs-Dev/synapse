# 0121. Separate requests for help from demonstrated recall

**Status** Proposed for [#331](https://github.com/Mosaic-Labs-Dev/vanilla/issues/331). No behaviour changes while under review.

## Context

A request can precede any attempt, follow a scored answer or arrive after help in another window. Missing host events leave assistance unknown. The request alone cannot establish a rubric score or a retrieval grade.

## Proposal

Preserve the sequence of events. Use an independently scorable, unaided attempt made before help once. A later explanation cannot erase an observed failure or turn assisted success into clear unaided recall. A skip without an attempt supplies no response to the ability model. Retain uncertain observations for review. Keep the existing memory grade rules in [proposed ADR-0077](0077-fsrs-review-grades.md) separate from the [ability update](0071-ability-update-moment-matching.md).

Moving on without revealing an answer preserves [ADR-0014](0014-confidence-signals.md). Showing an answer before an attempt, including via an explanation, would need a superseding decision. No such change is proposed.

## Alternatives and withdrawal

Treating every request as failure can penalise help seeking. Giving full credit after help can overstate recall. Deferring uncertain responses can also bias estimates if the omitted trials differ. Compare these alternatives on the same later unaided trials and report coverage before adopting any weight. Withhold this proposal or retire this entry and its references. Preserve earlier observations and all existing scoring rules.
