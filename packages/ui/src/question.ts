import { escape } from "./states.js";

export function questionProgress(answered: number): string {
  return `Questions answered: ${answered}`;
}

export const questionCss = `
  .synapse-question { font-family: var(--font-interface); color: var(--ink); overflow-wrap: anywhere }
  .synapse-question h2 { font-family: var(--font-heading) }
  .synapse-question footer { color: var(--ink-muted) }
  .synapse-question blockquote { white-space: pre-wrap; color: var(--ink-soft) }
`;

/** Only learner-facing fields belong on this screen. */
export function questionHtml(view: {
  topic: string;
  instruction: string;
  markedQuestion?: string;
}): string {
  return `<section class="synapse-question">
    <h2>${escape(view.topic)}</h2>
    <p>${escape(view.instruction)}</p>
    ${view.markedQuestion ? `<details><summary>Last marked question</summary><blockquote>${escape(view.markedQuestion)}</blockquote></details>` : ""}
    <footer role="status"></footer>
  </section>`;
}
