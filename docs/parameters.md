# Parameter register

Every value the Synapse design depends on, and where it comes from.

Our aim is for values to **emerge from each student's own data**. Where that isn't possible yet, this page says so plainly, so anyone can see what is a guess and suggest something better. The reasoning behind each value is in the linked [decision record](decisions/README.md).

Values fall into three groups. IDs are never reused, so a gap in the numbering means a value was removed.

The groups:

- **A. Fixed by logic.** Maths or a structural rule. Fine to hard-code.
- **B. Default, then learned per student.** Starts from a default and is re-tuned from the student's own answers.
- **C. Hard-coded guess.** No clear way to learn it yet, usually because learning it would need many students' data, which we don't pool ([ADR-0006](decisions/0006-per-student-data-only.md)). **This is where the system is most likely to be confidently wrong.**

"TBD" means the decision exists but nobody has picked a number yet. Don't invent one in code: pick it in a PR and update this row.

**Status** is one of: *Accepted* (value agreed), *Proposed* (suggested, not agreed), *TBD* (needs a value).

## A. Fixed by logic

| ID | Parameter | Value | Why it's fixed | Source | Status | ADR |
|---|---|---|---|---|---|---|
| <a id="a1"></a>A1 | Guessing floor per question format | 1/k for k-option multiple choice (0.25 for four options); 0 for free response | The chance of a blind guess being right; maths, not a guess | Lord (1980), IRT guessing parameter | Accepted | [0010](decisions/0010-student-model-irt.md), [0012](decisions/0012-placement-diagnostic.md) |
| <a id="a2"></a>A2 | Cycles allowed in the map | None | "A needs B and B needs A" can't both be true for prerequisites | Structural rule | Accepted | [0009](decisions/0009-map-prerequisite-web.md) |
| <a id="a3"></a>A3 | Edges stored | Direct prerequisites only (indirect ones removed) | Indirect links follow from direct ones; storing both double-counts | Structural rule | Accepted | [0009](decisions/0009-map-prerequisite-web.md) |
| <a id="a4"></a>A4 | Syllabus gate on item weight | 0 if the topic is off the current syllabus, 1 if on | A topic that can't be examined is worth no marks | Structural rule | Proposed | [0022](decisions/0022-item-weight-formula.md) |
| <a id="a5"></a>A5 | Items per lecture section | At least 1 | A section that teaches nothing testable means extraction missed something | Structural rule | Proposed | [0050](decisions/0050-extraction-pipeline.md) |
| <a id="a6"></a>A6 | Items per past-paper part | At least 1 | Every examinable part tests something on the map; if not, the map has a gap | Structural rule | Proposed | [0050](decisions/0050-extraction-pipeline.md) |
| <a id="a7"></a>A7 | Worth of a minute on a given day | The score of the last question that fits within that day's planned minutes; recomputed each night | It is defined by the plan, not chosen: the value of the marginal minute under the day's time budget | Standard Lagrangian view of a budget; applying it here is team judgement | Proposed | [0054](decisions/0054-worth-of-a-minute-and-stop-rule.md) |
| <a id="a8"></a>A8 | How prerequisites combine into an item's exam-day chance | AND group: product of the prerequisites' chances. OR group: 1 − product of (1 − each chance) | Probability rules, **if** prerequisites are forgotten independently (**unverified**). May double count with the prerequisite nudge to starting ability in [ADR-0010](decisions/0010-student-model-irt.md): check in simulation | Doignon & Falmagne (1985) for AND/OR structure | Proposed | [0052](decisions/0052-prerequisites-carry-value.md) |

## B. Default, then learned per student

