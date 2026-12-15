# ADR-0053: Pick by sampling from uncertainty (Thompson sampling)

- **Status:** Accepted as the first version, pending validation in the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C40](../parameters.md#c40)

## Context

We store an estimate and an uncertainty for each ability ([ADR-0011](0011-uncertainty-tracking.md), Proposed). Untested items are meant to be reached by the selector, because uncertainty on a mark-carrying item is worth resolving ([ADR-0038](0038-untested-items-stay-uncertain.md)). If the score in [ADR-0051](0051-score-by-change-in-exam-day-marks.md) used only the estimates, that wouldn't happen. An item wrongly estimated as known, or as hopeless, would never be asked, so the error would never be corrected.

## Decision

- **For each pick, we will draw one plausible ability for every candidate item from its estimate and uncertainty ([C40](../parameters.md#c40)), score the candidates with those draws, and ask the best one.**
- Items we are sure about score the same draw after draw. Uncertain items sometimes score high and get asked, roughly in proportion to the chance that asking them is the best move.
- **No separate exploration bonus or coverage rule.** This is how [ADR-0038](0038-untested-items-stay-uncertain.md)'s coverage happens.
- The placement diagnostic keeps its own rule ([ADR-0012](0012-placement-diagnostic.md)).

## Alternatives considered

- **Score with the estimates only:** never revisits a confident wrong estimate.
- **Add an exploration bonus (upper confidence bound):** works, but adds a weight to tune, with no per-student way to learn it.
- **Ask a random item some fraction of the time:** wastes questions on items that carry no marks.

## Consequences

- Untouched items have the widest uncertainty, so their draws scatter most and they sometimes rank high. That is intended ([ADR-0038](0038-untested-items-stay-uncertain.md)). On average the draw sits at the starting estimate (topic level and prerequisites), so low-weight untouched items rarely win. The teaching and re-orientation time in [ADR-0065](0065-teaching-and-switching-cost-time.md) (Proposed) counts against jumping to them.
- Needs [ADR-0011](0011-uncertainty-tracking.md) to be accepted, since sampling needs an uncertainty.
- Picks are slightly random. Two identical students can get different questions. Logs must store the draw so a pick can be explained afterwards.
- Cheap: one random draw per candidate per pick.

## Sources

- Russo, Van Roy, Kazerouni, Osband & Wen (2018). A tutorial on Thompson sampling. *Foundations and Trends in Machine Learning*, 11(1). https://doi.org/10.1561/2200000070 (sampling from the posterior balances trying uncertain options against using known good ones, with no tuning weight)
- Clément et al. (2024). Randomised trial of the ZPDES tutoring algorithm, arXiv:2402.01669. https://arxiv.org/abs/2402.01669 (in a trial with 265 children, a bandit that explored activities beat an expert-set sequence: 6.74 to 9.38 against 6.83 to 8.36 from pre-test to post-test. That bandit was not Thompson sampling, so this supports exploring, not this exact method.) Not peer reviewed at the time of reading: **unverified**.
- One draw per pick is the standard form of Thompson sampling; using it here is team judgement.
