# ADR-0023: Find a missing syllabus online, with the student's confirmation

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The syllabus gates item weights ([ADR-0021](0021-item-weight-sources-year-aware.md)). Many students won't upload one, but most university course syllabi are public, and the student's chat model can search the web.

## Decision

When no syllabus is uploaded:
1. Ask for the university, course, paper and year.
2. The model searches the web for the official page.
3. The student **confirms** it is the right course and year.
4. It is marked **"found online"** so we know where it came from. Once the student has confirmed it, it counts the **same as an uploaded syllabus**.

If nothing is found, fall back to lectures and past papers.

## Alternatives considered

- **Require an upload:** friction, and many students won't do it.
- **Use what the search finds without asking:** risks the wrong course or year.
- **Weight a found syllabus lower even after confirmation:** no reason to, once the student has checked it is the right one.

## Consequences

- Depends on the chat client having web search.
- The student's quick check is what makes it trustworthy, so the confirmation step must show enough (university, course, year) to catch a wrong match.
- Missing past papers can be searched for in a similar way: [ADR-0028](0028-search-for-missing-past-papers.md) (Proposed).

## Sources

- Team judgement, no source.
