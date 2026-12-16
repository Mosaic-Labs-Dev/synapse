# Misconception-tagged distractors from one student's answers

[#386](https://github.com/Mosaic-Labs-Dev/vanilla/issues/386) asks whether misconceptions that the student's own model proposes can serve as diagnostic distractors when the only data is one student's answers, and where each item's candidate misconceptions should live. [ADR-0042](../decisions/0042-misconception-distractors.md) (Proposed) says picking a distractor records its misconception and that the student's answers refine the list.

**Recommendation, proposed pending human review.**

1. **Use model-proposed misconceptions to write distractors, not to diagnose from one pick.** The best published measurement of model labelling (source 2) gets 92% when choosing among four candidate labels but 40% among a hundred. Distractor writing is weaker still at anticipating what real students choose (source 1). One pick of a tagged distractor is a single sample from a state that can be mixed (source 4).
2. **Record each tagged pick as an observation, never as a diagnosis.** Keep the existing per-part `answer_part_marks.misconception` column as the observation. Treat a misconception inferred from picks as *recorded for the learner* only under an evidence rule that combines picks across **distinct questions** and allows for guessing and slips. The rule's numbers have no source, so they get a new `TBD` row, [C82](../parameters.md#c82), researched in [#618](https://github.com/Mosaic-Labs-Dev/vanilla/issues/618). This applies to choice picks only. As [ADR-0039](../decisions/0039-per-item-marking.md) requires, a pick is still recorded per item and may shape the next question or explanation for that item (a follow-up question with a distractor tagged with the same candidate is also how C82's evidence is gathered). What waits for C82 is treating picks alone as a learner-level misconception that drives targeting across items (#162) or teaching. A marker's finding from an explanation follows ADR-0039 unchanged. Whether this scoping reads ADR-0039 correctly is open for a person to decide in [#619](https://github.com/Mosaic-Labs-Dev/vanilla/issues/619).
3. **Give candidates a stable identity per item, shared across that item's questions.** Without a shared identity, picks on different questions cannot be combined. Store candidates per learner and item (ADR-0006), created the first time a multiple-choice question is written for the item, and reference them by ID from each distractor and observation.

Distractor writing itself (ADR-0042's main decision) is unaffected: aligning distractors with likely errors is still the right way to make a wrong pick informative, and ranking candidates against student choices helps (source 1b). What changes is the consequence "picking it records that misconception".

## Sources

Read 2026-12-16 unless stated.

### 1. Feng et al. (2024), distractor generation for maths

Feng, W., Lee, J., McNichols, H., Scarlatos, A., Smith, D., Woodhead, S., Ornelas, N. O., & Lan, A. (2024). Exploring automated distractor generation for math multiple-choice questions via large language models. [arXiv:2404.02124](https://arxiv.org/abs/2404.02124). *Findings of NAACL 2024*, [2024.findings-naacl.193](https://aclanthology.org/2024.findings-naacl.193/).

- **Type and quality:** empirical study, in-context learning to fine-tuning, on a real maths multiple-choice dataset (Eedi, per the earlier review of the issue).
- **Found (abstract):** models produce mathematically valid distractors but are "less adept at anticipating common errors or misconceptions among real students".
- **Limitations:** measures alignment of generated distractors with human-written and student-chosen ones. It does not measure whether a label explains why an individual chose an option.
- **Fit and rating:** **moderate** that unaided model distractors miss real errors; **none** for individual diagnosis.

### 1b. Scarlatos et al. (2024), overgenerate and rank

Scarlatos, A., Feng, W., Smith, D., Woodhead, S., & Lan, A. (2024). Improving automated distractor generation for math multiple-choice questions with overgenerate-and-rank. [arXiv:2405.05144](https://arxiv.org/abs/2405.05144).

- **Type and quality:** preprint; a ranking model trained on pooled student selections, plus a teacher evaluation.
- **Found (abstract):** ranking increases alignment with human-written distractors; human-written ones are still preferred.
- **Fit and rating:** **weak** for us: the ranker is trained on many students' choices, which ADR-0006 rules out for our own learners. It supports writing several candidates and choosing among them, not diagnosing.

### 2. Liu et al. (2023), models as novice and expert tutor

Liu, N., Sonkar, S., Wang, Z., Woodhead, S., & Baraniuk, R. G. (2023). Novice learner and expert tutor: evaluating math reasoning abilities of large language models with misconceptions. [arXiv:2310.02439](https://arxiv.org/abs/2310.02439) (preprint, under review at the time).

- **Data:** 213 grade-school maths multiple-choice questions from Eedi, 482 choices and 319 expert-curated misconceptions; questions with images, or whose options share a misconception, were removed.
- **Found:** as "expert tutor", GPT-4 picked the right misconception for a given wrong answer 91.9% of the time among four candidates (one real, three random), falling to an average of 39.8% among 100. As "novice learner", producing the wrong answer for a given misconception, GPT-4 reached 0.53 to 0.68 depending on prompting.
- **Limitations:** labels are matched to an *option*, not to a student's reason; random decoys are easier than plausible ones; one domain and age range; older models.
- **Fit and rating:** **moderate** that labels proposed by a model are often wrong once the candidate set is realistic in size. Current models may do better; this is **unverified** for the student's own model.

### 3. Sadler (1998), distractor-driven assessment

Sadler, P. M. (1998). Psychometric models of student conceptions in science. *Journal of Research in Science Teaching*, 35(3), 265–296. [doi:10.1002/(SICI)1098-2736(199803)35:3<265::AID-TEA3>3.0.CO;2-P](https://doi.org/10.1002/(SICI)1098-2736(199803)35:3%3C265::AID-TEA3%3E3.0.CO;2-P), [full text](https://users.nber.org/~sewp/events/2004.05.28/Sadler_PsychometricModels.pdf).

- **Type and quality:** peer-reviewed; 1,250 astronomy students in grades 8–12, distractors written from qualitative research on misconceptions.
- **Found:** some distractors are most popular at intermediate ability, so how attractive an option is depends on ability.
- **Fit and rating:** **moderate** that research-based distractors carry information at group level; **none** for a per-student threshold. It also means the chance of picking a tagged option without the misconception varies with ability, so no fixed guessing rate applies.

### 4. Bao & Redish (2006), model analysis

Bao, L., & Redish, E. F. (2006). Model analysis: representing and assessing the dynamics of student learning. *Physical Review Special Topics – Physics Education Research*, 2, 010103. [doi:10.1103/PhysRevSTPER.2.010103](https://doi.org/10.1103/PhysRevSTPER.2.010103), [author copy](https://www.asc.ohio-state.edu/bao.15/Papers/PRST-PER_2006-2-e010103-ModelAnalysis.pdf).

- **Type and quality:** peer-reviewed method paper with data from 778 students in 14 introductory physics classes on five Force Concept Inventory questions.
- **Found:** students can hold several models at once and apply them inconsistently across equivalent questions. A student's state is estimated as the share of questions on which each model was used, which needs several questions on the same concept. After traditional instruction, class-level entries were 0.46 for the correct model and 0.50 for the "force in the direction of motion" model: a typical student used each on about half the questions. The authors note that the chance of a student applying a model inappropriately is small ("<10% empirically").
- **Fit and rating:** **moderate** for the structure of the rule (combine picks across distinct questions on the same concept; treat the result as a mix, not a yes/no); **none** for its numbers, which are class-level and from one domain.

### 5. Mitton et al. (2026), misconceptions from tutoring dialogue

Mitton, J., Bhattacharyya, P., Smith, D., Christie, T., Abboud, R., & Woodhead, S. (2026). Misconception diagnosis from student–tutor dialogue: generate, retrieve, rerank. [arXiv:2602.02414](https://arxiv.org/abs/2602.02414) (preprint).

- **Found:** zero-shot model classification over 546 labels "scores poorly"; the authors describe the multiple-choice setting as a "limited training signal", note as a general point that misconceptions "often overlap", and call the Eedi competition labels very general. Their own labels keep only tutor ratings of 75 or 100 on a 0–100 likelihood scale.
- **Fit and rating:** **weak** (preprint) but consistent: explanations (dialogue) carry more diagnostic signal than a pick, and overlapping labels make a single pick ambiguous.

### Not used

- The Eedi "Mining misconceptions in mathematics" competition (2024) is the largest public labelled set of distractor–misconception pairs. The pages read did not report its size, labelling method or winning scores, so no number is taken from it. Eedi's own write-up says manual tagging was slow and inconsistent ([Eedi](https://www.eedi.com/news/from-wrong-answers-to-real-insights-how-we-used-a-kaggle-challenge-to-map-student-misconceptions)).
- Shin, Guo & Gierl (2019, [doi:10.3389/fpsyg.2019.00825](https://doi.org/10.3389/fpsyg.2019.00825)) derive candidate distractors from many students' written responses. That is pooled data (ADR-0006) and says nothing about diagnosing one student.

## Answers to the issue's questions

### 1. How accurate are model-proposed labels?

Not accurate enough to act on from a single pick. With a realistic number of candidates, GPT-4 chose the right label for a wrong option about 40% of the time (source 2), and unaided distractors miss common real errors (source 1). Ranking helps but is trained on pooled choices (source 1b). No source measures the student's own model in our setting, so its accuracy is **unverified**.

### 2. What evidence warrants recording a misconception?

A pick is evidence about a learner only relative to how often the same pick happens without the misconception. Two quantities matter for each question q with an option tagged M:

- h: the chance a learner who holds M picks that option. Source 4 shows h is below 1 for students in mixed states.
- g_q: the chance a learner who does not hold M picks it anyway, through guessing, a slip or elimination. A1's 1/k is the blind-guess chance for the key. Once the key is ruled out, the remaining options average 1/(k − 1), but any single option can be far more or less attractive (source 3), so g_q varies by question and ability.

The evidence from one pick is the ratio h / g_q, and from a question where the tagged option was available but not picked, (1 − h) / (1 − g_q). These multiply only if the questions are distinct, so repeated presentations of the same question, or isomorphs sharing wording, must not be counted as independent. Neither h, g_q nor a prior chance of holding M has a source, and A1 does not supply g_q. So the rule's form is proposed here and its values are `TBD` in [C82](../parameters.md#c82). Fitting h and g_q per learner would need many tagged opportunities per misconception; how many is open in [#618](https://github.com/Mosaic-Labs-Dev/vanilla/issues/618), and until then the system abstains from treating picks alone as a learner-level misconception.

### 3. Can one student's answers confirm or refute a misconception?

Only weakly, and only across several distinct questions. A pick cannot separate competing reasons for the same option; an explanation can (source 5). Where the format collects an explanation (free text, or the chat), the marker's misconception from that answer is stronger evidence than a pick, and should be stored with its source so the two are not mixed. The system should abstain from a learner-level misconception (beyond shaping the next question or explanation for the item, as ADR-0039 says) whenever the tagged option was the only evidence, when the same question was repeated, and when the misconception's identity is not shared across the questions (see question 4).

### 4. Where do candidates live and how are they refined?

- **Identity must be shared across an item's questions,** or picks cannot be combined (question 2). Generating labels fresh with each question gives each its own wording and breaks that.
- **Per learner and item** (ADR-0006): each learner's course map is their own, so candidates sit beside the item with `learner_id`, like every other row. They would be rows of the `misconceptions` table that ADR-0069 already plans ("per item, with first and last seen"), with the row's UUIDv7 as the stable candidate ID, rather than a new table. That table is not in a migration yet.
- **When:** the first time a multiple-choice question is written for the item, not during extraction. Extraction is expected to cost the most model calls, and many items may never get a multiple-choice question; neither has been measured (**unverified**).
- **Each distractor references a candidate ID,** and `answer_part_marks.misconception` stores that ID (or the marker's free-text finding, with its source) as the observation.
- **Refinement** adds candidates when a new question needs one, and merges or retires a candidate only by a recorded change, never by silently rewording it, so earlier observations still point at the same thing. Published inventories can seed candidates where they exist for the subject; ADR-0006 forbids pooling our own learners' answers, not using published material.

This storage needs a schema change and is a design choice. It is recorded as proposed consequences in ADR-0042, not built here.

## Unverified

- Accuracy of current models, and of the student's own model, at labelling; source 2 used GPT-4 in 2023.
- Every value in the evidence rule (h, g_q, the prior and any recording threshold), which is why C82 is `TBD` ([#618](https://github.com/Mosaic-Labs-Dev/vanilla/issues/618)).
- The relative model-call cost of extraction, and how many items get a multiple-choice question.
- Whether published misconception inventories exist for the subjects students upload.
