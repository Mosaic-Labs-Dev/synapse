# ADR-0010: Student model: item response theory per item, with FSRS for forgetting

- **Status:** Accepted (the uncertainty-tracking part is split out into [ADR-0011](0011-uncertainty-tracking.md), which is Proposed)
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A1](../parameters.md#a1), [B2](../parameters.md#b2), [B6](../parameters.md#b6), [B7](../parameters.md#b7), [C1](../parameters.md#c1), [C4](../parameters.md#c4), [C5](../parameters.md#c5), [C13](../parameters.md#c13)

## Context

The objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) needs, for each item, the probability that this student answers it correctly on the exam date. Synapse generates its questions, so they vary a lot in difficulty, and no question has been answered by other students ([ADR-0006](0006-per-student-data-only.md)).

## Decision

We use **item response theory (IRT)**:

- Each student has an **ability per item**, a continuous number. Each question has a **difficulty**. The chance of a correct answer depends on the gap between them.
- A **topic layer** shares information between items in the same topic, and the map shares information along prerequisite edges ([C1](../parameters.md#c1)).
- **Starting ability** for an item = the topic level, adjusted by how strong its prerequisites are.
- Updating is Bayesian. How we track uncertainty is [ADR-0011](0011-uncertainty-tracking.md) (Proposed).
- A **guessing floor per question format** ([A1](../parameters.md#a1)): 1 in 4 for four-option multiple choice.
- **Discrimination** (how sharply a question separates students who know it from those who don't) is a **fixed default** for now ([C13](../parameters.md#c13)).
- **Question difficulty** for a new question is first estimated by the LLM ([C4](../parameters.md#c4)). Free-text answers get **partial credit** from the LLM against a fixed marking rubric ([C5](../parameters.md#c5)).
- **FSRS** models forgetting between now and the exam date ([B6](../parameters.md#b6)).
- **No fixed target success rate.** The right difficulty emerges from the objective.

### Why IRT over BKT

Bayesian knowledge tracing treats each item as a switch: learned or not. It treats every question on an item the same. IRT treats knowledge as a level and each question as having its own difficulty, so a correct answer on a hard question counts for more than one on an easy question. With generated questions that vary widely in difficulty, that matters. IRT also says "they'll get questions up to about this difficulty right", which is what the selector needs to pitch the next question.

## Alternatives considered

- **Bayesian knowledge tracing (BKT):** easy to explain, has learning built in, but can't tell easy and hard questions on the same item apart.
- **Elo rating:** simple and robust in education, but tracks only a best guess with no uncertainty. We keep its spirit in [ADR-0011](0011-uncertainty-tracking.md).
- **Performance factors analysis (PFA):** a regression on counts of past successes and failures; needs parameters fitted across many students.
- **Deep knowledge tracing (DKT):** a neural network; needs large pooled datasets, and gives no readable estimate of knowledge.
- **Full knowledge space theory:** see [ADR-0009](0009-map-prerequisite-web.md).
- **LLM as judge of mastery:** no calibrated probability, and not consistent run to run.
- **Fixed success band (for example 85%):** the "85% rule" was derived for binary classification tasks and tested on neural networks and models of perceptual learning, not classroom study. We let the objective set difficulty instead.

## Consequences

- Discrimination and prerequisite strength can't be learned without pooling, so they stay hard-coded.
- LLM difficulty estimates and partial credit are model judgements, not learned values, and are where the system is most likely to be confidently wrong. Log them and check by hand in testing.

## Sources

- Lord (1980). *Applications of Item Response Theory to Practical Testing Problems*. Erlbaum. https://doi.org/10.4324/9780203056615 (IRT, including the guessing parameter)
- Corbett & Anderson (1994). Knowledge tracing: modeling the acquisition of procedural knowledge. *User Modeling and User-Adapted Interaction*, 4, 253–278. https://doi.org/10.1007/BF01099821
- Pelánek (2016). Applications of the Elo rating system in adaptive educational systems. *Computers & Education*, 98, 169–179. https://doi.org/10.1016/j.compedu.2016.03.017
- Pavlik, Cen & Koedinger (2009). Performance factors analysis: a new alternative to knowledge tracing. *AIED 2009*. https://doi.org/10.3233/978-1-60750-028-5-531
- Piech et al. (2015). Deep knowledge tracing. *Advances in Neural Information Processing Systems 28* (NeurIPS 2015). https://proceedings.neurips.cc/paper/2015/hash/bac9162b47c56fc8a4d2a519803d51b3-Abstract.html
- Wilson, Shenhav, Straccia & Cohen (2019). The eighty five percent rule for optimal learning. *Nature Communications*, 10, 4646. https://doi.org/10.1038/s41467-019-12552-4
- Benedetto et al. (2023). A survey on recent approaches to question difficulty estimation from text. *ACM Computing Surveys*, 55(9). https://doi.org/10.1145/3556538 (estimating difficulty from question text is possible but imprecise; predates most LLM work)
- Rubric-conditioned LLM grading can be inconsistent and sensitive to rewording: Deng, H., Farber, C., Lee, J. & Tang, D. (2025). *Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness.* arXiv:2601.08843v1, submitted 21 December 2025 and announced January 2026. https://arxiv.org/abs/2601.08843v1
- FSRS: see [ADR-0011](0011-uncertainty-tracking.md) and register [B6](../parameters.md#b6).
