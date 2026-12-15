# ADR-0067: In chat, use the chat's model; with an API key, the student picks a quality and cost tier

- **Status:** Accepted (the default tier is Proposed: [C66](../parameters.md#c66))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C64](../parameters.md#c64), [C65](../parameters.md#c65), [C66](../parameters.md#c66)

## Context

The LLM work runs on the student's own model or API key ([ADR-0016](0016-extraction-on-students-own-model.md)). Inside Claude or ChatGPT, the student has already chosen a model for the chat. With an API key, in the standalone app or on a self-hosted server ([ADR-0062](0062-local-by-default-hosted-option.md)), we choose the model, and stronger models cost the student more.

## Decision

- **Inside Claude or ChatGPT,** the tutor uses **whatever model the chat is on**. There is no picker.
- **With an API key,** onboarding asks the student to pick a **quality and cost tier**, labelled "higher quality, higher cost":
  - **Budget**
  - **Standard** (proposed default, [C66](../parameters.md#c66))
  - **Best**
- Each tier shows an **estimated cost per course** (extraction) and **per hour of study** ([C65](../parameters.md#c65)).
- The choice can be **changed later in settings**, and **different steps may use different tiers** (for example, extraction on Best and question writing on Standard).
- **Provider-agnostic:** each tier maps to a model per provider ([C64](../parameters.md#c64)). At the time of writing, Standard for OpenAI is `gpt-6.2-sol`.

This adds a step to onboarding, which V judged worth it. It sits next to the "how rich should your lessons be?" question ([ADR-0033](0033-onboarding-lesson-richness.md)), which also affects cost.

## Alternatives considered

- **One fixed model for everyone:** simplest, but either too expensive for some students or too weak for others.
- **Show raw model names:** precise, but students can't compare models they don't know. Tiers with a price are easier to choose between.
- **Pick the model automatically from a budget:** fewer choices, but students can't see the quality trade-off.

## Consequences

- The tier-to-model table goes stale as providers release models and change prices. It lives in the tunables file ([ADR-0047](0047-tunables-file-and-mcp-tool.md)) so it can be updated without code changes.
- Cost estimates need token counts per course and per hour of study, which are guesses until we measure them in testing.
- Weaker models may extract worse maps, so code validation ([ADR-0009](0009-map-prerequisite-web.md)) matters more on Budget.

## Sources

- OpenAI API pricing (lists `gpt-6.2-sol`): https://developers.openai.com/api/docs/pricing
- Anthropic API pricing: https://platform.claude.com/docs/en/about-claude/pricing
- The tiers, labels and default: team judgement, no source.
