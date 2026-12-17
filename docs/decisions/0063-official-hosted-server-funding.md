# ADR-0063: The official hosted server is free in v1, with per-user cost caps; payment comes later

- **Status:** Proposed, on hold: deferred until there is demand ([ADR-0068](0068-local-and-self-hosted-only-for-now.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C55](../parameters.md#c55), [C56](../parameters.md#c56), [C57](../parameters.md#c57)

## Context

Vanilla runs locally by default, and we run an official hosted server for clients that can't reach a local one, such as claude.ai on the web and mobile, and ChatGPT ([ADR-0062](0062-local-by-default-hosted-option.md)). Running it costs money: hosting, rendering videos ([ADR-0032](0032-heavy-formats-prepared-ahead.md)), and any LLM work we pay for. Vanilla is open source and not run for profit. How the server is funded is **not fully decided** (issue #47).

## Decision (proposed)

**For v1, settled enough to build:**
- The official hosted server is **free**.
- **Per-user cost caps** ([C55](../parameters.md#c55)) are in place from the start, so one heavy user can't use up the budget. This needs to know who the user is, so the hosted server keeps the sign-in from [ADR-0061](0061-student-sign-in.md).
- **Payment is an extension point,** added later. Metering and caps are built so a fee can be plugged in without reworking them.

**Still open (issue #47):**
- Whether the free allowance includes **LLM tokens** that we pay for. If it does, that changes [ADR-0016](0016-extraction-on-students-own-model.md) ("we never pay for LLM work"), which stands unchanged until this is decided.
- Where the launch funding comes from (for example donated credits or API keys; whether donated keys may be used this way is **unverified**).
- If demand outgrows the funding ([C57](../parameters.md#c57)), whether to switch to a **small fee that only covers costs** ([C56](../parameters.md#c56)).
- Who pays for the optional sync server.

Local and self-hosted servers have no cap and no fee; their users pay their own costs.

## Alternatives considered

- **Charge from the start:** sustainable, but a barrier before anyone knows whether Vanilla helps them.
- **Free with no cap:** one heavy user could use up the whole budget.
- **No official hosted server:** no running cost, but students on claude.ai or ChatGPT would have no way in.

## Consequences

- We need cost metering per user (render time, a share of hosting, and tokens if we pay for any) from v1, even though nobody pays yet.
- A later fee needs a payment provider and a published cost breakdown, so users can see it only covers costs.

## Sources

- Team judgement, no source. The cap, any fee and the switch-over point are guesses until we have usage data.