| ID | Parameter | Starting value | How it is learned | Source | Status | ADR |
|---|---|---|---|---|---|---|
| <a id="b1"></a>B1 | Starting uncertainty for an untested item | TBD | Empirical Bayes: re-fit from the spread of this student's own estimates once they have enough answers ([C17](#c17)) | Efron & Morris (1975); Casella (1985) | Proposed | [0011](decisions/0011-uncertainty-tracking.md) |
| <a id="b2"></a>B2 | How strongly the topic layer pulls item abilities together | TBD | Empirical Bayes, as B1 | Efron & Morris (1975); Casella (1985) | TBD | [0010](decisions/0010-student-model-irt.md), [0011](decisions/0011-uncertainty-tracking.md) |
| <a id="b3"></a>B3 | Expected time per question, per format | TBD guess per format | Switch to the student's own timings per format once there are enough | Team judgement | TBD | [0003](decisions/0003-objective-exam-marks-per-minute.md), [0008](decisions/0008-architecture-map-loop-calendar.md), [0014](decisions/0014-confidence-signals.md) |
| <a id="b4"></a>B4 | What counts as "too fast" (rapid guess) | TBD | Judged against the student's own normal pace for that format | Wise & Kong (2005); van der Linden (2007) | TBD | [0014](decisions/0014-confidence-signals.md) |
| <a id="b5"></a>B5 | Fatigue signal and when to end a session | TBD | From how this student's accuracy and speed drift within sessions | Team judgement | TBD | [0005](decisions/0005-engagement-return-not-length.md), [0008](decisions/0008-architecture-map-loop-calendar.md) |
| <a id="b6"></a>B6 | FSRS forgetting weights | `py-fsrs` v6.3.4 `DEFAULT_PARAMETERS`: 21 weights, the last (decay) = 0.1542 | Re-fit with the FSRS optimiser on this student's own review history once there are enough reviews (threshold TBD) | [py-fsrs v6.3.4](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py) | Accepted (defaults) | [0010](decisions/0010-student-model-irt.md), [0011](decisions/0011-uncertainty-tracking.md) |
| <a id="b7"></a>B7 | Target retention for scheduling | 0.9 (FSRS default `desired_retention`) | Should not stay fixed: under the objective, the right retention for each item comes from its mark weight and the exam date | [py-fsrs v6.3.4](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py) | Proposed (placeholder) | [0003](decisions/0003-objective-exam-marks-per-minute.md), [0010](decisions/0010-student-model-irt.md), [0046](decisions/0046-no-exam-date-long-term-retention.md) |
| <a id="b8"></a>B8 | Nudge to "similar to" items after an answer | TBD, weak; their uncertainty stays high | Learned per student from how well one similar item predicts the other for them | Team judgement | Proposed | [0019](decisions/0019-similar-to-edges.md) |
| <a id="b9"></a>B9 | Ability gained from one practice question with feedback, for an item not yet learned (δ) | 0.1 logits | Fitted per student from how their accuracy on an item rises across attempts. Students vary more than the default suggests, so fit early | Koedinger et al. (2023), about 0.1 log odds per opportunity; Lee et al. (2026, **unverified**) on variation between students | Proposed | [0051](decisions/0051-score-by-change-in-exam-day-marks.md) |

## C. Hard-coded guesses

