# How much does one practice question teach?

[#69](https://github.com/Mosaic-Labs-Dev/vanilla/issues/69) asks where [B9](../parameters.md#b9), the ability gained from one practice question with feedback on an item not yet learned (δ), should come from, how much it varies between students, and whether it differs by question format ([B22](../parameters.md#b22)). B9 is 0.1 logits. In [simulator run 001](../evidence/simulator-run-001.md), moving the simulated learner's true δ from 0.03 to 0.3 moved marks from 4.01 to 5.65, so the value matters.

**Recommendation, proposed pending human review.** Keep 0.1 as a **per-question scenario value, unverified**. It is the rounded cross-dataset median for one *opportunity* (one step on one knowledge component) in tutor logs, and no source here maps an opportunity to one of our questions. Keep fitting δ per student ([ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)), because the between-student spread is not settled. Do not set a format multiplier from these sources: none of them compares formats.

Two separate checks follow from this, and they answer different questions:

- **Per-question sweep (what if the default is wrong for everyone).** Rerun the selection-rule comparisons with every simulated student's true δ fixed at 0.03, 0.1 and 0.3, the endpoints already used in [simulator run 001](../evidence/simulator-run-001.md) as stress tests, and report whether the ranking of rules changes. This tests the per-question value, not the spread.
- **Between-student spread (what if students differ).** The simulator's current log-uniform draw of true δ over 0.09 to 0.48 stays a **scenario assumption, unverified**. It mixes content differences with student differences (see below), so it should be reported as one scenario next to the fixed-δ sweep, not read as a population range.

## What the sources measure

| Source | Type and quality | What it reports | How far it supports B9 |
|---|---|---|---|
| Koedinger et al. (2023), *An astonishing regularity in student learning rate*, PNAS, [doi:10.1073/pnas.2221311120](https://doi.org/10.1073/pnas.2221311120) ([open copy](https://pmc.ncbi.nlm.nih.gov/articles/PMC10068755/)) | Peer-reviewed; 27 tutor and course datasets; individual Additive Factors Model (iAFM) | Learning rate per opportunity: **median 0.09**, mean 0.15 (95% CI 0.08 to 0.22) log odds. Student learning-rate SD: median 0.015 across datasets (IQR median 0.018). Median IQR by subject: language 0.045, maths 0.017, science 0.008. Per-dataset rates are only in SI Table S1, which I could not read (**unverified**) | Supports a default near 0.1 for one opportunity. Says nothing about formats |
| Simpson, Norberg & Fancsali (2024), EDM short paper, [ERIC ED675636](https://files.eric.ed.gov/fulltext/ED675636.pdf) | Peer-reviewed conference short paper; one product (MATHia), six workspaces | Fixed learning-rate slopes 0.16, 0.30, 0.39, 0.45, 0.45 and 0.48 by workspace (Table 4). Largest shrunken student slope variance 0.0087, an SD of about 0.09 | Shows rates several times the cross-dataset median in some maths workspaces. 0.48 is the highest of six, not a typical value |
| Lee et al. (2026), *Revisiting the regularity of student learning rate: sensitivity to which observations are included*, Proceedings of L@S '26 (ACM), [doi:10.1145/3774398.3811619](https://doi.org/10.1145/3774398.3811619). Copy consulted: [arXiv 2605.01690v2](https://arxiv.org/abs/2605.01690) | Peer-reviewed conference paper; refits iAFM on the same datasets | Learning-rate variation between students rises by a median 118% when less of each student's practice is included, and is "several times larger" under a second specification. Variation in initial knowledge stays stable. The **mean slope also moves**: truncating each student to their first ten attempts raises the median population-average slope from 0.088 to 0.126 across the 20 comparable fits (Section 5.3, Fig. 4), steeper in 18 of 20. The authors caution that this does not establish large true differences | Both the spread and the per-opportunity mean depend on which attempts enter the fit. These are still per-opportunity slopes, not per-question values. Treat any fixed spread, and the 0.1 default itself, as unverified |

## Converting to B9

- **Units match only at C13 = 1.** iAFM adds a learning term to the log odds of a correct first attempt. In core, `p = g + (1 − g) logistic(a (θ − b))` with a = [C13](../parameters.md#c13) = 1, so a change of δ in θ is a change of δ in log odds before the guessing floor. If C13 changes, B9 must be divided by it.
- **An opportunity is not a question.** In these datasets an opportunity is usually one step on one knowledge component, with immediate feedback, counted on the first attempt. One of our questions can involve several steps on one item. Whether that makes δ per question larger, the same or smaller than δ per opportunity is **unknown**: none of the sources measures it, and steps on one item need not add up. The sources give no per-question value for multi-step exam questions.
- **Wrong answers.** iAFM counts every opportunity, right or wrong, the same. B9 treats a question with feedback the same way; [ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md) already does.

## Formats (B22)

None of the three sources compares question formats: each pools all steps of a tutor. A pooled slope cannot identify a format effect. B22 keeps its current derivation from effect sizes through [C61](../parameters.md#c61) (team judgement) and its `TBD` status, and per-student fitting stays the route to a real value.

## Spread between students

Koedinger et al. report small within-dataset spreads (SD around 0.015), MATHia shows up to about 0.09, and Lee et al. show that such estimates can more than double with a different choice of attempts, and that the mean slope moves too (0.088 to 0.126). Dividing a cross-dataset median into a workspace maximum (0.09 to 0.48) mixes content differences with student differences, so it cannot be used as a population range. Fitting δ per student from that student's own attempts, as B9 already says, avoids choosing one.

## What would settle it

- Read Koedinger et al.'s SI Table S1 for per-dataset rates and their spread (not readable here).
- Fit AFM and iAFM ourselves on an open dataset with multi-step questions, report the slope per question and per step, and repeat the attempt-selection checks from Lee et al.
- Run the per-question sweep above (true δ fixed at 0.03, 0.1 and 0.3) and the spread scenario, and record both in the simulator evidence.
- Once the tutor stores attempts, fit δ per learner from their own first-attempt accuracy across repeated questions on an item, and compare forecasts with δ fixed at 0.1.
