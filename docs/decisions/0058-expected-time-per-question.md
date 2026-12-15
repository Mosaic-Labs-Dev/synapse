# ADR-0058: Expected time per question: format baseline, scaled by difficulty and the student's own speed

- **Status:** Accepted as the first version, pending validation in the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B3](../parameters.md#b3) (changed), [B4](../parameters.md#b4), new rows [B10](../parameters.md#b10), [C59](../parameters.md#c59)

## Context

The question score divides by expected minutes ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)), so a wrong time estimate distorts every choice. [B3](../parameters.md#b3) only said "a guess per format, then the student's own timings". Students differ a lot in speed, and harder questions usually take longer. We learn only from each student's own data ([ADR-0006](0006-per-student-data-only.md)).

## Decision

**expected minutes for question q of format f = baseline_f × difficulty factor(q) × personal speed factor**

- **Baseline per format ([B3](../parameters.md#b3)).** A starting guess for each format (multiple choice, short answer, calculation, essay and so on).
- **Difficulty factor ([C59](../parameters.md#c59)).** Harder questions are expected to take longer: the factor is exp(ρ × difficulty), using the question's IRT difficulty in logits ([ADR-0010](0010-student-model-irt.md)). The slope ρ starts as a small positive guess and is re-fitted from this student's times once there are enough answers.
- **Personal speed factor ([B10](../parameters.md#b10)).** Starts at 1. **After every answer** it is updated from that student's own response time only, never from other students. The update works on the log scale: log(actual ÷ predicted) moves the estimate, with recent answers counting fully and the estimate settling as answers build up (a Bayesian update of a normal mean).
- **Times that would mislead are left out of the update:** rapid guesses ([B4](../parameters.md#b4)) and times far above the prediction, which usually mean the student stepped away.
- Once a student has enough answers in a format, that format's baseline is also re-fitted from their own times, as [B3](../parameters.md#b3) already said.

## Alternatives considered

- **Fixed time per format:** ignores that some students are twice as fast as others, so the "per minute" in the objective would be wrong for them.
- **Average times across all students:** needs pooled data, which we don't collect ([ADR-0006](0006-per-student-data-only.md)).
- **Ignore difficulty:** in most large tests, harder items take longer. But the link varies, and in one test it ran the other way (see Sources), so it is a fitted slope, not a fixed rule.
- **Ask the LLM to estimate the time of each question:** possible later, but it is another unchecked model judgement, and the student's own times are better evidence once there are a few.

## Consequences

- The same formula gives the response-time baseline that confidence reading needs ([ADR-0014](0014-confidence-signals.md)): "fast" or "slow" is judged against this prediction.
- Early estimates are rough, since the baselines and ρ are guesses until the student has answered enough questions.
- Time spent on a lesson, on feedback after a wrong answer, and on re-orienting after a jump across the map is added on top of this answer time by [ADR-0065](0065-teaching-and-switching-cost-time.md) (Proposed).

## Sources

- van der Linden (2006). A lognormal model for response times on test items. *Journal of Educational and Behavioral Statistics*, 31(2), 181–204. https://doi.org/10.3102/10769986031002181 (log response time = how time-consuming the item is − how fast the person is + noise. This is the multiplicative baseline × speed form used here.)
- van der Linden (2007). A hierarchical framework for modeling speed and accuracy on test items. *Psychometrika*, 72(3), 287–308. https://doi.org/10.1007/s11336-006-1478-z (speed is a property of the person, estimated alongside ability)
- van der Linden (2009). Conceptual issues in response-time modeling. *Journal of Educational Measurement*, 46(3), 247–272. https://stat.cmu.edu/~brian/463-663/project-part-two/JEM%202009,%20247-272.pdf (reported correlations between item difficulty and time intensity of .65, .30, .51 and −.33 across four tests, so difficulty usually predicts time but not always)
- Baselines per format, the starting slope ρ and the cut-off for "stepped away": team judgement, no source.
