# ADR-0047: Tunables live in one file, adjustable through an MCP tool

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The [parameter register](../parameters.md) lists dozens of values, many of them guesses that testing will change ([ADR-0029](0029-iterate-from-thin-loop.md)). If they are scattered through code, changing one means finding and editing code.

## Decision

- All tunable values live in **one file** that is easy to read and edit.
- They are exposed through an **MCP tool call**, so they can be read and changed from the chat.

How changes are kept safe is [ADR-0048](0048-tunables-guardrails.md) (Proposed).

## Alternatives considered

- **Constants in code:** hard to find, and every change is a code change.
- **Environment variables:** easy to set, but no types, ranges or descriptions, and invisible to the chat.

## Consequences

- Code must read values from the file, never hard-code them.
- The file and the register can drift apart unless kept in sync ([ADR-0048](0048-tunables-guardrails.md)).

## Sources

- Team judgement, no source.
