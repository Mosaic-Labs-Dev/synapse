# ADR-0063: The official hosted server is free within a per-user cost cap, then charges only what it costs

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** [ADR-0016](0016-extraction-on-students-own-model.md), in part: on the official hosted server we may pay for some LLM work, up to a cap
- **Superseded by:** None
- **Parameters:** [C55](../parameters.md#c55), [C56](../parameters.md#c56), [C57](../parameters.md#c57)

## Context

Synapse runs locally by default, and a hosted server is offered for clients that can't reach a local one, such as claude.ai on the web and mobile, and ChatGPT ([ADR-0062](0062-local-by-default-hosted-option.md)). Running an official hosted server costs money: hosting, rendering videos ([ADR-0032](0032-heavy-formats-prepared-ahead.md)), and any LLM work we pay for. [ADR-0016](0016-extraction-on-students-own-model.md) said we never pay for LLM work. Synapse is open source and not run for profit.

## Decision

- **Free at launch.** The official hosted server is free to use, funded by the project (for example donated credits or API keys; the funding source is not settled).
- **A cost cap per user** ([C55](../parameters.md#c55)) covers everything that user costs us: LLM tokens, video rendering and hosting. The cap is set in money, so it can be judged from how many tokens the user has used.
- **If demand outgrows the funding** ([C57](../parameters.md#c57)), switch to a **small fee** ([C56](../parameters.md#c56)) that **only covers costs**. It is not a profit.
- **Per-user caps need to know who the user is,** so the official hosted server keeps the sign-in from [ADR-0061](0061-student-sign-in.md).
- Local and self-hosted servers have no cap and no fee; their users pay their own costs. How the optional sync server for desktop users is paid for is not settled; it is cheap because it stores learner records only ([ADR-0062](0062-local-by-default-hosted-option.md)).

## Alternatives considered

- **Never pay for anything ([ADR-0016](0016-extraction-on-students-own-model.md) as written):** no running cost, but students on claude.ai or ChatGPT who can't run anything locally would have no way in without paying.
- **Charge from the start:** sustainable, but a barrier before anyone knows whether Synapse helps them.
- **Free with no cap:** one heavy user could use up the whole budget.

## Consequences

- We need cost metering per user: tokens, render time and a share of hosting.
- The fee needs a payment provider and a published breakdown of costs, so users can see it only covers costs.
- In chat, the student's own model still does most LLM work ([ADR-0016](0016-extraction-on-students-own-model.md)), so the cap mainly covers rendering, hosting and any LLM calls the server makes itself.
- Where funding comes from is open. Donated API keys would need terms that allow this use (**unverified**).

## Sources

- Team judgement, no source. The cap, the fee and the threshold for switching are all guesses until we have usage data.
