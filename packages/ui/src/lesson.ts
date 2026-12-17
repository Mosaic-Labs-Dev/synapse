// Shared lesson screen (#181, ADR-0064): a short text lesson, or a worked
// example shown step by step. Both apps render the same fragment.
//
// The screen decides nothing about fading. Which steps are hidden is an input,
// set by whoever chose the example (#99, #403). A hidden step's text is never
// written into the page: the student fills it in, and the host reveals the step
// when asked (`data-action="reveal-step"`).

import { escape } from "./states.js";

/** One step of a worked example, as the screen receives it. */
export type WorkedStep =
  /** A step shown in full. */
  | { kind: "shown"; text: string }
  /** A step the student fills in. Its text stays with the host until revealed. */
  | { kind: "faded"; hint?: string };

export type LessonView =
  | { kind: "text"; topic: string; text: string }
  | { kind: "worked-example"; topic: string; problem: string; steps: WorkedStep[] };

export const lessonCss = `
  .vanilla-lesson { font-family: var(--font-interface); color: var(--ink); overflow-wrap: anywhere }
  .vanilla-lesson h2 { font-family: var(--font-heading) }
  .vanilla-lesson-text p, .vanilla-lesson-problem, .vanilla-step-text { white-space: pre-wrap }
  .vanilla-step-faded textarea { inline-size: 100%; font: inherit }
  .vanilla-step-hint { color: var(--ink-muted) }
`;

/** Blank lines separate paragraphs; single line breaks stay inside one. */
function paragraphs(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((p) => p.trim())
    .filter((p) => p !== "")
    .map((p) => `<p>${escape(p)}</p>`)
    .join("");
}

function stepHtml(step: WorkedStep, index: number): string {
  const n = index + 1;
  if (step.kind === "shown") {
    return `<li class="vanilla-step vanilla-step-shown"><p class="vanilla-step-text">${escape(step.text)}</p></li>`;
  }
  const id = `vanilla-step-${n}`;
  const hint = step.hint?.trim()
    ? `<p class="vanilla-step-hint" id="${id}-hint">${escape(step.hint.trim())}</p>`
    : "";
  const describedBy = hint ? ` aria-describedby="${id}-hint"` : "";
  return `<li class="vanilla-step vanilla-step-faded">
      <label for="${id}">Your step ${n}</label>${hint}
      <textarea id="${id}" name="step-${n}" rows="2" data-step="${n}"${describedBy}></textarea>
      <button type="button" data-action="reveal-step" data-step="${n}">Show step ${n}</button>
    </li>`;
}

/** An HTML fragment for element content. Only learner-facing fields belong here. */
export function lessonHtml(view: LessonView): string {
  if (view.kind === "text") {
    return `<article class="vanilla-lesson vanilla-lesson-text">
    <h2>${escape(view.topic)}</h2>
    ${paragraphs(view.text)}
  </article>`;
  }
  if (view.steps.length === 0) throw new Error("A worked example needs at least one step");
  return `<article class="vanilla-lesson vanilla-lesson-worked">
    <h2>${escape(view.topic)}</h2>
    <p class="vanilla-lesson-problem">${escape(view.problem)}</p>
    <ol class="vanilla-steps">${view.steps.map(stepHtml).join("")}</ol>
  </article>`;
}

/** Plain text, for text-only chat clients. Faded steps show as blanks to fill in. */
export function lessonText(view: LessonView): string {
  if (view.kind === "text") return `${view.topic}\n\n${view.text.trim()}`;
  const steps = view.steps.map((step, i) =>
    step.kind === "shown"
      ? `${i + 1}. ${step.text}`
      : `${i + 1}. [Your step${step.hint?.trim() ? `: ${step.hint.trim()}` : ""}]`,
  );
  return [view.topic, "", view.problem, "", ...steps].join("\n");
}
