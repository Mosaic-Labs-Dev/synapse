# What does a wait between questions cost?

[Research #496](https://github.com/Mosaic-Labs-Dev/vanilla/issues/496) · [Decision #487](https://github.com/Mosaic-Labs-Dev/vanilla/issues/487) · [Exam marks per minute](../decisions/0003-objective-exam-marks-per-minute.md)

**Count only the time a student spends waiting after they are ready to continue.** For the first simulator comparison, advance the clock without changing focus or adding a chance of quitting. Even then, waits can displace practice and move reviews later. This is a proposed baseline. The additional effect on learning or return remains **unverified**. Leave the [tolerated wait](../parameters.md#c90) **TBD**. No grace period, recovery credit or penalty follows from the evidence below.

[ADR-0032](../decisions/0032-heavy-formats-prepared-ahead.md) gives students other questions while heavy content renders. [ADR-0037](../decisions/0037-runtime-model-bursts.md) proposes writing a batch while they answer. Both aim to avoid waits. Neither supplies a behavioural estimate. A long generation can cost no study time if other work covers it. A short delay repeated between questions can consume time even if nobody leaves. The [C27](../parameters.md#c27) estimate of batch-writing time is untested and cannot establish tolerance.

## What the studies can tell us

Targeted review on 16 December 2026. The question is whether an enforced pause before the next usable tutor question changes behaviour or later marks **beyond the lost time**. The audit uses no learner records or measured client waits. Ratings apply to the stated uses. Ages and conflicts of interest are unverified unless given.

### Online learning and screen updates

The following four leads come from [#496](https://github.com/Mosaic-Labs-Dev/vanilla/issues/496). The original reports and their abstracts could not be checked independently. The descriptions in this table are **unverified** and carry **no** weight in estimating a threshold. Authors, sample sizes, exact interventions, effect sizes, uncertainty and peer review remain unchecked.

| Lead | Population and delay reported in the issue | Outcome and limits |
| --- | --- | --- |
| INSEAD, [Microdelays disrupt online learning](https://www.insead.edu/faculty-research/publications/journal-articles/microdelays-disrupt-online-learning) | Online learners in a field study, 1–2 seconds. Course, ages and location of the delay within the task unknown. | Reported association with lower engagement and achievement. Exposure assignment, adjustment for lost practice and definitions of engagement and achievement are unknown. No dropout estimate follows. |
| ASEE, [multi-centre investigation of network latency and pedagogic efficacy](https://coed.asee.org/wp-content/uploads/2020/08/11-Results-for-a-Multi-Center-Investigation-of-the-Effects-of-Network-Latency-and-Pedagogic-Efficacy.pdf) | Engineering education, screen updates. Cohorts and delay lengths unknown. | The issue mentions threshold effects across engineering studies. The outcome, direction and breakpoint for this paper are unknown. |
| ASEE, [paper 1824](https://peer.asee.org/1824.pdf) | Screen updates in education. Sample and delay lengths unknown. | The specific learning or tolerance measure and result are unknown. Independence from the multi-centre study is unverified. |
| Memorial University, [1983 thesis on computer-generated delays](https://research.library.mun.ca/4398) | Computer-assisted instruction, random delays up to about 16 seconds. Student group and distribution unknown. | Reportedly no difference in achievement. Without precision or a test of equivalence this cannot establish a harmless interval. It leaves abandonment open. |

**One related experiment has an accessible abstract.** H. Francis Bush, James Squire, Gerald Sullivan, Vonda Walsh, Anthony English & Rosie Bolen, [An Investigation of the Effect of Network Latency on Pedagogic Efficacy: A Comparison of Disciplines](https://eric.ed.gov/?id=EJ1056383), ERIC EJ1056383. The [archived abstract](https://github.com/GGlassworks/Gusto-Knowledge-Base-Nuclear-0001/blob/ca377d9f8d969d3374381268834b4a916a1e2909/education/2025-08-01T21-11-08-888Z-education-Journal%20Articles-2025-08-01T10-25-49-612Z-675e11ac.json) reports lower tolerance of screen-update delays among college students in engineering and science than in humanities. It omits sample size, timings, the definition of tolerance, magnitude and uncertainty. Year, venue, peer review and overlap with the ASEE reports remain unverified. **Weak** evidence that tolerance could vary by course. Lag while manipulating a display can interfere with the task itself. A pause between completed tasks may work differently.

### When the delay changes what students do

- **Access to information.** M. J. Wood, M. Fry & M. R. Blair (2010), [The Price is Right: A High Information Access Cost Facilitates Category Learning](https://escholarship.org/uc/item/03g3q8m6), *Proceedings of the 32nd Annual Meeting of the Cognitive Science Society*, 236–241. Peer-reviewed [archived text, pp. 237–238](https://github.com/anselmrothe/dtm/blob/e752f646904f8f9dd6764019747b7c59dcbca63b/text_data/volume_32/The%20Price%20is%20Right%20A%20High%20Information%20Access%20Cost%20Facilitates%20Category%20Learning.txt#L201-L329). The authors randomly assigned 149 Simon Fraser introductory psychology undergraduates to reveal features of fictional microorganisms instantly or after hovering for 3 seconds. After 20 exclusions for computer errors or random responding, 49/64 with delay and 45/65 without reached 25 consecutive correct classifications by trial 200 (p > .30). Among those who succeeded, the delayed group took fewer trials on average (57.5 versus 76.2, t(92) = 2.37, p < .05). That comparison conditions on success after assignment. [The authors caution](https://github.com/anselmrothe/dtm/blob/e752f646904f8f9dd6764019747b7c59dcbca63b/text_data/volume_32/The%20Price%20is%20Right%20A%20High%20Information%20Access%20Cost%20Facilitates%20Category%20Learning.txt#L451-L465) that longer trials could still increase total training time. University and Canadian research funding acknowledged. **Moderate** for feature access, **weak** for a compulsory gap. Students could reduce waiting by inspecting fewer features.
- **Timing of feedback.** A. C. Butler, J. D. Karpicke & H. L. Roediger III (2007), [The effect of type and timing of feedback on learning from multiple-choice tests](https://doi.org/10.1037/1076-898X.13.4.273), *Journal of Experimental Psychology: Applied* 13(4), 273–281, pp. 274–278. Peer-reviewed laboratory experiments, full-text transcription. Washington University undergraduates read passages and answered multiple-choice questions. In the first experiment (48 students), feedback after the test and a 10-minute distractor task yielded .73 correct on next-day cued recall versus .68 with immediate feedback (timing p = .34). In the second (40 students), next-day feedback yielded .70 versus .60 on week-later recall (d = .47). The experiments also changed how conditions were assigned. McDonnell Foundation and Institute of Education Sciences support. **Moderate** for the timing of corrective information. Students did other things in the interval. Neither experiment estimates the benefit or cost of staring at a loading screen.

### Response-time guidance

- R. B. Miller (1968), [Response time in man-computer conversational transactions](https://doi.org/10.1145/1476589.1476628), *AFIPS Fall Joint Computer Conference*, Part I, 267–277. The IBM author separates indirect laboratory evidence about judging intervals between clicks from [his estimates for skilled users](https://github.com/street100/chirality/blob/805e5546edac6fbfa45f7477bb189b7ec1ae6af3/.planning/sources/PBMILLER68.txt#L302-L375). In the [archived transcription, p. 274, topic 10](https://github.com/street100/chirality/blob/805e5546edac6fbfa45f7477bb189b7ec1ae6af3/.planning/sources/PBMILLER68.txt#L628-L652), he suggests at most 1 second for the first lines of a new page while reading and calls even half a second long while searching. He recommends testing estimates in real tasks.
- J. Nielsen (1993), [Response Times: The 3 Important Limits](https://www.nngroup.com/articles/response-times-3-important-limits/), Nielsen Norman Group. A [reproduced excerpt from *Usability Engineering*, chapter 5](https://github.com/randhirprem/node/blob/bf5dc7aa878a467f9bdc2312d55f529b74ba0c90/PERFORMANCE-EXAMPLE/README.md#L3-L10) gives approximate limits for an apparently instant reaction (0.1 seconds), uninterrupted thought (1 second) and attention to a dialogue (10 seconds). This practitioner advice draws on earlier work including Miller.

Both give **weak** support for testing perceived responsiveness and **none** for a learning penalty. Neither provides a student sample or an estimate of exam performance or abandonment for these times.

## What the simulator charges

Static audit of [dev at 0aa43a3](https://github.com/Mosaic-Labs-Dev/vanilla/tree/0aa43a3e0ba19dee4b544b3aeab9ab8e6f756c49), 16 December 2026. **Strong** evidence about these code paths only.

- The [selector](../../packages/core/src/selector/score.ts#L247-L278) predicts answer time and can add teaching, expected re-teaching and switching. The simulator [charges the realised components](../../packages/sim/src/simulate.ts#L271-L325) and [fits speed from answer time](../../packages/sim/src/simulate.ts#L388-L394). Neither includes generation latency.
- In the [session loop](../../packages/sim/src/simulate.ts#L120-L213), putting waiting into `outcome.minutes` would count it as work in both focus models. Calling it a break would instead [credit recovery](../../packages/core/src/selector/pacing.ts#L34-L50). Skipping a day and following a stop suggestion have no wait input. Neither measures abandonment due to delay.
- The loop checks available time before a whole question or break. Either can overrun. `endOnWin` can add a further question outside the loop. [Matching students and papers](../../packages/sim/src/experiment.ts#L85-L126) therefore does not guarantee equal elapsed minutes. The [paired comparison](../../packages/sim/src/report.ts#L80-L106) uses exam marks. The [summary](../../packages/sim/src/report.ts#L191-L226) reports minutes separately.

## How to compare preparation options

For [#469](https://github.com/Mosaic-Labs-Dev/vanilla/issues/469) and [#495](https://github.com/Mosaic-Labs-Dev/vanilla/issues/495), measure from when the student needs the next action until valid content is usable on the client. Include any necessary wake, marking, delivery and rendering. Count the union of blocked intervals within the budget, excluding time already spent answering, reading feedback, taking a planned break or working on a valid alternative. Charge that alternative its own time and retain its learning consequences. Never add a provider duration to a gap that already includes it.

For an uninterrupted gap on one monotonic clock, use `max(0, min(usable, budgetEnd) − need)`. When both resources are required, use the later completion. When either suffices, use the earlier. If the student leaves, stop counting at departure. If observation ends before readiness, record the incomplete wait separately.

### Timing control

Two operations run together while the student works until time 1. They finish at 2 and 3. If both are required, the student waits from 1 to 3, two units. Adding the remaining durations would charge three. Run with Python 3. Units are arbitrary and supply no latency prior.

```python
def wait(need, usable, end):
    return max(0, min(usable, end) - need)

assert wait(1, max(2, 3), 3) == 2
assert wait(1, min(2, 3), 3) == 1
assert wait(1, max(0, 1), 3) == 0
assert wait(1, max(2, 3), 2) == 1
```

In the last case the budget expires before delivery. Record an unfinished request with no attempt or learning credit. Advance elapsed time before evaluating recall and updating memory. Recheck the budget before answering, including any extra final question. During a pure wait hold both focus states fixed. Keep waits out of work stretches, recovery, speed fitting, guessing and accuracy updates. This isolates time cost without assigning fatigue under [ADR-0060](../decisions/0060-detect-fatigue-from-own-baseline.md).

Compare against on-demand generation using matched students, seeds, exam papers and time budgets across the [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) models. To recover the current baseline with a one-question batch and zero latency, select only after applying the preceding update. Keep the same stopping rule and random draws, without early refill or extra selector draws. To measure stale choices, [retain the noise for each item](https://github.com/Mosaic-Labs-Dev/vanilla/blob/f5174f5/docs/research/490-stored-draws.md) and score again with updated beliefs. A shared seed alone can pair the wrong items. Report disagreement after fresh draws separately. If the comparison imposes a stricter cap, rerun the baseline with that cap too. Report paired exam marks, actual minutes including waits and breaks, overruns, and marks per elapsed minute for positive durations. Flag zero-time runs separately. Report waits, hits, stale choices, discarded work, calls, tokens and chat turns alongside the result.

Use measured latency profiles by client and wake mode from [#383](https://github.com/Mosaic-Labs-Dev/vanilla/issues/383) and by desktop provider and tier from [#464](https://github.com/Mosaic-Labs-Dev/vanilla/issues/464) when available. A batch reaching the server can still take time to appear. Keep failures and incomplete observations. Leave #487 open until the comparison shows whether saved time earns enough extra practice to justify the costs.

## What could change the recommendation?

[#144](https://github.com/Mosaic-Labs-Dev/vanilla/issues/144) defines answer time from first display to submission. [Migration 0002](../../packages/core/migrations/0002_sessions_attempts_marks.sql#L14-L32) permits missing timing, including chat writes. Neither queue age nor gaps between answers identify waiting. Completed attempts omit students who left before the next display.

With consent, record need, first usable display, failures and exits locally for [one student at a time](../decisions/0006-per-student-data-only.md). Separate voluntary exits from session limits, connectivity loss and unknown outcomes. Compare subsequent response speed and accuracy, delayed recall on matched material and [return on later days](../decisions/0005-engagement-return-not-length.md). Account for difficulty, feedback, format, device, session position and prior waits. For example, if harder tasks take longer to generate and also depress accuracy, a timing comparison alone could misattribute the difference to waiting.

For a causal check, randomise preparation availability within the learner where feasible, keeping the selected content and feedback rule the same. Compare assigned conditions including failed deliveries and exits. With equal study budgets the estimated effect includes displaced practice. To test for a further learning effect, run a separate comparison with matched practice opportunities and retention intervals. Changes in content, feedback or which trials have observed outcomes limit that interpretation. Check whether an added behavioural model improves predictions on later sessions before using one. Sparse observations leave tolerance unresolved.
