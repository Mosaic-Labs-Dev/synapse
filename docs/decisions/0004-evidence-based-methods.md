# ADR-0004: Clean slate: build only on robust learning-science methods

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** [ADR-0002](0002-feynman-gate-core-loop.md)
- **Superseded by:** None
- **Parameters:** None

## Context

The first design ([ADR-0002](0002-feynman-gate-core-loop.md)) put a mandatory Feynman explain-back gate on every concept. Once the objective became exam-day marks per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)), we restarted from the evidence instead of patching the old loop.

## Decision

We drop the earlier methods, including the hard Feynman gate, and build on techniques with robust evidence:

- **Retrieval practice:** the student answers questions, rather than rereading.
- **Spacing:** reviews are spread out over time.
- **Immediate feedback** after each answer.
- **Worked examples that fade into practice:** show full solutions to novices, then remove steps as they improve.
- **Interleaving:** mix problem types, so the student learns to pick the right method.
- **Self-explanation** stays, but as **one tool** the selector can choose ("explain why this step works"), not a gate.

Students attempt before they are shown the answer, except when teaching is the best next step, as with worked examples for new or shaky material.

## Alternatives considered

- **Keep the Feynman gate:** good evidence for self-explanation, but a gate on every item costs time where it earns few marks, and depends on AI judging free text.
- **Rereading, highlighting, summarising:** popular but rated low utility in the main review of study techniques.

## Consequences

- The tutor needs a question generator, a feedback step and a worked-example generator, all tagged to map items.
- The `CLAUDE.md` description of the core loop is out of date and is updated in the same PR as this ADR.
- Pretesting (asking before teaching) is kept; see [ADR-0014](0014-confidence-signals.md).

## Sources

- Dunlosky, Rawson, Marsh, Nathan & Willingham (2013). Improving students' learning with effective learning techniques. *Psychological Science in the Public Interest*, 14(1), 4–58. https://doi.org/10.1177/1529100612453266 (practice testing and distributed practice rated high utility; rereading and highlighting low)
- Roediger & Karpicke (2006). Test-enhanced learning: taking memory tests improves long-term retention. *Psychological Science*, 17(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- Cepeda et al. (2006), spacing; see [ADR-0003](0003-objective-exam-marks-per-minute.md).
- Hattie & Timperley (2007). The power of feedback. *Review of Educational Research*, 77(1), 81–112. https://doi.org/10.3102/003465430298487 (feedback is powerful but its effect varies with type; the specific benefit of *immediate* over delayed feedback is **unverified** here and should be checked)
- Renkl & Atkinson (2003). Structuring the transition from example study to problem solving in cognitive skill acquisition: a cognitive load perspective. *Educational Psychologist*, 38(1), 15–22. https://doi.org/10.1207/S15326985EP3801_3
- Kalyuga, Ayres, Chandler & Sweller (2003). The expertise reversal effect. *Educational Psychologist*, 38(1), 23–31. https://doi.org/10.1207/S15326985EP3801_4 (what helps novices can hurt experts, so support must fade)
- Rohrer & Taylor (2007). The shuffling of mathematics problems improves learning. *Instructional Science*, 35, 481–498. https://doi.org/10.1007/s11251-007-9015-8
- Bisra et al. (2018), self-explanation meta-analysis; see [ADR-0002](0002-feynman-gate-core-loop.md).
