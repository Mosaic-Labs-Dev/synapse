# Design mockups and notes

How the app is intended to look and behave. These are working drafts, not accepted decisions: where they differ from an accepted [decision record](../decisions/README.md), the record applies. Nothing here sets a value; values live in the [parameter register](../parameters.md).

| Page | What it covers |
|---|---|
| [Onboarding](onboarding.md) | First-run screens and the walkthrough shown while course material is processed |
| [Study screens](study-screens.md) | Question screens and telling the tutor what to change |
| [Testing and teaching formats](formats.md) | The kinds of question and lesson the app should offer |
| [Accessibility](accessibility.md) | The WCAG 2.2 AA target, what CI checks and the manual checklist |

The mockups use the new name, **Vanilla**. Code, package names and the other docs still say "Synapse" until the rename lands.

## Visual direction

![The Vanilla logo: a "V" drawn as a black ink drop and a grainy brush stroke, above the name](images/logo.jpg)

The direction is black ink shapes and soft, grainy gradients on off-white paper.
See the [light theme preview](../../packages/ui/README.md#light-theme) for the sampled colours, grain and type roles.

Most of the screen mockups share these elements:

- A paper texture background with a thin, hand-drawn style frame.
- Black and grey only.
- A single serif for headings, prompts and controls. [#592](https://github.com/Mosaic-Labs-Dev/vanilla/issues/592) proposes Latin Modern Roman across both roles in [A24](../parameters.md#a24). Maths keeps its own layout and symbol coverage.
- On every screen after the welcome, the logo in the top-left corner, which opens everything else.
