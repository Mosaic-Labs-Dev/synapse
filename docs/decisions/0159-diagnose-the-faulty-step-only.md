# ADR-0159: Diagnose precisely and target only the faulty step, never the whole question

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** Pending maintainer review
- **Supersedes:** None. It completes the sentence in [ADR-0155](0155-rebuild-memory-and-ability-from-stored-answers.md) that waits for [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244), and refines how [ADR-0039](0039-per-item-marking.md) parts feed [ADR-0071](0071-ability-update-moment-matching.md) and [ADR-0077](0077-fsrs-review-grades.md).
- **Superseded by:** None
- **Parameters:** None added. No new value: the rules only choose which existing update applies to a step.

## Context

A question can test several topics, one per rubric part ([ADR-0039](0039-per-item-marking.md)). A partial score on its own cannot tell a slip after successful recall from a failure to recall. It cannot tell an independent answer from one given after a hint. A later step that was right given an earlier wrong value also looks wrong when only the final result is read. Docking whole questions teaches the student model the wrong thing about the topics that were done correctly.

## Decision

**General principle: diagnose precisely and target only the faulty step, never the whole question.** Any rule that lowers confidence, ends a memory or withholds credit names the step that earned it, and touches only the topics that step tests. Steps done correctly keep gaining, even inside a partly wrong answer.

1. **A verdict per step.** Each marked step (one rubric part of one answer) stores one of `recalled`, `slip` (knew it, made an error), `recall-failure` and `unknown`. It also stores whether help (a hint or lesson) came before the step, any guess signal with its origin, and why a review grade was withheld. `unknown` is its own value, not a negative observation, and a missing help or guess flag is "not known", never "no help" or "not a guess". None of it is derived from free-text feedback: the marker emits the verdict as a structured field and the app supplies help and guess signals.
2. **Only the faulty step's topics drop.** Replay applies each step's update to the item or items that step tests. A step marked wrong lowers its own topic's ability. A correct step in the same answer raises its topic's.
3. **Follow-through.** If an early slip (such as an arithmetic error) carries into later steps that were done correctly given the wrong value, the marker flags each later step with the earlier step it follows. Those later steps count as correct evidence for their topics: they are not docked, and they start or extend memory as any unaided recall would. Only the step and topic of the original error are docked. The flag never changes a mark: the marker must have given the later step a full mark, and the store and the marking schema refuse the flag otherwise. They also refuse it unless the later step is `recalled` and the step it follows comes earlier in the rubric and is a `slip` or `recall-failure` of the same answer.
4. **Help is not independent recall.** A step answered with help, or flagged as a guess, is deferred for the review grade ([ADR-0077](0077-fsrs-review-grades.md)), as before. So is a recalled step whose help is not known (`help-unknown`): unaided recall has to be known, not assumed. The first turn on an item opens with a lesson, so its answer is stored as helped (origin `lesson`); a placement or imported turn is stored as not helped. Failure despite help still counts once as Again. An answer-level guess flag is copied to a step that has none of its own, with origin `answer`, so replay reads one per-step flag.
5. **A slip is not a failure to recall.** A `slip` step keeps its mark-based ability update, because marks were lost on that topic, but it defers the memory review instead of grading Again.
6. **Versioned and replayable.** Evidence is stored per learner, attempt and step (`answer_step_evidence`, migration 0081), with UUIDv7 IDs, `learner_id`, UTC timestamps and the rule version (`adr-0159/1`). Answers stored earlier have no row and read as `unknown`: their review is deferred and nothing is backfilled. A contest is read live from `contested_marks`, so it is not in the stored deferral reason. The replay recomputes every decision from the stored inputs; the stored reason is the decision at write time, and the two agree.

Code marking emits `recalled` for a numerical step that matches its rule and `unknown` otherwise, because code cannot tell a slip from a recall failure. A multiple-choice key comparison emits no verdict, since a correct pick can be recognition or a guess. The model markers (free-text and photo) are prompted for `retrieval` and `carriedFrom` per part.

## Consequences

- Memory for the retrieval steps of a mixed answer is graded per step, so one wrong step no longer decides the others.
- The ability update for a helped step still uses its mark as before. Whether assisted or slip steps should count less for ability is unverified and tracked in [#837](https://github.com/Mosaic-Labs-Dev/vanilla/issues/837).
- Whether a model marker can reliably tell a slip from a recall failure and detect follow-through is unverified; a wrong verdict only withholds or applies a review, never rewrites a mark.
- Multi-step answers are stored per step (`AttemptStore`, `answer_step_evidence`) and replay already turns each step into its own turn, but production does not yet feed them to replay: the practice store asks one single-step question at a time and `history()` reads only practice rows, not chat-marked answers. Wiring them needs a course binding for those answers and is tracked in [#839](https://github.com/Mosaic-Labs-Dev/vanilla/issues/839).

## Rollback

Stop reading the stored verdicts by dropping `evidence` from the practice history; replay then falls back to the ADR-0155 behaviour (every review deferred). The table can stay; a later migration can drop it.
