# ADR-0003: Objective is expected exam-day marks per minute of study

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Refined by:** [ADR-0045](0045-exam-date-optional.md) (the exam date is optional) and [ADR-0046](0046-no-exam-date-long-term-retention.md) (Proposed: the objective without one)
- **Parameters:** [B3](../parameters.md#b3), [B7](../parameters.md#b7), [C3](../parameters.md#c3)

## Context

Every later choice (what to ask, when, how to teach) needs one thing to optimise, or the design becomes a list of modes and rules. Students using Synapse are preparing for a specific exam on a specific date, and their time is limited.

## Decision

We will choose every action to **maximise expected exam-day marks per minute of study, within the time left before the exam.**

- Each item in the map ([ADR-0009](0009-map-prerequisite-web.md)) contributes: its **mark weight** × the **probability the student can produce it on the exam date**.
- The probability comes from the student model ([ADR-0010](0010-student-model-irt.md)) combined with forgetting up to the exam date (FSRS).
- "Deep understanding" versus "cramming" is not a mode switch. It falls out of the objective: with months to go, building prerequisites and spacing pays most; with days to go, high-weight items that will still be remembered on the day pay most.
- **Exam type matters as much as time.** Past papers tell us the formats (calculation, short answer, essay) and command words, and practice should match them.

## Alternatives considered

- **Maximise mastery of everything:** ignores the deadline and the fact that some topics carry more marks.
- **Maximise long-term retention:** a good goal, but not what the student came for, and it ignores the exam date.
- **Separate "learn" and "cram" modes:** two policies to tune and a switch point to guess. One objective handles both.
- **Maximise time on app:** rejected; see [ADR-0005](0005-engagement-return-not-length.md).

## Consequences

- Needs mark weights per item (from past papers, or a weaker heuristic without them: register [C3](../parameters.md#c3)).
- Needs an estimate of time per question ([B3](../parameters.md#b3)), because the objective is per minute.
- Needs the exam date from the student.
- A fixed target success rate is not needed; the right difficulty emerges from this objective ([ADR-0010](0010-student-model-irt.md)).

## Sources

- Lindsey, Shroyer, Pashler & Mozer (2014). Improving students' long-term knowledge retention through personalized review. *Psychological Science*, 25(3), 639–647. https://doi.org/10.1177/0956797613504302 (model-driven review beat massed study by 16.5% and a fixed spaced schedule by 10.0% on a cumulative exam)
- Cepeda, Pashler, Vul, Wixted & Rohrer (2006). Distributed practice in verbal recall tasks: a review and quantitative synthesis. *Psychological Bulletin*, 132(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354 (the best gap between study sessions grows with the time to the test, so the exam date belongs in the objective)
- Morris, Bransford & Franks (1977). Levels of processing versus transfer appropriate processing. *Journal of Verbal Learning and Verbal Behavior*, 16(5), 519–533. https://doi.org/10.1016/S0022-5371(77)80016-9 (memory is best when practice matches the test, which is why exam format matters)
- The "marks per minute" framing itself: team judgement, no source.
