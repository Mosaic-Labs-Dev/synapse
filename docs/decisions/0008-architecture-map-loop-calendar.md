# ADR-0008: Architecture: a living map, a select-evaluate-update loop, and an auto-planned calendar

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B3](../parameters.md#b3), [B5](../parameters.md#b5), [C14](../parameters.md#c14)

## Context

The objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) needs to know what can be examined, how well the student knows each part, and how much time is left. Students upload lectures through the term, so what can be examined keeps growing. Students also should not have to plan their own revision.

## Decision

The system has three parts.

1. **The Map.** Extracted from the student's uploads and updated as each lecture arrives. Items have **stable IDs**. A new lecture can add items and add edges to existing items. Past papers **re-weight** items by marks. Details in [ADR-0009](0009-map-prerequisite-web.md).
2. **The loop:** select, then evaluate, then update.
   - **Select** an item and a framing **together** (for example a retrieval question, a worked example, a self-explanation prompt, or teaching). Session position and fatigue are inputs to the choice.
   - **Teaching is one framing.** It is chosen automatically when the model's confidence that the student knows the item is low ([C14](../parameters.md#c14)), and the student can always press **"teach me"**.
   - **Evaluate** the answer.
   - **Update** item state after **every response**, and re-plan the schedule after **every session**.
3. **The calendar.** Students enter exam dates. The system plans an adaptive calendar of sessions and re-plans it as it learns, so the student doesn't have to decide what to study.

## Alternatives considered

- **Fixed curriculum order:** simple, but ignores what this student already knows and what carries marks.
- **Pick the item first, then the framing:** simpler, but the best item depends on how it will be framed (an item worth teaching is not the same as one worth testing).
- **Re-plan only per session:** misses large surprises within a session; updating the item after each answer is cheap.

## Consequences

- Stable IDs mean the map is diffed and merged, never regenerated (see [ADR-0009](0009-map-prerequisite-web.md)).
- Needs time-per-question estimates ([B3](../parameters.md#b3)) and a fatigue signal ([B5](../parameters.md#b5)).
- The calendar is a scheduling problem over many items with deadlines; the first version can be greedy.

## Sources

- Kalyuga et al. (2003), expertise reversal: support (such as teaching) should depend on what the learner already knows. https://doi.org/10.1207/S15326985EP3801_4
- Renkl & Atkinson (2003), fading worked examples. https://doi.org/10.1207/S15326985EP3801_3
- Lindsey et al. (2014), model-driven scheduling of review. https://doi.org/10.1177/0956797613504302
- The joint selection of item and framing, and the calendar: team judgement, no source.
