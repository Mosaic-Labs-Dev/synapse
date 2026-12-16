# Technical status and rollback notes

[Live status and dependencies](https://github.com/Mosaic-Labs-Dev/vanilla/issues/198#issuecomment-7755694483) · [Open changes](https://github.com/Mosaic-Labs-Dev/vanilla/pulls) · [Research](../research/README.md) · [Context](CONTEXT.md)

The [decision index](../decisions/README.md) records accepted and proposed choices. An implementation can exist while its design is still under review. Check the linked proposal and the deployed migration version before changing a stored record.

## Compatibility and evidence limits

- **Learner records.** [Migration 0002](../../packages/core/migrations/0002_sessions_attempts_marks.sql) verifies ownership of historical answers. It needs space for a copy. [Explicit import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149) is separate from reading legacy maps and queues. [Simultaneous opens](https://github.com/Mosaic-Labs-Dev/vanilla/issues/254), [equal timestamps](https://github.com/Mosaic-Labs-Dev/vanilla/issues/238) and [future parent-table rebuilds](https://github.com/Mosaic-Labs-Dev/vanilla/issues/251) each need separate checks.
- **Questions and marking.** [Rubric validation](../decisions/0074-marking-result.md) checks coverage. Free-text accuracy and confidence still need [calibration evidence](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255). Chat clients may show tool arguments, even if a result contains only the displayed question. A [replayable review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244) needs evidence of help, retrieval and deferral.
- **Prerequisites.** [Stated links](../decisions/0081-stated-link-evidence.md) require the target passage. The [citation log](https://github.com/Mosaic-Labs-Dev/vanilla/pull/234) records downgrades. Matching extracted text cannot prove entailment. [Page normalization](https://github.com/Mosaic-Labs-Dev/vanilla/issues/247) can lose mathematical symbols. The [offline course](../../packages/core/test/fixtures/geometry/README.md) uses ordered replies and cannot establish live accuracy.
- **Simulation.** Reversing eight synthetic rows once changed a paired estimate from −2 to +2. [Separate comparisons](../research/203-simulator-pairs.md) retain both settings. The historical [run 001](../evidence/simulator-run-001/report-sweeps.md) and [run 002](../evidence/simulator-run-002/report-sweeps.md) intervals need the original paired rows. [Difficulty noise](../evidence/simulator-run-002-difficulty.md) is a scenario assumption. The cited study evaluated rank agreement.
- **Applications.** The [shared summary](../../packages/ui/README.md) preserves structured diagnostics. Live host presentation and the desktop installer, signed updates and credential integration remain unverified.

## Decisions and rollback

Each [decision issue](https://github.com/Mosaic-Labs-Dev/vanilla/issues?q=is%3Aissue+is%3Aopen+label%3Ahuman-review) lists trade-offs and evidence. Leave an unwanted proposal unmerged. For an integrated change, use a tested topic PR and retain all existing data.

| Decision | Recommendation | How to reverse it |
| --- | --- | --- |
| [#200](https://github.com/Mosaic-Labs-Dev/vanilla/issues/200) | Enforce learner ownership with composite keys and reject inconsistent upgrades atomically. | Stop writes, back up SQLite, keep every newer write and return to the compatible chat path. Never replace newer data with an older copy. Preserve the ledger. Only change schema through a forward migration. |
| [#202](https://github.com/Mosaic-Labs-Dev/vanilla/issues/202) | Bind marks to the complete question rubric. | Revert the [#211](https://github.com/Mosaic-Labs-Dev/vanilla/pull/211) squash and adapt any adopting callers. |
| [#207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207) | Prototype Electron to reuse the Node core. | Retain measurements and reject the proposed record in the index, or supersede it if accepted. |
| [#209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) | Evaluate Good and Again on clear existing memories. Defer ambiguous updates. | Withdraw [#214](https://github.com/Mosaic-Labs-Dev/vanilla/pull/214) in a docs PR. No saved state changes. |
| [#215](https://github.com/Mosaic-Labs-Dev/vanilla/issues/215) | Check branch ancestry and safeguards before work. Consider persistent checks separately. | Retire the manual check once a replacement verifies the same ancestry. Preserve both shared branches. |
| [#219](https://github.com/Mosaic-Labs-Dev/vanilla/issues/219) | Start with a text summary across hosts. | Revert the sample and adapters. Retain the package if other screens depend on it. |
| [#223](https://github.com/Mosaic-Labs-Dev/vanilla/issues/223) | Compare a per-learner correction with the unchanged difficulty baseline. | Revert the [#221](https://github.com/Mosaic-Labs-Dev/vanilla/pull/221) proposal. No runtime change or stored data to restore. |
| [#224](https://github.com/Mosaic-Labs-Dev/vanilla/issues/224) | Accept versioned question input alongside text. Keep keys out of returned chat content. Tool arguments can still expose them. | Revert the chat adapter and its tests. Keep the queue reader for stored versions. |
| [#232](https://github.com/Mosaic-Labs-Dev/vanilla/issues/232) | Require the checked target passage for stated prerequisites. | Revert the [#234](https://github.com/Mosaic-Labs-Dev/vanilla/pull/234) squash and rerun the extraction tests. No migration needed. |
| [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) | Read the learner from SQLite and legacy maps and queues from unchanged files. | Stop writes. Preserve the database, WAL and ledger before reverting adapters. Reconcile newer state before resuming writes. Never reuse migration 0003. |
| [#242](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242) | Compare estimates of marking confidence with blinded human scores. Test effects on later answers separately. | Revert the [#240](https://github.com/Mosaic-Labs-Dev/vanilla/pull/240) proposal. Keep C29 unset. No learner history changes. |
| [#256](https://github.com/Mosaic-Labs-Dev/vanilla/issues/256) | Define the scope of deletion and test the active file and WAL on synthetic data. | Defer destructive cleanup until the scope is settled. A code revert cannot restore erased data. |
| [#258](https://github.com/Mosaic-Labs-Dev/vanilla/issues/258) | Bound the SQLite wait and recheck migration versions under a write reservation. | Stop concurrent access. Revert the locking change and use a single process. Preserve the file and ledger. |
