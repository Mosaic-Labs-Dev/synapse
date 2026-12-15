# ADR-0023: Find a missing syllabus online, with the student's confirmation

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C22](../parameters.md#c22)

## Context

The syllabus gates item weights ([ADR-0021](0021-item-weight-sources-year-aware.md)). Many students won't upload one, but most university course syllabi are public, and the student's chat model can search the web.

## Decision

When no syllabus is uploaded:
1. Ask for the university, course, paper and year.
2. The model searches the web for the official page.
3. The student **confirms** it is the right course and year.
4. It is marked **"found online"** and weighted lower than an uploaded syllabus ([C22](../parameters.md#c22)).

If nothing is found, fall back to lectures and past papers.

## Alternatives considered

- **Require an upload:** friction, and many students won't do it.
- **Use what the search finds without asking:** risks the wrong course or year.

## Consequences

- Depends on the chat client having web search.

## Sources

- Team judgement, no source.
