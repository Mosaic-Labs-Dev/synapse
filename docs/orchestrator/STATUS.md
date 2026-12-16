# Review handoff

16 December 2026, 01:29 UTC · [Live updates](https://github.com/Mosaic-Labs-Dev/vanilla/issues/198) · [Open PRs](https://github.com/Mosaic-Labs-Dev/vanilla/pulls) · [Research](../research/README.md) · [Context](CONTEXT.md)

The initial scan found 135 issues and no open PRs. At this snapshot, both shared branches point at `7b2efad`. No changes from this queue have reached `main`. Only open a promotion PR when there is a reviewed difference to promote. Each topic PR still needs a separate account's approval on its latest push.

## Work and dependencies

| Worker | Issue and PR | State |
| --- | --- | --- |
| Store | [#95](https://github.com/Mosaic-Labs-Dev/vanilla/issues/95) → [#201](https://github.com/Mosaic-Labs-Dev/vanilla/pull/201) | In review. 128 local tests passed. In-memory upgrades preserve old answers and reject inconsistent ownership. #93 and #148 wait for integration. |
| Extraction | [#135](https://github.com/Mosaic-Labs-Dev/vanilla/issues/135) → [#204](https://github.com/Mosaic-Labs-Dev/vanilla/pull/204) | In review. The synthetic course exercises the positive grounding path. The review prompted a note on reply order. #136 waits for integration. |
| Marking | [#160](https://github.com/Mosaic-Labs-Dev/vanilla/issues/160) → [#211](https://github.com/Mosaic-Labs-Dev/vanilla/pull/211) | In review. 142 tests passed after updating the base. No existing structured marker required migration. Calibration is separate in #164. |
| Simulation | [#203](https://github.com/Mosaic-Labs-Dev/vanilla/issues/203) → [#213](https://github.com/Mosaic-Labs-Dev/vanilla/pull/213) | In review. 133 tests passed. The two opposing sweeps now report +2 and −2 in either order. Archived verdicts need private source rows. |
| Desktop research | [#125](https://github.com/Mosaic-Labs-Dev/vanilla/issues/125) → [#212](https://github.com/Mosaic-Labs-Dev/vanilla/pull/212) | Draft under evidence review. Linux probes passed. No packaged release was tested. |
| Student model research | [#166](https://github.com/Mosaic-Labs-Dev/vanilla/issues/166) → [#214](https://github.com/Mosaic-Labs-Dev/vanilla/pull/214) | Draft under evidence review. #167 also waits for #93. |
| Shared UI | [#179](https://github.com/Mosaic-Labs-Dev/vanilla/issues/179) → [#220](https://github.com/Mosaic-Labs-Dev/vanilla/pull/220) | Building a first shared component. |
| Question generation | [#153](https://github.com/Mosaic-Labs-Dev/vanilla/issues/153) and [#155](https://github.com/Mosaic-Labs-Dev/vanilla/issues/155) | Separate schema and difficulty workers. Check the rubric against #211 and distinguish ranking from numeric calibration. |
| Coordination | [#198](https://github.com/Mosaic-Labs-Dev/vanilla/issues/198) → [#206](https://github.com/Mosaic-Labs-Dev/vanilla/pull/206) | Two independent reviewers check implementation and research. [Other work](https://github.com/Mosaic-Labs-Dev/vanilla/pulls) includes the runner (#217, changes requested) and lesson gain (#218, draft). |

## Decisions awaiting maintainers

All proposals can be declined by leaving the corresponding PR unmerged. The linked issues include alternatives, evidence and rollback instructions.

| Decision | Recommendation | If already integrated |
| --- | --- | --- |
| [#200](https://github.com/Mosaic-Labs-Dev/vanilla/issues/200) | Use composite keys for learner ownership. Fail inconsistent upgrades atomically. | Stop new writes, back up SQLite and return to the compatible chat path. Preserve the database and migration ledger. Change schema only with a forward migration. |
| [#202](https://github.com/Mosaic-Labs-Dev/vanilla/issues/202) | Validate marks against the complete question rubric. | Revert the #211 squash in a reviewed PR and adapt any adopting callers. |
| [#207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207) | Prototype Electron to reuse the Node core. | Retain measurements and reject the proposed record in the index, or supersede it if accepted. |
| [#209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) | Evaluate binary grades only on clear retrieval evidence. | Revert the #214 proposal in a docs PR. No saved state changes. |
| [#219](https://github.com/Mosaic-Labs-Dev/vanilla/issues/219) | Start with a text summary across hosts. | Revert the sample and adapters. Keep the package if other screens depend on it. |
| [#215](https://github.com/Mosaic-Labs-Dev/vanilla/issues/215) | Verify current integration ancestry before running. Discuss a persistent check separately. | No runner, CI or branch settings changed in this queue. Keep the shared refs intact. |

## Review findings

- [#197](https://github.com/Mosaic-Labs-Dev/vanilla/issues/197) recorded the original branch discrepancy. [#199](https://github.com/Mosaic-Labs-Dev/vanilla/pull/199) settled the convention. The reviewer correctly flagged missing safeguards on the old base. Seven topic branches are being checked against the synchronized base. [#216](https://github.com/Mosaic-Labs-Dev/vanilla/issues/216) tracks separate merge-runner risks.
- [#208](https://github.com/Mosaic-Labs-Dev/vanilla/issues/208) tracks simulator timeouts under concurrent local checks. Serialized reruns passed without relaxing tests. An early formatting failure on #201 was fixed.
- [#210](https://github.com/Mosaic-Labs-Dev/vanilla/issues/210) tracks a production link prompt missing lecture evidence. The offline fixture cannot establish extraction accuracy.
