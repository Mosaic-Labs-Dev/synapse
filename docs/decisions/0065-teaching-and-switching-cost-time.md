# ADR-0065: Expected time counts teaching, re-teaching and switching topic, so related questions chain

- **Status:** Accepted as the first version, pending validation in the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None (adds terms to [ADR-0058](0058-expected-time-per-question.md))
- **Superseded by:** None
- **Parameters:** new rows [B17](../parameters.md#b17), [B18](../parameters.md#b18), [B19](../parameters.md#b19), [B20](../parameters.md#b20), [C58](../parameters.md#c58)

## Context

The question score divides by expected minutes ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)), and [ADR-0058](0058-expected-time-per-question.md) counts only the time to answer. That leaves out three real costs:

- an item the student has never been taught needs teaching before or around the question;
- a wrong answer leads to feedback or re-teaching;
- jumping to an unrelated part of the course costs time to re-orient.

Without these, the score treats a question on a never-taught topic as being as cheap as one next to what the student just did. Combined with sampling from uncertainty ([ADR-0053](0053-pick-by-sampling-uncertainty.md)), which sometimes ranks untouched items high, the selector could jump between topics in a way that wastes time and feels random to the student. A fixed rule such as "stay in a topic for N questions" would be a hard-coded behaviour. We want the chaining to emerge from the cost of time instead.

## Decision

**expected minutes = answer time ([ADR-0058](0058-expected-time-per-question.md)) + teaching time, if the item has never been taught + P(wrong) × re-teach time + re-orientation time**

