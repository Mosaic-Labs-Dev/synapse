# ADR-0048: Guardrails for changing tunables

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Tunables can be changed through an MCP tool ([ADR-0047](0047-tunables-file-and-mcp-tool.md)). Some are learned per student (group B in the [register](../parameters.md)), and the AI in the chat could propose changes on its own.

## Decision (proposed)

- **Two levels.** The file holds **global defaults** and changes only through PRs. **Per-student overrides** are set through the tool and stored in the student's learner record.
- **Every tunable is described.** Each has an **ID matching `docs/parameters.md`**, a type, an allowed range and a description. The tool validates every change against these.
- **Learned values are never silently overwritten.** A manual override is flagged as such and can be reset to the learned value.
- **Changes are logged.** A change the AI proposes needs the **student's confirmation** before it applies.

**Suggestion:** generate the register and the tunables file from **one source**, so they can't drift apart.

## Alternatives considered

- **Free editing through the tool:** fast, but an AI or a typo could set a nonsense value with no trace.
- **Global file only:** no way to tune for one student.

## Consequences

- The register's IDs become part of the code's interface, so they must stay stable (already the rule: IDs are never reused).

## Sources

- Team judgement, no source.
