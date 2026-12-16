# What keeps one question ready?

[Research #491](https://github.com/Mosaic-Labs-Dev/vanilla/issues/491) for [decision #487](https://github.com/Mosaic-Labs-Dev/vanilla/issues/487), 16 December 2026.

**Test choosing again from the ready questions at display time.** Reject invalid or ineligible drafts first. If the unrestricted winner is present, use it. Otherwise show the best eligible draft and count a departure from the selector. If none qualify, request the winner and count the wait. Compare this with paying for the exact winner on every miss. A ready alternative can save a turn but displace more useful practice. Keep adoption with #487.

## One ahead

[ADR-0037](../decisions/0037-runtime-model-bursts.md) proposes a wake when [C27](../parameters.md#c27) questions remain, then a batch of [C28](../parameters.md#c28). It leaves the counting instant open. Two meanings matter.

- **One left at wake.** C27 = 1. C28 can be any batch size. If the current question has already been removed from the count, one *other* question remains. A refill can take inventory above one.
- **At most one successor.** Count the displayed, unanswered question in the remainder. Start with one. At display, C27 = 1 and C28 = 1 request one successor while the learner answers. Cap ready plus in-flight successors at one and suppress duplicate wakes. Equivalently, check for zero queued after dequeue, before the answer. Waiting until after the answer instead is on-demand generation. A slow or unsuccessful wake can still leave zero ready.

C28 = 1 alone can replenish a larger prefilled queue. It also approaches the **one generation turn per question** cost rejected in ADR-0037, even if preparation hides all latency. It need not block each answer or use AI to mark a multiple-choice response. A larger batch with C27 = 1 can avoid that turn frequency. Neither setting guarantees the next draft still fits.

## Count the turns

This is an executable counterexample. The six scripted decisions repeat ten times to fill an hour. Batch sizes one and three are test cases for single preparation and reordering within a batch. They are not estimates of C28. Use the [B3](../parameters.md#b3) one-minute multiple-choice **guess** as a clock. Isolate preparation with zero latency, local marking, no breaks, teaching, feedback time or switching cost. Give each initial batch, refill and separate replacement one successful plan turn. Do not combine requests. Each letter denotes a distinct, eligible action. Drafts arrive in ABCDEF order. Feedback swaps B and C in the target order and replaces D with X. When X is absent, D ranks next. Keep these rankings fixed across policies to isolate accounting.

Run with Python 3. The first batch is charged. The last display triggers no refill when the endpoint is known. A surprise stop charges the final refill too.

```python
def trace(batch, policy, surprise=False, target="ACBXEF"):
    wanted = target * 10
    stock = []
    batches = replaced = off_pick = 0

    def refill():
        nonlocal batches
        start = batches * batch
        stock.extend("ABCDEF"[i % 6] for i in range(start, start + batch))
        batches += 1

    refill()
    for i, pick in enumerate(wanted):
        if policy in ("reselect", "exact") and pick in stock:
            shown = stock.pop(stock.index(pick))
        else:
            shown = stock.pop(0)
        if shown != pick and policy in ("discard", "exact"):
            replaced += 1  # discard this draft and request the winner
            shown = pick
        off_pick += shown != pick
        if not stock and (surprise or i + 1 < len(wanted)):
            refill()  # one unanswered question on screen
    unused = len(stock)
    assert batches * batch + replaced == len(wanted) + replaced + unused
    return batches + replaced, replaced, off_pick, unused


for size in (1, 3):
    for rule in ("serve", "discard", "reselect", "exact"):
        turns, rejected, departures, spare = trace(size, rule)
        print(size, rule, turns, rejected, departures, spare)
        assert trace(size, rule, True) == (turns + 1, rejected, departures, size)
        assert trace(size, rule, target="ABCDEF") == (60 // size, 0, 0, 0)
```

| Rule when the front draft loses | Turns/hour, batch 1 | Turns/hour, batch 3 | Rejected drafts, 1 / 3 | Off-pick displays, 1 / 3 |
| --- | ---: | ---: | ---: | ---: |
| Serve the front draft | 60 | 20 | 0 / 0 | 30 / 30 |
| Discard the front draft and generate the winner | 90 | 50 | 30 / 30 | 0 / 0 |
| Re-select within stock | 60 | 20 | 0 / 0 | 30 / 10 |
| Re-select, then replace on a miss for an exact match | 90 | 30 | 30 / 10 | 0 / 0 |

In the first batch, choosing C second leaves B ready for third place. Discarding B to generate C instead forces another replacement when B wins next. With just one draft there is no choice to reorder. With unchanged picks every rule costs 60 or 20 turns. A surprise stop wastes one or three extra drafts respectively. These are exact counts for this trace only.

## What to measure before deciding

- **Selection.** Compare with the unrestricted post-update action on the same independent, item-addressed draw reserved for that decision ([ADR-0053](../decisions/0053-pick-by-sampling-uncertainty.md), [#490](490-stored-draws.md)). Recompute under current beliefs. A fresh draw introduces disagreement without learning. Match the item set, framing, format and any lesson required by [ADR-0027](../decisions/0027-generate-questions-from-chosen-items.md) and [ADR-0072](../decisions/0072-selector-v1-working-choices.md). A change of eligibility always overrides queue order. Keep heavy renders under [ADR-0032](../decisions/0032-heavy-formats-prepared-ahead.md).
- **MCP.** Measure 60 × actual charged preparation turns / elapsed study minutes including exposed waits. Count retries and unused generations, separate marking and distinguish wake attempts from charged turns. [#383](https://github.com/Mosaic-Labs-Dev/vanilla/issues/383) needs client consent, trigger support and latency by batch size. An answer-submit trigger can start later than the display trigger here. With no wake, C27 does not apply. No client billing or latency was observed.
- **Desktop.** Option 2 means the student's own model loop replenishes stock without chat wakes. Zero chat turns. The table gives provider requests per hour only if each batch or replacement takes one API call. Separate calls per question would cost 60 plus replacements for either size. Measure actual billed usage including waste on the learner's key ([ADR-0016](../decisions/0016-extraction-on-students-own-model.md), [#464](https://github.com/Mosaic-Labs-Dev/vanilla/issues/464)). C27 and C28 apply to MCP only.

**Evidence boundary.** Source inspection at [09e6530](https://github.com/Mosaic-Labs-Dev/vanilla/tree/09e6530), 16 December 2026. The [queue schema](../../packages/core/src/queue/types.ts) validates question content. [The chat tool](../../packages/mcp/src/tutor-tools.ts) records one question. The [simulator](../../packages/sim/src/simulate.ts) chooses one action per iteration. None measures this refill policy. **Strong** for the arithmetic, **none** for typical plan use or learning effects. [#469](https://github.com/Mosaic-Labs-Dev/vanilla/issues/469) and [#495](https://github.com/Mosaic-Labs-Dev/vanilla/issues/495) need paired runs across learners at equal study time including [waits](496-question-waits.md), with exam marks under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). Leave C27 proposed and C28 and C90 unset.