- **Teaching time ([B17](../parameters.md#b17)).** If the item has never been taught to this student, the expected cost includes the time of a lesson in the chosen teaching format. It starts as a guess per format. It is then fitted from this student's own time spent on lessons, using the same log-scale update as the speed factor in [ADR-0058](0058-expected-time-per-question.md).
- **Re-teach time ([B18](../parameters.md#b18)).** A wrong answer is followed by feedback or a short re-teach. The expected cost adds P(wrong) × re-teach time. P(wrong) = 1 − P(right now), where P(right now) comes from the same ability and recall estimates the score uses ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)). Re-teach time starts as a guess per format and is fitted from the student's own time on feedback after wrong answers.
- **Re-orientation time ([B19](../parameters.md#b19)), a smaller extra term.** This is extra time when the item is far on the map from the previous question. It is minutes per hop × map distance, with distance counted as described in [C58](../parameters.md#c58). It is fitted from this student's own data: the extra time, beyond the prediction, on the first question after a switch, against the distance of that switch. The first question of a session has no previous item, so it gets no re-orientation cost.
- **A lesson's learning gain ([B20](../parameters.md#b20)).** If teaching time counts as a cost, the lesson's effect must count as a gain. A question on an untaught item that comes with a lesson raises ability by a lesson gain instead of the learning step δ ([B9](../parameters.md#b9)). Its starting value per teaching format comes from research ([ADR-0066](0066-prior-learning-gain-per-format.md), Proposed), and it is fitted per student from how their answers change after lessons.
- **Each cost is counted once.** The lesson's minutes go in the teaching term, so re-orientation covers only the time to get back into a topic.
- **What emerges, with no extra rule:**
  - Untaught items cost more minutes, so they are picked only when the marks they carry justify the teaching time.
  - Questions close to the last one are cheaper, so sessions tend to chain through related items.
  - A distant topic is still picked when its marks per minute are higher even after the cost.

### Interleaving: why this does not turn into blocked practice

Mixing related problem types helps learning. A meta-analysis found a moderate overall benefit of interleaving (Hedges' g = 0.42). The benefit was larger when categories were similar to each other, small for maths (g = 0.34), and reversed for word lists (g = −0.39) (Brunmair & Richter 2019). A classroom randomised trial with 787 seventh-grade students found interleaved maths practice raised scores on a delayed test from 38% to 62% (Rohrer et al. 2020). The benefit is thought to come from learning to tell similar problems apart (Birnbaum et al. 2013).

This cost does not penalise that kind of mixing:

- Related items are one hop apart, through a prerequisite or "similar to" edge ([ADR-0019](0019-similar-to-edges.md)), so switching between them costs little or nothing. It costs nothing if the student's own times show no extra time.
- The cost grows only for jumps to unrelated parts of the course, which is not what the interleaving evidence supports.
- Spacing already makes an immediate repeat of the same item worth little ([ADR-0051](0051-score-by-change-in-exam-day-marks.md), same-day repeats). So the selector still moves between nearby items rather than drilling one.

The score does not yet credit the benefit of telling similar items apart. If the simulator shows the selector blocking too much, the next step is a gain term for "similar to" pairs, in a new ADR.

### Check against the pull of sampling

A quick calculation compared two items, using guesses for every value:
- a nearby, partly learned item: ability estimate 0.3 logits, uncertainty 0.5;
- an untaught item 3 hops away: ability estimate −1, uncertainty 1.5.

Other assumed values were answer time 1.5 min, lesson 5 min, re-teach 2 min, 0.5 min per hop, δ = 0.1, and the same recall to the exam for both items. The table shows how often the untaught far item wins one sampled pick:

| Marks on far item ÷ near item | Answer time only | With these costs, lesson gain = δ | Lesson gain = 3δ | Lesson gain = 5δ |
|---|---|---|---|---|
| 1 | 21% | 0% | 11% | 62% |
| 2 | 70% | 0.1% | 68% | 85% |
| 3 | 82% | 11% | 81% | 91% |
| 5 | 91% | 59% | 90% | 96% |

- With answer time only, sampling sends the student to the untaught far item about one pick in five even when it carries no more marks.
- With the new costs, that pull goes away. The far item then wins only when it carries clearly more marks, or when a lesson teaches enough to pay for its minutes.
- So the outcome depends strongly on the lesson gain (B20). This is the honest trade-off, not a flaw, and B20 rests on a guessed anchor; [ADR-0066](0066-prior-learning-gain-per-format.md) sets research-based multipliers per format. These numbers illustrate the effect with guessed values; they are not a result. The simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) must repeat the check with fitted student models.

## Alternatives considered

- **A fixed rule to stay in a topic for N questions, or to interleave every N questions:** a hard-coded behaviour with no fit to the student. Rejected in favour of a cost that is measured.
- **No switching or teaching cost:** the selector jumps to untaught or unrelated items as if they were free, which overstates their marks per minute.
- **A large cost for every topic change:** would make practice blocked, against the interleaving evidence.

## Consequences

- This also tempers the pull of [ADR-0053](0053-pick-by-sampling-uncertainty.md) toward uncertain, untouched items. Their teaching time counts against them, so exploration tends to happen near where the student is working, or when the marks at stake justify the lesson.
- The selector still picks one question at a time, so it sees only the cost of the next switch. Planning a sequence of questions would be part of the rollout in version 1 ([C37](../parameters.md#c37)).
- The simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) should check:
  - run length within a topic and distinct items per session;
  - results against a student model in which interleaving similar items helps.
- The logs need four timings for each question: when it was shown, when it was answered, when the feedback or lesson ended, and the previous item. These are needed to fit B17 to B19.

## Sources

- Brunmair & Richter (2019). Similarity matters: a meta-analysis of interleaved learning and its moderators. *Psychological Bulletin*, 145(11), 1029–1052. https://doi.org/10.1037/bul0000209 (g = 0.42 overall; larger for similar categories; maths 0.34; words −0.39)
- Rohrer, Dedrick, Hartwig & Cheung (2020). A randomized controlled trial of interleaved mathematics practice. *Journal of Educational Psychology*, 112(1), 40–52. https://ies.ed.gov/ncee/wwc/Study/88770 (787 seventh-graders, delayed test 62% vs 38%)
- Birnbaum, Kornell, Bjork & Bjork (2013). Why interleaving enhances inductive learning: the roles of discrimination and retrieval. *Memory & Cognition*, 41(3), 392–402. https://doi.org/10.3758/s13421-012-0272-7
- Monsell (2003). Task switching. *Trends in Cognitive Sciences*, 7(3), 134–140. https://pubmed.ncbi.nlm.nih.gov/12639695/ (lab switch costs are fractions of a second. The minutes-scale re-orientation cost assumed here is a different, larger effect, and its size is **unverified**.)
- Starting teaching, re-teach and per-hop times, and how distance is counted: team judgement, no source.
