# ADR-0014: Read confidence from correctness and response time, not a self-report question

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B3](../parameters.md#b3), [B4](../parameters.md#b4)

## Context

A correct answer can be a lucky guess. One way to tell is to ask "did you guess, were you unsure, or did you know it?" after each answer, but that adds a tap to every question and depends on students judging themselves well.

## Decision

- **No explicit confidence question** after answers.
- Use **correctness plus response time**, measured **against the student's own pace** ([B3](../parameters.md#b3)). A very fast answer can be a rapid guess ([B4](../parameters.md#b4)) and counts for less.
- Students **always attempt an answer** before being shown it, because the benefit of pretesting depends on making the attempt.
- An optional one-tap "I'm guessing" toggle is a separate, proposed decision: [ADR-0015](0015-optional-guessing-toggle.md).

## Alternatives considered

- **Ask for confidence every time:** richer signal, but friction on every question, and self-reports may be poorly calibrated (**unverified** for our setting).
- **Correctness only:** ignores the useful signal in timing.
- **Allow "skip / show me":** removes the attempt that pretesting relies on.

## Consequences

- We need per-student timing norms, which start from a guess per format.
- Slow answers are ambiguous (careful, or distracted). We only use the fast end as a signal for now.

## Sources

- Wise & Kong (2005). Response time effort: a new measure of examinee motivation in computer-based tests. *Applied Measurement in Education*, 18(2), 163–183. https://doi.org/10.1207/s15324818ame1802_2
- Wise & DeMars (2006). An application of item response time: the effort-moderated IRT model. *Journal of Educational Measurement*, 43(1), 19–38. https://doi.org/10.1111/j.1745-3984.2006.00002.x
- van der Linden (2007). A hierarchical framework for modeling speed and accuracy on test items. *Psychometrika*, 72(3), 287–308. https://doi.org/10.1007/s11336-006-1478-z (time relative to the person's own speed, not an absolute cutoff)
- Richland, Kornell & Kao (2009). The pretesting effect: do unsuccessful retrieval attempts enhance learning? *Journal of Experimental Psychology: Applied*, 15(3), 243–257. https://doi.org/10.1037/a0016496
- Kornell, Hays & Bjork (2009). Unsuccessful retrieval attempts enhance subsequent learning. *Journal of Experimental Psychology: Learning, Memory, and Cognition*, 35(4), 989–998. https://doi.org/10.1037/a0015729
