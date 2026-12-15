# ADR-0060: Detect fatigue and disengagement against the student's own baseline

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B5](../parameters.md#b5) (changed), [C15](../parameters.md#c15) (changed), new rows [C50](../parameters.md#c50), [C51](../parameters.md#c51)

## Context

Sessions end when fatigue sets in, judged from the student's own drop in accuracy and speed ([ADR-0005](0005-engagement-return-not-length.md)). The stop rule also uses fatigue ([ADR-0054](0054-worth-of-a-minute-and-stop-rule.md)). Neither says how fatigue is detected. We don't ask students how tired they are ([ADR-0014](0014-confidence-signals.md)), and we learn only from each student's own data ([ADR-0006](0006-per-student-data-only.md)).

## Decision (proposed)

**Every signal is measured against what the model expected from this student, not against a fixed number.**

1. **Accuracy drift.** After each answer, compare the result with the model's predicted chance of a correct answer (ability × recall). A run of answers below prediction within a session, over a short window ([C51](../parameters.md#c51)), is a fatigue signal. One wrong answer is not.
2. **Speed drift.** Compare each response time with its predicted time ([ADR-0058](0058-expected-time-per-question.md)) on the log scale. Steady slowing within a session is a fatigue signal.
3. **Disengaged answers.** An answer is flagged as disengaged when its log response time is far from the student's own baseline (|z| > 3) **and** recent accuracy is low ([C50](../parameters.md#c50)). Rapid guesses ([B4](../parameters.md#b4)) count here.
4. **Time on task.** Minutes in the current session are tracked. Each student's own point where accuracy starts to drift is fitted from their past sessions ([B5](../parameters.md#b5)). Until then a default session length is used ([C15](../parameters.md#c15)).

**What happens:**

- When signals 1 to 3 show fatigue, or the time-on-task limit is reached, the session **suggests a break or ending**. The last question is a likely win ([ADR-0005](0005-engagement-return-not-length.md)). The student can carry on.
- **Disengaged answers barely update ability**, and they don't update speed ([B10](../parameters.md#b10)). A guess made while switched off says little about what the student knows.

## Alternatives considered

- **Ask the student how tired they are:** we've decided against self-report questions ([ADR-0014](0014-confidence-signals.md)).
- **Fixed session length only:** ignores how this student is doing today.
- **Thresholds pooled from other students:** needs pooled data, which we don't collect.
- **Model fatigue as a depleting resource across the day:** a large naturalistic study found only a small dip across the time of day (see Sources). Time within a session matters more.

## Consequences

- Accuracy drift relies on the student model being right. If the model is wrong, a run of misses can look like fatigue. Using a window, and requiring speed or disengagement signals to agree before ending early, reduces false alarms. How well this works is **unverified**, and the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) should include a tiring student.
- The personal time-on-task limit needs several sessions before it can be fitted.

## Sources

- Chen, Fang, Shi, Sabatini, Greenberg, Frijters & Graesser (2021). Automated disengagement tracking within an intelligent tutoring system. *Frontiers in Artificial Intelligence*, 3, 595627. https://doi.org/10.3389/frai.2020.595627 (each student's baseline was taken from their own early correct answers. Answers with |z| > 3 on log response time and low local accuracy were flagged. Flagged answers were 18.5% correct against 71.8% for the rest, and only accuracy on engaged answers predicted learning gains.)
- Lindner, Lüdtke & Nagy (2019). The onset of rapid-guessing behavior over the course of testing time: a matter of motivation and cognitive resources. *Frontiers in Psychology*, 10, 1533. https://doi.org/10.3389/fpsyg.2019.01533 (rapid guessing rose with item position, and onset timing differed between students, so timing must be fitted per student)
- Randles, Harlow & Inzlicht (2017). A pre-registered naturalistic observation of within domain mental fatigue and domain-general depletion of self-control. *PLoS ONE*, 12(9), e0182980. https://doi.org/10.1371/journal.pone.0182980 (in a large online cognitive-training dataset, accuracy fell after about 28 minutes on task and was 4–5% below its peak by about 50 minutes. Across the time of day it dipped only about 1%. This is not a study setting, so the session-length default based on it is a guess.)
- Unsworth & McMillan (2017). Attentional disengagements in educational contexts: a diary investigation of everyday mind-wandering and distraction. *Cognitive Research: Principles and Implications*, 2, 32. https://doi.org/10.1186/s41235-017-0070-7 (reviews work showing mind-wandering rises as a lecture goes on and is linked to poorer learning)
- Requiring two signals to agree, the window size and the default session length: team judgement, no source.
