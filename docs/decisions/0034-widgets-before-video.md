# ADR-0034: Interactive widgets first, then video

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0031](0031-rich-formats.md) allows many rich formats. They differ a lot in cost and in how active they are.

## Decision (proposed)

Build **interactive HTML widgets** first (diagrams, simulations with sliders, graphs), then **Manim video**.

- Widgets are cheap, render right inside the MCP app, and make the student do something.
- Manim needs a rendering environment, is slow and heavy on usage, and its support across chat clients is unclear.

## Alternatives considered

- **Video first:** more impressive in a demo, but passive and expensive.

## Consequences

- Video comes later, behind the background rendering pipeline ([ADR-0032](0032-heavy-formats-prepared-ahead.md)).

## Sources

- Chi & Wylie (2014). The ICAP framework: linking cognitive engagement to active learning outcomes. *Educational Psychologist*, 49(4), 219–243. https://doi.org/10.1080/00461520.2014.965823 (interactive > constructive > active > passive engagement)
- Model Context Protocol specification: https://modelcontextprotocol.io/specification