| ID | Parameter | Value | Why it can't be learned yet, and what would help | Source | Status | ADR |
|---|---|---|---|---|---|---|
| <a id="c1"></a>C1 | How strongly a prerequisite passes ability to its neighbours | TBD | One student's data can barely test it, and we don't pool. Per-student edge corrections ([C12](#c12)) help a little | Team judgement | TBD | [0009](decisions/0009-map-prerequisite-web.md), [0010](decisions/0010-student-model-irt.md) |
| <a id="c2"></a>C2 | Weight given to imported chat history | TBD, "weak" | Compare imported priors with placement results in testing | Team judgement | TBD | [0013](decisions/0013-imported-context-weak-prior.md) |
| <a id="c3"></a>C3 | Mark weights when there are no past papers | From practice or supervision questions, the syllabus and lecture emphasis, in that order | Replaced by past-paper weights as soon as the student uploads papers | Team judgement | Accepted (method), TBD (formula) | [0003](decisions/0003-objective-exam-marks-per-minute.md), [0021](decisions/0021-item-weight-sources-year-aware.md) |
| <a id="c4"></a>C4 | Difficulty of a newly generated question | LLM estimate | A model judgement, not a learned value. Each question is seen by one student, so its difficulty can't be calibrated. Log and hand-check | Benedetto et al. (2023) | Accepted (method) | [0010](decisions/0010-student-model-irt.md) |
| <a id="c5"></a>C5 | Partial credit on free-text answers | LLM marking against a fixed rubric, one part per item | A model judgement. A fixed rubric keeps it consistent; hand-check a sample | Deng et al. (2025) | Accepted (method) | [0010](decisions/0010-student-model-irt.md), [0039](decisions/0039-per-item-marking.md) |
| <a id="c6"></a>C6 | Placement test length | 10 to 15 questions | Could become a stopping rule: stop when uncertainty across the map falls below a level | ALEKS caps at about 30; our number is team judgement | Accepted | [0012](decisions/0012-placement-diagnostic.md) |
| <a id="c7"></a>C7 | Items extracted per lecture | About 15 to 40; outliers re-extracted | Check against hand-built maps for a few courses | Map-extraction research note; team judgement | Proposed | [0009](decisions/0009-map-prerequisite-web.md) |
| <a id="c8"></a>C8 | Existing items shortlisted by embeddings when merging a new one | Top 10 by similarity | Measure missed merges on a hand-checked sample | Team judgement | Proposed | [0009](decisions/0009-map-prerequisite-web.md), [0026](decisions/0026-embeddings-shortlist-then-llm-judge.md) |
| <a id="c9"></a>C9 | Items tagged per question part | No cap; the primary items are marked (was 1 to 3) | Check tag precision by hand, and whether the primary flag picks out the main skill | Moore et al. (2024); team judgement | Proposed | [0009](decisions/0009-map-prerequisite-web.md), [0050](decisions/0050-extraction-pipeline.md) |
| <a id="c10"></a>C10 | Floor on the chance that a syllabus item appears in the exam | TBD, "small, not zero" | None per student; a judgement about exam setters. Too high crowds out common items, too low leaves surprises unprepared | Team judgement | TBD | [0009](decisions/0009-map-prerequisite-web.md), [0021](decisions/0021-item-weight-sources-year-aware.md), [0030](decisions/0030-marks-at-stake.md) |
| <a id="c11"></a>C11 | Recency decay: how much less each year-older past paper counts | TBD | None per student; could be checked against which topics actually came up in recent years | Team judgement | TBD | [0021](decisions/0021-item-weight-sources-year-aware.md), [0022](decisions/0022-item-weight-formula.md) |
| <a id="c12"></a>C12 | When a student's answers weaken a prerequisite edge for them | TBD (for example, repeatedly passing B while failing A) | Per student only, so slow and noisy | Team judgement | TBD | [0009](decisions/0009-map-prerequisite-web.md) |
| <a id="c13"></a>C13 | Question discrimination | Fixed default, value TBD | Learning it needs many students answering the same question | Lord (1980) | TBD | [0010](decisions/0010-student-model-irt.md) |
| <a id="c14"></a>C14 | Confidence below which the tutor teaches automatically | TBD | Could be learned per student from whether teaching improves their next answer | Team judgement | TBD | [0008](decisions/0008-architecture-map-loop-calendar.md) |
| <a id="c15"></a>C15 | Default "short" session length | TBD | Replaced by the fatigue signal ([B5](#b5)) once learned | Team judgement | TBD | [0005](decisions/0005-engagement-return-not-length.md) |
| <a id="c16"></a>C16 | Probability cutoffs for "known" and "not known" in placement | TBD (ALEKS uses 80% and 20%) | Could follow from the objective instead of fixed cutoffs | ALEKS overview | TBD | [0012](decisions/0012-placement-diagnostic.md) |
| <a id="c17"></a>C17 | Answers needed before re-tuning defaults (B1, B2) | "A few dozen", TBD | Could be set by simulation | Team judgement | TBD | [0011](decisions/0011-uncertainty-tracking.md) |
| <a id="c18"></a>C18 | Source weights: past papers, practice or supervision questions, syllabus, lecture emphasis | Order accepted (strongest first); numbers TBD | None per student; a judgement about how exams are set | Team judgement | Accepted (order), TBD (values) | [0021](decisions/0021-item-weight-sources-year-aware.md), [0022](decisions/0022-item-weight-formula.md) |
| <a id="c19"></a>C19 | Boost for prerequisite links the lecture states clearly | TBD | Could be checked by whether stated links hold up in the student's answers more often than inferred ones | Team judgement | TBD | [0017](decisions/0017-inferred-links-default-stated-links-boosted.md) |
| <a id="c20"></a>C20 | When two items are merged | Only when the judge says "same" | Measure wrong merges on a hand-checked sample | Team judgement | Accepted | [0018](decisions/0018-merge-cautiously.md) |
| <a id="c21"></a>C21 | Propagation: fade per hop and hop limit | Fade TBD; limit 1 to 2 hops | Per student only, so slow and noisy; could be tuned by simulation | Team judgement | Proposed | [0025](decisions/0025-propagation-decay-by-hops.md) |
| <a id="c23"></a>C23 | Weight given to a topic's trend across past-paper years | TBD | None per student | Team judgement | TBD | [0021](decisions/0021-item-weight-sources-year-aware.md) |
| <a id="c24"></a>C24 | How well a found past paper must fit the student's map to be accepted | TBD (share of its questions that match map items) | Could be checked against papers the student uploads themselves | Team judgement | Proposed | [0028](decisions/0028-search-for-missing-past-papers.md) |
| <a id="c25"></a>C25 | When an expensive format (such as video) is worth using | TBD (high-mark items the student is struggling with) | Could be learned per student from whether rich formats improve their next answers more than plain ones | Team judgement | Proposed | [0035](decisions/0035-expensive-formats-where-worth-it.md) |
| <a id="c26"></a>C26 | How far ahead heavy content is scheduled | TBD | Could be set from measured render times | Team judgement | TBD | [0032](decisions/0032-heavy-formats-prepared-ahead.md) |
| <a id="c27"></a>C27 | Questions left in the batch when the app wakes the AI | About 3 | Could be set from the student's answer speed and measured batch-writing time (10 to 30 seconds, untested) | Team judgement | Proposed | [0037](decisions/0037-runtime-model-bursts.md) |
| <a id="c28"></a>C28 | Questions per batch | TBD | Trade-off between AI turns used and how stale the plan gets | Team judgement | TBD | [0037](decisions/0037-runtime-model-bursts.md) |
| <a id="c29"></a>C29 | How much a free-text mark's confidence scales its update | TBD (multiple choice = full update) | Could be checked by hand-marking a sample and comparing with the LLM's stated confidence | Deng et al. (2025) | Proposed | [0043](decisions/0043-scale-updates-by-marking-confidence.md) |
| <a id="c30"></a>C30 | Past papers with "save for timed conditions" switched on by default at upload | TBD, "the most recent few" | The student sets the toggle per paper; the default could follow from how many weeks are left and how many papers exist | Team judgement | Proposed | [0044](decisions/0044-reserve-past-papers-use-isomorphs.md) |
| <a id="c31"></a>C31 | Isomorph check: maximum wording overlap with the original | TBD | Could be checked by asking students whether an isomorph gave away the original | Team judgement | Proposed | [0044](decisions/0044-reserve-past-papers-use-isomorphs.md) |
| <a id="c32"></a>C32 | Isomorph check: how close in difficulty to the original | TBD | Per student, compare performance on isomorphs with performance on the original when it is sat | Simon & Hayes (1976) | Proposed | [0044](decisions/0044-reserve-past-papers-use-isomorphs.md) |
| <a id="c33"></a>C33 | Weight of evidence from a timed past paper | TBD, "strong" | Could be checked against how well timed-paper results predict the real exam | Team judgement | Proposed | [0044](decisions/0044-reserve-past-papers-use-isomorphs.md) |
| <a id="c34"></a>C34 | Classification confidence below which an uploaded file is flagged for the student | TBD | Could be learned per student from how often they correct each kind of file | Team judgement | Proposed | [0050](decisions/0050-extraction-pipeline.md) |
| <a id="c35"></a>C35 | Lecture chunk size for extraction | TBD | Compare coverage at different sizes on the test course | Team judgement | Proposed | [0050](decisions/0050-extraction-pipeline.md) |
| <a id="c36"></a>C36 | How a part's marks are split across its items when there is no mark scheme | Equal shares | None per student; could weight primary items more | Team judgement | Proposed | [0050](decisions/0050-extraction-pipeline.md) |
| <a id="c37"></a>C37 | Future reviews assumed when projecting an item to exam day | TBD: none (version 0) or as the calendar plans (version 1) | Pick by simulation ([ADR-0055](decisions/0055-simulate-before-shipping-selection-rules.md)); version 1 is expected to space better | Bertsekas et al. (1997) for rollout; choice is team judgement | TBD | [0051](decisions/0051-score-by-change-in-exam-day-marks.md), [0055](decisions/0055-simulate-before-shipping-selection-rules.md) |
| <a id="c38"></a>C38 | How far a prerequisite is credited for marks it unlocks | Direct dependents only (1 hop) | Could be tuned by simulation, like [C21](#c21) | Team judgement | Proposed | [0052](decisions/0052-prerequisites-carry-value.md) |
| <a id="c39"></a>C39 | Guardrail: prerequisite chance below which a dependent item is skipped | TBD, "very unlikely" | Could be learned per student from how often they fail items asked with weak prerequisites | Team judgement | TBD | [0052](decisions/0052-prerequisites-carry-value.md) |
| <a id="c40"></a>C40 | Ability draws per pick when sampling from uncertainty | 1 | Standard Thompson sampling; more draws make picks less exploratory | Russo et al. (2018) | Proposed | [0053](decisions/0053-pick-by-sampling-uncertainty.md) |
| <a id="c41"></a>C41 | Simulated student models used to compare selection rules | At least 3 (fast forgetter, slow forgetter, weak prerequisites) plus 1 deliberately mismatched | No data can set this; it is a test design choice | Doroudi et al. (2019) for evaluating across models; the set is team judgement | Proposed | [0055](decisions/0055-simulate-before-shipping-selection-rules.md) |
| <a id="c42"></a>C42 | Weight on recall after the exam date | 0 | **A value choice, not evidence.** No study shows a post-exam bonus raises exam marks. Later needs are handled by adding the later exam or goal date. Changing it needs a new ADR | Team judgement, no source | Proposed | [0051](decisions/0051-score-by-change-in-exam-day-marks.md) |
| <a id="c43"></a>C43 | When an item counts as learned and starts its FSRS memory | TBD, for example its first correct answer | Could be checked by whether FSRS recall predictions hold for items that just crossed the line | Team judgement | TBD | [0051](decisions/0051-score-by-change-in-exam-day-marks.md) |

## Values to log and hand-check during testing

The group C values most likely to be confidently wrong: **C1** (prerequisite strength), **C2** (imported history weight), **C3** (mark weights without past papers), **C4** (LLM difficulty), **C5** (LLM partial credit), **C10** (syllabus floor), **C18** (source weights) and **C21** (propagation fade). Log them on every use, and check a sample by hand.

## Changing this register

These values are meant to live in one tunables file that code reads from and an MCP tool can adjust ([ADR-0047](decisions/0047-tunables-file-and-mcp-tool.md)), with the guardrails proposed in [ADR-0048](decisions/0048-tunables-guardrails.md). Until that file exists, this page is the reference.


Add or change a row in the **same PR** as the code or decision that uses the value. Link the ADR. If you move a value from C to B or A, say in the PR what data now drives it. Full citations for the sources above are in the linked ADRs.
