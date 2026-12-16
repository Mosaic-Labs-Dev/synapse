# ADR-0123: Sign off the store phase on three observable checks

- **Status:** Proposed (pending human review in [#304](https://github.com/Mosaic-Labs-Dev/vanilla/issues/304))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The store and parameters epic ([#78](https://github.com/Mosaic-Labs-Dev/vanilla/issues/78)) closes when its sub-issues close. Reviews on #78 found that the sub-issues' "Done when" lists can all be ticked without showing the behaviour the epic promises:

- [#149](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149) (import JSON learner records) asks only for "a sample JSON record". Nothing proves that a **nonempty** pending queue, which can mix unversioned legacy questions and version-1 specs ([queue types](../../packages/core/src/queue/types.ts)), survives once the JSON reader is retired.
- [#11](https://github.com/Mosaic-Labs-Dev/vanilla/issues/11) (one source for tunables and the register) checks only that IDs match. Five values already disagree while their IDs match ([#313](https://github.com/Mosaic-Labs-Dev/vanilla/issues/313)).
- [#9](https://github.com/Mosaic-Labs-Dev/vanilla/issues/9) (storage for a remote server) predates [ADR-0068](0068-local-and-self-hosted-only-for-now.md), which defers the sync server, and [ADR-0069](0069-sqlite-store-portable-to-postgres.md), which chose SQLite and names #9 as the storage question it answers.

## Decision

We will sign off #78 only when these three checks pass, each recorded as a test or a written manual check linked from the issue that closes it:

1. **Import keeps a nonempty queue (#149).** In an isolated store, import a JSON record with a nonempty mixed queue, an existing learner and a populated map. Reopen the database without the source JSON and compare identities, order and content. A failed or repeated import leaves the original and any newer records unchanged. If some pending work is meant to expire on import, that policy is agreed first and tested.
2. **One edit, matching values (#11).** Changing a tunable in one place changes both the runtime value and the documented value, and a check fails naming the parameter ID when a value goes stale. This settles #11's open question in favour of generation or an equivalent value-level check ([ADR-0048](0048-tunables-guardrails.md) is still Proposed). Evidence and non-runtime rows in [the register](../parameters.md) are kept.
3. **#9 is answered by ADR-0069 for this phase.** Remote synchronisation and the whole-record `load`/`save` interface are not phase requirements. What remains of #9 is the local row-based store, checked through both the web and MCP entry points. Its deletion behaviour follows whatever [#256](https://github.com/Mosaic-Labs-Dev/vanilla/issues/256) decides; this check waits for that decision.

Until the checks pass, the JSON files and their current readers stay usable.

## Alternatives considered

- **Treat the current checklists as enough.** Leaves the two gaps above unproven.
- **Keep remote sync and the whole-record API in this phase.** Contradicts ADR-0068 and ADR-0069; they would have to be revisited first.

## Consequences

- #149 and #11 need the tests above before they close; #9's text should be rescoped by its owner to the remaining local-store item.
- Check 3 cannot finish before #256 is decided.
- **Rollback:** mark this ADR Rejected and record the preferred criteria on #304. No code, data, CI or epic text is changed by this ADR; never roll back a database to change acceptance criteria.

## Sources

Design judgement, no outside source. Evidence is the linked issues, the [#304 review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/304#issuecomment-7758783287), ADR-0047, ADR-0048, ADR-0068 and ADR-0069.
