# ADR-0009: The Map is a prerequisite web of testable items

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None. Typing items at extraction and breaking cycles by dropping the weakest edge would be replaced by [ADR-0050](0050-extraction-pipeline.md) if it is accepted (Proposed).
- **Refined by:** [ADR-0016](0016-extraction-on-students-own-model.md) to [ADR-0028](0028-search-for-missing-past-papers.md) (how the map is built, merged and weighted)
- **Parameters:** [A2](../parameters.md#a2), [A3](../parameters.md#a3), [C1](../parameters.md#c1), [C3](../parameters.md#c3), [C7](../parameters.md#c7), [C8](../parameters.md#c8), [C9](../parameters.md#c9), [C10](../parameters.md#c10), [C11](../parameters.md#c11), [C12](../parameters.md#c12)

## Context

The architecture ([ADR-0008](0008-architecture-map-loop-calendar.md)) needs a map of what can be examined. Two experts evaluated a graph that the [Graphusion pipeline](https://arxiv.org/pdf/2407.10794v1) built with GPT-4o from natural language processing (NLP) papers. They gave concepts an average rating of 2.92/3 and relations 2.37/3. The relation score covers seven types of links, including prerequisites.

## Decision

**Shape**
- The map is a **prerequisite web**: items, and edges meaning "you need A to do B".
- **Granularity rule:** an item is fine enough when anything that depends on it needs *all* of it. Stop splitting when an item can no longer be tested on its own. Each extracted item comes with one example question that tests only that item, which enforces the rule.
- Items are typed: **fact**, **method** or **application**.
- Edges are **direct prerequisites only**, with **no cycles** ([A2](../parameters.md#a2), [A3](../parameters.md#a3)). **Either-or groups** are allowed (B needs A1 or A2).
- Questions are tagged with the exact items they need: a **Q-matrix**.

**Building it**
- The LLM extracts; **code validates** against a strict schema. Code also checks each item's source quote, breaks cycles by dropping the weakest edge, and removes indirect edges.
- Every edge carries a **confidence** and a tag (stated in the source, or inferred). Edges are **corrected by the student's answers**, per student only ([C12](../parameters.md#c12)).
- New lectures are merged into the map, never re-extracted from scratch, so IDs stay stable.
- Past papers set each item's **mark weight** from the marks on questions that use it. Other sources and how they combine are in [ADR-0021](0021-item-weight-sources-year-aware.md).

**Using it**
- Prerequisites act as a **factor in the selector's score**, not as a separate "far from the exam" mode.
- **Top-down diagnostic testing**: if a student passes a higher item, we **raise** the probabilities of its prerequisites, but we don't mark them known. They are still spot-checked.

## Alternatives considered

- **Flat topic list:** easy, but can't explain why a student fails an application item.
- **Full knowledge space theory** (every feasible knowledge state): rigorous, but needs many students' data or a lot of expert queries to build. We borrow its AND/OR idea for either-or groups.
- **Trust LLM edges as fact:** the evidence says edges are the weak part, so they must stay correctable.
- **Re-extract the whole map on each upload:** LLM output varies run to run, so IDs would drift and the student's history would detach.

## Consequences

- Edge errors are the most damaging failure: a wrong prerequisite misdirects every question that touches it. Hand-check a random sample of edges in testing.
- Under [ADR-0006](0006-per-student-data-only.md) we cannot learn edges from many students, so edge strength stays a hard-coded guess ([C1](../parameters.md#c1)).
- Several pipeline values are guesses: items per lecture ([C7](../parameters.md#c7)), merge candidates ([C8](../parameters.md#c8)), tags per question ([C9](../parameters.md#c9)), weight floor ([C10](../parameters.md#c10)), recency weighting ([C11](../parameters.md#c11)).

## Sources

The [Graphusion source note](../research/290-graphusion.md) distinguishes the two experiments and explains their limits. The other figures come from the team's map-extraction research note and have not been re-checked line by line.

- Yang et al. (2024). [Graphusion](https://arxiv.org/pdf/2407.10794v1). Table 2 reports two experts' ratings for the NLP graph produced by the Graphusion pipeline with GPT-4o (2.92/3 for concepts, 2.37/3 for relations across all seven types). In Table 1, GPT-4o achieved 79.8% zero-shot accuracy on yes/no prerequisite questions about supplied LectureBankCD-NLP concept pairs.
- Moore et al. (2024). Automated generation and tagging of knowledge components from multiple-choice questions. https://arxiv.org/abs/2405.20526 (LLM tagging of questions to knowledge components)
- Zhang, Cheng et al. (2026). A framework for human-AI Q-matrix refinement: a NeuralCDM evaluation. https://arxiv.org/abs/2604.16398
- Tamboli, Maddala et al. (2026). Curriculum Brain: constructing curriculum knowledge graphs as a substrate for cognitive diagnosis. https://arxiv.org/abs/2610.05860 (agent loops produced many mutual-prerequisite pairs, so cycles must be checked in code)
- Tatsuoka (1983). Rule space: an approach for dealing with misconceptions based on item response theory. *Journal of Educational Measurement*, 20(4), 345–354. https://doi.org/10.1111/j.1745-3984.1983.tb00212.x (the Q-matrix idea)
- Doignon & Falmagne (1985). Spaces for the assessment of knowledge. *International Journal of Man-Machine Studies*, 23(2), 175–196. https://doi.org/10.1016/S0020-7373(85)80031-6 (knowledge spaces; AND/OR prerequisites)
- ALEKS, *A practical perspective on knowledge space theory*: https://www.mheducation.com/content/dam/mhe/research/prek-12/essa-tier-4/aleks-practical-perspective-knowledge-space-theory.pdf
- Scheines, Silver & Goldin (2014), prerequisite discovery from many students' data: https://www.stat.cmu.edu/~brian/nynke/726-2021/week06/HCI%20prereq%20discovery/ScheinesSilverGoldin-EDM2014.pdf
- The granularity rule: team judgement, no source.
