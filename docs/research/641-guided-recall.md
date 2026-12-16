# Can a learner move past a partially recalled card?

[Alternation #641](https://github.com/Mosaic-Labs-Dev/vanilla/issues/641) and [fact identity #645](https://github.com/Mosaic-Labs-Dev/vanilla/issues/645) concern [the guided trial](../decisions/0134-guided-activities.md). The examples below test which prompt the program can return. They do not estimate how often learners give partial answers or how an intervention affects learning.

## Reproduction

Mosaic Labs contributors (2026). [Vanilla, guided selector at 36a3df1](https://github.com/Mosaic-Labs-Dev/vanilla/blob/36a3df1/packages/core/src/guided.ts#L39-L171). Public implementation and [guided regression cases](../../packages/web/test/guided.test.ts), inspected and run 16 December 2026. Internal engineering tests with scripted model replies, SQLite and an artificial clock. No human participants. **Strong** evidence for the exact transitions tested, **none** for a learning advantage. Run `npm test -- packages/web/test/guided.test.ts` on the changed checkout.

1. Schedule two distinct facts through full credit. Advance the clock until both are due. Mark each returned card partially correct. Reopen the app after each answer. Compare the case with a third, unseen item against a course containing only the two scheduled items.
2. Before the fix, the first partial result excluded A, the next excluded B and made A available again. Due cards take precedence over every unseen item. The same argument holds on every subsequent turn if partial results continue. Both regressions expected a fresh exercise and received a memory card.
3. The [revised selector](../../packages/core/src/guided.ts) reconstructs the set of partially answered cards since the last assessment that broke that sequence. Each affected card stays unavailable for immediate replay. Lessons, redirects and reloads cannot clear this set. With no remaining eligible due card, the generator can offer another exercise. In both regressions an intervening marked worded question makes the original cards available again. A generated exercise can still cover the same topic.
4. For a separate test, give one item both area and perimeter information. Schedule area, then request perimeter either directly or through a lesson. The old path accepted a new memory draft in both cases. Its next grade could transfer the old history to a different fact. The trial now reserves scheduled items for direct card replay and allows other formats on those items. Both tests reject the replacement, accept a repaired worded question and recover the area prompt and marking key after restart. Invalid model replies can still exhaust the existing repair attempt.

## Register discrepancy

The [B7 objective](../parameters.md#b7) has no fixed learner target. The current [configuration](../../packages/core/tunables.yaml) still contains a placeholder. [reviewFsrs](../../packages/core/src/model/fsrs.ts) uses it when calculating a due date, and the guided selector gives overdue recall priority. This affects actual exercises in the local trial. [The planning study](284-planned-retention.md) considered hypothetical future reviews and cannot validate that use.

For an initially absent state and a Good rating at midnight UTC on 1 January 2026, we ran `reviewFsrs` with the configured minimum, default and maximum using manual overrides in memory. The default returned 3 January 2026. The extremes returned 8 December 2125 and 2 January 2026 respectively. These are boundary checks of the implementation. They supply no recommended target or review interval. See [#313](https://github.com/Mosaic-Labs-Dev/vanilla/issues/313) and [review #638](https://github.com/Mosaic-Labs-Dev/vanilla/issues/638). Keep these provisional due dates out of exam-readiness claims.

## Limits and contrary findings

The [partial-credit study](339-partial-recall.md) reports that a partial score can be informative about subsequent performance. Discarding the score would lose evidence. The guided path retains it for the ability update while declining to infer an FSRS recall grade. That study does not resolve the best time to repeat a question or whether a different question tests the same fact.
