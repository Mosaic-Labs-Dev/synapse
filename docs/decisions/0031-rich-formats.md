# ADR-0031: Rich formats beyond plain text

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

If Vanilla only returns LLM text, a student could get the same by chatting with their AI directly. The chat model can also write code, which opens up richer ways to teach.

## Decision

Formats go beyond plain text, to **anything the model can build with code**: interactive HTML diagrams and simulations (for example, drag a demand curve and watch elasticity change), plotted graphs, and animated video explainers (for example with Manim).

**A video must lead straight into a question.** It never ends the turn on its own.

## Alternatives considered

- **Text and questions only:** cheapest, but adds little over plain chat.

## Consequences

- Each format needs a generator, and heavier ones need rendering ([ADR-0032](0032-heavy-formats-prepared-ahead.md)).
- Which formats to use first is [ADR-0034](0034-widgets-before-video.md) (Proposed).

## Sources

- Chi & Wylie (2014). The ICAP framework: linking cognitive engagement to active learning outcomes. *Educational Psychologist*, 49(4), 219–243. https://doi.org/10.1080/00461520.2014.965823 (interactive > constructive > active > passive engagement) (videos are passive; following with a question makes the student produce something)
- Manim Community: https://www.manim.community/
