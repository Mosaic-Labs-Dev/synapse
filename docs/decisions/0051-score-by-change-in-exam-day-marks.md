# ADR-0051: Score each question by the change it makes to exam-day marks

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B3](../parameters.md#b3), [B6](../parameters.md#b6), [C37](../parameters.md#c37), [C42](../parameters.md#c42)

## Context

The objective is expected exam-day marks per minute of study ([ADR-0003](0003-objective-exam-marks-per-minute.md)), and the loop picks an item and a framing together ([ADR-0008](0008-architecture-map-loop-calendar.md)). That says what to maximise, but not how to score one candidate question. A simple score, "mark weight × mastery gained now ÷ time", leaves out three things. What is learned today can be forgotten by the exam. A review is worth more or less depending on when it happens. And a question now changes how useful later questions will be.

## Decision (proposed)

- **We will keep picking one question at a time, choosing the highest value per minute.** We will not try to plan the whole sequence up to the exam in one go.
- **We will score a candidate (item i, framing f) as:**
  score = w_i × [P_i(exam | asked now) − P_i(exam | not asked now)] ÷ expected minutes for (i, f)
  - w_i is the item's marks at stake ([ADR-0030](0030-marks-at-stake.md)).
  - P_i(exam) is the chance the student can produce the item on exam day: the ability-based chance ([ADR-0010](0010-student-model-irt.md)) × FSRS recall on the exam date ([B6](../parameters.md#b6)). Prerequisites enter as in [ADR-0052](0052-prerequisites-carry-value.md).
  - "Asked now" averages two outcomes, weighted by the predicted chance of a correct answer: success raises FSRS stability, and failure lowers it.
  - Expected minutes come from [B3](../parameters.md#b3).
- **Future reviews in the projection ([C37](../parameters.md#c37)).** Two versions will be compared in simulation ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)), and we keep whichever does better:
  - **Version 0** projects to the exam assuming no further reviews. It is cheap, but it favours reviewing late.
  - **Version 1** assumes the item will be reviewed again whenever the calendar's plan says it is due. This is a "rollout" of the existing plan, which handles spacing properly.
- **Several exams.** An item that several of the student's exams test counts once for each exam, with that exam's weight and date. This is how knowledge needed later (a cumulative final, a follow-on module) gets credit.
- **No bonus for recall after the exam ([C42](../parameters.md#c42) = 0).** See the alternatives below.

## Alternatives considered

- **Mastery gained now:** ignores forgetting before the exam and the timing of reviews. Spacing research shows that timing changes how much a review is worth.
- **Plan the whole sequence exactly:** this is a planning problem with hidden state (a POMDP). Even a simpler version with forgetting is NP-hard (Hunziker et al., 2019). Shallow lookahead is what has worked in practice (Rafferty et al., 2016).
- **Learn a policy with reinforcement learning:** needs far more data than one student produces, and we don't pool ([ADR-0006](0006-per-student-data-only.md)). A review found that RL sequencing worked best when built on models from learning science (Doroudi et al., 2019).
- **A bonus for recall some weeks after the exam:** we considered adding this to discourage last-minute cramming. **No evidence says it raises exam marks.** Spaced review does lead to more retention after a delay (Lindsey et al., 2014; Cepeda et al., 2008). But whether to value that beyond the exam is a value choice, not a finding. [ADR-0003](0003-objective-exam-marks-per-minute.md) already rejected long-term retention as the goal. The problem the bonus was meant to fix, version 0 favouring late reviews, is handled by version 1. Real later needs are handled by adding the later exam. The no-exam-date case is [ADR-0046](0046-no-exam-date-long-term-retention.md).

## Consequences

- The selector needs an FSRS projection to the exam date for each candidate. This is a few arithmetic steps per item, cheap enough for every pick.
- The "deep learning versus cramming" behaviour still emerges from one objective. With months to go, early reviews pay through higher stability. With days to go, recent reviews of high-weight items pay.
- If the evidence shows students need knowledge after the exam, the fix is an explicit later exam or goal date, not a hidden weight.
- Risk: FSRS was fitted on flashcard reviews. Its forgetting curve is **unverified** for multi-step problems and essays. Log predicted against actual recall.

## Sources

- Hunziker, Chen, Mac Aodha, Gomez-Rodriguez, Krause, Perona, Yue & Singla (2019). Teaching multiple concepts to a forgetful learner. *NeurIPS 32*. https://papers.nips.cc/paper/2019/file/2952351097998ac1240cb2ab7333a3d2-Paper.pdf (the best sequence under forgetting is NP-hard. Picking the largest expected gain one step at a time has a provable near-optimality bound under conditions on the memory model, and it beat standard schedulers in two user studies)
- Bertsekas, Tsitsiklis & Wu (1997). Rollout algorithms for combinatorial optimization. *Journal of Heuristics*, 3(3), 245–262. https://doi.org/10.1023/A:1009635226865 (scoring each choice by rolling out a base plan does at least as well as the base plan, under conditions stated in the paper)
- Tabibian, Upadhyay, De, Zarezade, Schölkopf & Gomez-Rodriguez (2019). Enhancing human learning via spaced repetition optimization. *PNAS*, 116(10), 3988–3993. https://doi.org/10.1073/pnas.1815156116 (the best review rate rises as the chance of forgetting rises)
- Ye, Su & Cao (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. *KDD '22*. https://doi.org/10.1145/3534678.3539081 (scheduling as cost-minimisation over a memory model, the approach FSRS builds on)
- Cepeda, Vul, Rohrer, Wixted & Pashler (2008). Spacing effects in learning: a temporal ridgeline of optimal retention. *Psychological Science*, 19(11), 1095–1102. https://doi.org/10.1111/j.1467-9280.2008.02209.x (the best gap was about 20–40% of a one-week test delay and 5–10% of a one-year delay, so timing relative to the exam matters)
- Lindsey, Shroyer, Pashler & Mozer (2014). Improving students' long-term knowledge retention through personalized review. *Psychological Science*, 25(3), 639–647. https://doi.org/10.1177/0956797613504302 (massed review did best on immediate chapter quizzes, while spaced and personalised review did better on delayed exams)
- Rafferty, Brunskill, Griffiths & Shafto (2016). Faster teaching via POMDP planning. *Cognitive Science*, 40(6), 1290–1332. https://doi.org/10.1111/cogs.12290 (a two-step lookahead with time in the reward taught faster than a random policy)
- Doroudi, Aleven & Brunskill (2019). Where's the reward? A review of reinforcement learning for instructional sequencing. *International Journal of Artificial Intelligence in Education*, 29, 568–620. https://doi.org/10.1007/s40593-019-00187-x (just over half of the studies beat their baselines; the successes were constrained by learning-science theory). Page numbers are **unverified**.
- Not adding a post-exam bonus, and crediting later exams instead: team judgement, no source.
