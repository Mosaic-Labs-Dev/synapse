# How detailed should per-part feedback be, and how do we check it is right?

[#309](https://github.com/Mosaic-Labs-Dev/vanilla/issues/309) asks two things about the feedback each part of a [marking result](../decisions/0074-marking-result.md) carries ([A10](../parameters.md#a10)): how detailed it should be, and whether that should depend on how well the student is doing; and how to check that a generated explanation is correct when the mark is.

**Recommendation, proposed pending human review.**

- **Explain, don't just verify, on parts that lost marks.** For a part scored below full marks, feedback says what the answer missed against that part's rubric criterion and what a full-mark answer contains. This is elaborated feedback in the sense of the meta-analysis below, which is the type with the largest average effect.
- **No length cap and no reading level.** The evidence on length is inconsistent (see below), so no value is set. Feedback follows Shute's guideline to stay as simple as the content allows, one part at a time.
- **Don't vary detail by prior success yet.** Some evidence says students with more prior knowledge need less feedback, but none of it measures our setting, and a rule would need a threshold with no source. Detail stays the same for everyone until the attempt log can show, per student, time spent on feedback ([B18](../parameters.md#b18)) and the next attempt on the same item.
- **Measure explanation accuracy separately from mark accuracy**, with the hand-checked sample described below, before feedback is relied on for [C62](../parameters.md#c62).

## What the sources say

| Source | Type and quality | What it reports | How far it supports us |
|---|---|---|---|
| Van der Kleij, Feskens & Eggen (2015), *Effects of feedback in a computer-based learning environment on students' learning outcomes: a meta-analysis*, Review of Educational Research 85(4), [doi:10.3102/0034654314564881](https://doi.org/10.3102/0034654314564881). Read: the [abstract](https://people.acer.org/en/publications/effects-of-feedback-in-a-computer-based-learning-environment-on-s/) only | Peer-reviewed meta-analysis; 40 studies, 70 effect sizes | Elaborated feedback (an explanation) 0.49; the correct answer alone 0.32; right or wrong alone 0.05. Elaborated feedback was especially better for higher-order outcomes. Timing showed no significant interaction | Supports explaining over verifying. Says nothing about length. Moderator details beyond the abstract are **unverified** |
| Shute (2008), *Focus on formative feedback*, Review of Educational Research 78(1), 153–189, [doi:10.3102/0034654307313795](https://doi.org/10.3102/0034654307313795) ([author copy](https://myweb.fsu.edu/vshute/pdf/shute%202008_b.pdf)) | Peer-reviewed narrative review | Pp. 159–160: feedback that is too long or complex may not be attended to, but the evidence on complexity is inconsistent (no effect in Schimmel 1983; negative in Kulhavy et al. 1985; mixed in Sleeman et al. 1989). P. 177: keep it "as simple as possible but no simpler" and give elaboration in manageable pieces. Pp. 180–181: for high achievers verification may be enough; for low achievers, corrective feedback with some elaboration | No length can be derived. The achievement guidance is a review's synthesis, not a tested rule for our students |
| Fyfe (2012), *The effects of feedback during exploratory mathematics problem solving: prior knowledge matters*, doctoral dissertation, Vanderbilt University, [record](https://ir.vanderbilt.edu/items/133cb4e3-42ab-4296-a618-23c30ed5040e). Read: the abstract | Two experiments with 7–9 year olds on equivalence problems | Feedback during exploration helped children with lower prior knowledge; for higher prior knowledge, no feedback gave better procedural knowledge | An example of the expertise-reversal pattern ([#71](https://github.com/Mosaic-Labs-Dev/vanilla/issues/71); Kalyuga 2007, [doi:10.1007/s10648-007-9054-3](https://doi.org/10.1007/s10648-007-9054-3), not read here). Young children and exploratory tasks transfer poorly to exam revision |
| Herklotz, Ippisch & Haensch (2025), *Can we trust LLMs as a tutor for our students?*, [arXiv 2511.04213](https://arxiv.org/abs/2511.04213v1). Read: the abstract | Preprint; 2,389 GPT-4 feedback messages on a statistics mock exam, generated from the lecturers' model answers | About 7% contained errors, from minor inaccuracies to conceptually misleading explanations. Most feedback explained why an answer was right or wrong; little went deeper | Shows explanation errors happen at a measurable rate even with a reference answer. Who judged them, and how, is not in the abstract (**unverified**) |
| Scarlatos, Smith, Woodhead & Lan (2024), *Improving the validity of automatically generated feedback via reinforcement learning*, AIED 2024, [arXiv 2403.01304](https://arxiv.org/abs/2403.01304) | Peer-reviewed conference paper; maths multiple-choice feedback | A five-label rubric: correct, doesn't reveal the answer, suggests a next step, diagnostic, positive. Two people labelled 80 messages: Cohen's kappa 0.53 for "correct" and 0.29 to 0.53 for the others. GPT-4 judged GPT-4's own feedback 95% correct, which the authors say may be inflated | Gives labels we can reuse, and shows that people agree only moderately on them. A model grading its own feedback is not a check |

## Checking explanation accuracy

Use the same sample design as the mark-repeatability check ([243-mark-repeatability.md](243-mark-repeatability.md)), with explanations labelled instead of marks:

1. **Sample.** Draw marked parts from real or test answers, stratified by part score (full, partial, zero) and by format, since an explanation is most needed and most likely wrong where marks were lost. Record the model, prompt version and question for each.
2. **Labels.** Two people, working independently and without seeing each other's labels, mark each feedback text against the question, the rubric criterion and the answer:
   - *Correct*: no false statement, and consistent with the awarded score (feedback that praises a part scored zero, or faults a full-mark part, fails).
   - *Diagnostic*: names what the answer missed against the criterion (only for parts below full marks).
   - *Actionable*: says what a full-mark answer contains.
3. **Report** the share of feedback labelled incorrect, with a 95% interval (Wilson), per score band and format, and Cohen's kappa between the two people for each label. Disagreements are resolved by discussion and kept in the record.
4. **Size.** The number of parts follows from how wide an interval is useful, which is a decision with no source yet (**TBD**). Herklotz et al.'s roughly 7% and Scarlatos et al.'s kappa near 0.5 suggest that a small sample will give a wide interval and that the second labeller is necessary.
5. **Don't** use the marking model, or another model, as the only judge: Scarlatos et al. found self-grading likely inflated.

The student's answers in the sample are student data: the check runs on the student's own machine or on test answers written for it, and nothing is pooled ([ADR-0006](../decisions/0006-per-student-data-only.md)).

## Changes this suggests

- **A10:** no value change. The note is linked from it as the source for what feedback should contain.
- **B18:** no value change. Its per-student fit from time on feedback is also the route to learning how much detail a student uses.
- **C62:** no value change. It assumes feedback is useful; until the accuracy check above has run, that assumption is **unverified** for generated feedback, and the row now says so.
- **Marker prompt (follow-up, #163):** ask for per-part feedback that states what was missed and what a full-mark answer contains. This is a prompt change for the feedback generator, not a new value.
- **No new parameter rows.** A length cap, reading level, prior-success threshold or acceptable error rate would each need evidence first.

## What would settle it

- Read the full text of Van der Kleij et al. (2015) for moderators by task type and learner level.
- Run the accuracy check above on the marker's feedback.
- Once attempts are stored, compare, per student, time spent on feedback and the next attempt on the same item after short and longer feedback.
