# ADR-0004: Build on robust learning-science methods

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

We are rebuilding the design from first principles ([ADR-0002](0002-rebuild-from-first-principles.md)). With the objective set as exam-day marks per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)), the next question is which teaching methods to build on.

## Decision

We build on techniques with robust evidence:

- **Retrieval practice:** the student answers questions, rather than rereading.
- **Spacing:** reviews are spread out over time.
- **Immediate feedback** after each answer.
- **Worked examples that fade into practice:** show full solutions to novices, then remove steps as they improve.
- **Interleaving:** mix problem types, so the student learns to pick the right method.
- **Self-explanation:** prompts such as "explain why this step works", as **one tool** the selector can choose, not a required step.

Students attempt before they are shown the answer, except when teaching is the best next step, as with worked examples for new or shaky material.

## Alternatives considered

- **Make self-explanation a required step on every item:** good evidence for self-explanation, but requiring it everywhere costs time where it earns few marks, and depends on AI judging free text.
- **Rereading, highlighting, summarising:** popular but rated low utility in the main review of study techniques.

## Consequences

- The tutor needs a question generator, a feedback step and a worked-example generator, all tagged to map items.
- Pretesting (asking before teaching) is kept; see [ADR-0014](0014-confidence-signals.md).

## Sources

- Dunlosky, Rawson, Marsh, Nathan & Willingham (2013). Improving students' learning with effective learning techniques. *Psychological Science in the Public Interest*, 14(1), 4–58. https://doi.org/10.1177/1529100612453266 (practice testing and distributed practice rated high utility; rereading and highlighting low)
- Roediger & Karpicke (2006). Test-enhanced learning: taking memory tests improves long-term retention. *Psychological Science*, 17(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- Cepeda et al. (2006), spacing; see [ADR-0003](0003-objective-exam-marks-per-minute.md).
- Hattie & Timperley (2007). The power of feedback. *Review of Educational Research*, 77(1), 81–112. https://doi.org/10.3102/003465430298487 (feedback is powerful but its effect varies with type; the specific benefit of *immediate* over delayed feedback is **unverified** here and should be checked)
- Renkl & Atkinson (2003). Structuring the transition from example study to problem solving in cognitive skill acquisition: a cognitive load perspective. *Educational Psychologist*, 38(1), 15–22. https://doi.org/10.1207/S15326985EP3801_3
- Kalyuga, Ayres, Chandler & Sweller (2003). The expertise reversal effect. *Educational Psychologist*, 38(1), 23–31. https://doi.org/10.1207/S15326985EP3801_4 (what helps novices can hurt experts, so support must fade)
- Rohrer & Taylor (2007). The shuffling of mathematics problems improves learning. *Instructional Science*, 35, 481–498. https://doi.org/10.1007/s11251-007-9015-8
- Bisra, Liu, Nesbit, Salimi & Winne (2018). Inducing self-explanation: a meta-analysis. *Educational Psychology Review*, 30, 703–725. https://doi.org/10.1007/s10648-018-9434-x (69 effect sizes, overall g = 0.55)
