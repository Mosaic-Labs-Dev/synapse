# ADR-0121: Separate requests for help from demonstrated recall

- **Status:** Proposed for [#331](https://github.com/Mosaic-Labs-Dev/vanilla/issues/331)
- **Date:** 2026-12-16
- **Deciders:** Pending [maintainer review in #516](https://github.com/Mosaic-Labs-Dev/vanilla/issues/516)
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B24](../parameters.md#b24) evaluation guidance only. No weight or cutoff.

## Context

A request can precede any attempt, follow a scored answer or arrive after help in another window. Missing host events leave assistance unknown. The request alone cannot establish a rubric score or a retrieval grade. The [help studies and code audit](../research/331-assistance.md) document mixed associations and missing observations. Neither supports a universal penalty.

## Decision

We will test the following rule offline. Preserve the sequence of events. Use an independently scorable, unaided attempt made before help once. A later explanation cannot erase an observed failure or turn assisted success into clear unaided recall. A skip without an attempt supplies no response to the ability model. Retain uncertain observations for review. Keep the existing memory grade rules in [proposed ADR-0077](0077-fsrs-review-grades.md) separate from the [ability update](0071-ability-update-moment-matching.md).

For ability, withhold an assisted score or one whose independence is unclear. For an existing memory, distinguish success with help from a direct rubric finding of failure despite help under [B24](../parameters.md#b24). Leave new memory onset to [C43](../parameters.md#c43). Keep missing display or submission times unknown. Do not use tool arrival to fit [B3](../parameters.md#b3) or infer rapid guessing under [B4](../parameters.md#b4).

Moving on without revealing an answer preserves [ADR-0014](0014-confidence-signals.md). Showing an answer before an attempt, including via an explanation, would need a superseding decision. No such change is proposed.

## Alternatives considered

Treating every request as failure can penalise help seeking. Giving full credit after help can overstate recall. Deferring uncertain responses can also bias estimates if the omitted trials differ. Compare these alternatives on the same later unaided trials and report coverage before adopting any weight.

## Consequences

In the strict comparison, count an answer as unaided only when the trial protocol establishes that condition, for example a supervised independent probe with the answer recorded before any support. A client log with no help event does not establish it. This is a design judgement, **unverified**.

A host that cannot establish independence could have **zero eligible ability updates and no Good grades**. Keeping only the independently observed failures could bias estimated recall downwards. Report both eligibility and grade coverage per channel, including zero. When there are no independent probes, report that prediction quality cannot be evaluated. Do not deploy the strict rule on the strength of these data.

As an alternative, test a separate “no observed help” proxy in channels with a complete event history for the task. Distinguish a missing log from a complete log containing no request. Compare both with independent observations where available. Help outside the client can still be missed. Never call proxy trials confirmed unaided recall.

To withdraw, retire this proposal and its index entry and revert the B24 guidance. Preserve earlier observations and all existing scoring rules.

## Sources

The [review of help seeking](../research/331-assistance.md#evidence-and-limits) gives full citations and access limits for Otieno et al. (2013), Fancsali et al. (2014) and Miwa et al. (2013). The [matched deferral experiment](../research/340-deferral-bias.md#what-if-only-failures-count) provides a synthetic counterexample to inferring accuracy from graded cases alone. The proposed evidence rule remains an unverified judgement.
