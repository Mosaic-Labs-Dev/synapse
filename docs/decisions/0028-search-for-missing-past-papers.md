# ADR-0028: Search for missing past papers, with safeguards

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C24](../parameters.md#c24)

## Context

Past papers are the strongest source of item weights ([ADR-0021](0021-item-weight-sources-year-aware.md)), and many students won't upload them. The student's chat model can search the web, as for a missing syllabus ([ADR-0023](0023-find-missing-syllabus-online.md)). The risk is finding the wrong thing, for example a paper from another exam board or an old syllabus.

## Decision (proposed)

When past papers are missing, search for them, with these safeguards:

1. **Official sources only** (the university, the exam board).
2. **An automatic fit check:** the paper's questions must match items in the student's map well enough ([C24](../parameters.md#c24)).
3. **The student confirms** it is the right course, paper and year.
4. Material from **other exam boards or courses** is used only for **practice questions**. It never affects item weights.
5. **Link to papers rather than re-hosting them.**

## Alternatives considered

- **Don't search:** students without papers get weaker weights.
- **Search any source:** more material, but a high risk of wrong papers setting weights.

## Consequences

- A wrong paper that passes all three checks would mis-weight items. The fit check and confirmation make this unlikely, not impossible.
- Linking keeps us clear of hosting copyrighted papers. Whether we may store extracted questions from them is **unverified** and needs checking.

## Sources

- Team judgement, no source.
