// Shared question screen (#119, ADR-0064): one question on the paper, one way
// to respond, and two quiet controls. Both apps render the same fragment.
//
// The screen receives only what a student may see. It has no answer key, so
// Skip and Explain cannot reveal one (ADR-0014): they only tell the host what
// was asked for. The answer box, dictation and photo (#180) are a separate
// component that app screens mount into the response slot; the chat widget
// leaves the slot out because the student answers in the chat box. Marking
// is not done here (ADR-0074).

import { AnswerTimer } from "@vanilla/core/answer-time";
import { mathsParts } from "./maths.js";
import { escape } from "./states.js";

export interface QuestionImage {
  src: string;
  /** Says what the figure shows without giving the answer away. Required. */
  alt: string;
}

export interface QuestionScreenView {
  /** Identifies the question. The same id on a later render keeps its timer running. */
  id: string;
  /** Plain prose. Maths opts in with \\( \\) or \\[ \\] delimiters. */
  prompt: string;
  image?: QuestionImage;
  /** Options of a multiple-choice question, in display order. */
  choices?: string[];
  /** Leave the slot out in chat, where the student answers in the chat box. */
  responseSlot?: boolean;
  /** Which quiet controls to show. Both default to shown. */
  controls?: { skip?: boolean; explain?: boolean };
}

export const questionScreenCss = `
  .vanilla-qs { font-family: var(--font-interface); color: var(--ink); overflow-wrap: anywhere }
  .vanilla-qs-prompt { white-space: pre-wrap; font-size: 1.25rem; line-height: 1.5 }
  .vanilla-qs-figure { margin-inline: 0 }
  .vanilla-qs-figure img { max-inline-size: 100%; block-size: auto }
  .vanilla-qs fieldset { border: 0; padding: 0; margin: 1rem 0 }
  .vanilla-qs-choice { display: block; padding: .5rem 0 }
  .vanilla-qs-controls { display: flex; gap: 1rem; margin-block-start: 1rem }
  .vanilla-qs-controls button { background: none; border: 0; color: var(--ink-muted); font: inherit; text-decoration: underline; cursor: pointer }
`;

/** Only inline raster data or a path on this host. No other URL leaves the machine (ADR-0068). */
function safeSrc(src: string): boolean {
  return (
    /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(src) || /^\/(?!\/)/.test(src)
  );
}

export function prose(text: string): string {
  const parts = mathsParts(text);
  if (!parts) return escape(text);
  return parts.map((part) => (typeof part === "string" ? escape(part) : part.maths)).join("");
}

function figure(image: QuestionImage): string {
  if (!safeSrc(image.src) || !image.alt.trim()) {
    return `<p class="vanilla-qs-figure">Figure unavailable.</p>`;
  }
  return `<figure class="vanilla-qs-figure"><img src="${escape(image.src)}" alt="${escape(image.alt)}"></figure>`;
}

/** Plain text for text-only clients. */
export function questionScreenText(view: QuestionScreenView): string {
  const choices = (view.choices ?? []).map((c, i) => `\n${String.fromCharCode(65 + i)}. ${c}`);
  return view.prompt + choices.join("");
}

export function questionScreenHtml(view: QuestionScreenView): string {
  const promptId = "vanilla-qs-prompt";
  const choices = view.choices?.length
    ? `<fieldset aria-labelledby="${promptId}">${view.choices
        .map(
          (choice, i) =>
            `<label class="vanilla-qs-choice"><input type="radio" name="vanilla-qs-choice" value="${i}"> ${prose(choice)}</label>`,
        )
        .join("")}</fieldset><button type="button" data-action="submit" disabled>Answer</button>`
    : "";
  const controls = [
    view.controls?.skip === false ? "" : `<button type="button" data-action="skip">Skip</button>`,
    view.controls?.explain === false
      ? ""
      : `<button type="button" data-action="explain">Explain</button>`,
  ].join("");
  return `<section class="vanilla-qs" aria-labelledby="${promptId}">
    <div class="vanilla-qs-prompt" id="${promptId}" tabindex="-1">${prose(view.prompt)}</div>
    ${view.image ? figure(view.image) : ""}
    ${choices}
    ${view.responseSlot === false ? "" : `<div data-slot="response"></div>`}
    ${controls ? `<div class="vanilla-qs-controls">${controls}</div>` : ""}
    <p role="status" data-slot="status"></p>
  </section>`;
}

// Minimal DOM shapes, so the package also compiles for hosts without the DOM library.
interface El {
  innerHTML: string;
  disabled: boolean;
  checked: boolean;
  name: string;
  value: string;
  closest(selector: string): El | null;
  getAttribute(name: string): string | null;
  querySelector(selector: string): El | null;
  append(node: unknown): void;
  toggleAttribute(name: string, force: boolean): void;
  addEventListener(type: string, listener: (event: { target: unknown }) => void): void;
  removeEventListener(type: string, listener: (event: { target: unknown }) => void): void;
}

export interface Submission {
  /** The chosen option index for choices, or the text the answer component sent. */
  response: number | string;
  /** Milliseconds from first display to submission (#144). */
  responseTimeMs: number | null;
  /** A photo of working from the answer component. Stays in the host; the screen never reads it. */
  photo?: unknown;
}

/** What the screen needs from the answer component (`mountAnswerInput` in `study.mjs`). */
export interface AnswerComponent {
  /** The element to keep in the response slot across re-renders. */
  area: unknown;
  focus(): void;
  destroy(): void;
}

/** What the answer component sends when the student submits. */
export interface AnswerInputSubmission {
  text: string;
  photo: unknown;
}

export interface QuestionScreenOptions {
  onSubmit(submission: Submission): void;
  /** Asks for the question to be skipped. Nothing is revealed by the screen. */
  onSkip?(): void;
  /** Asks for an explanation of the question. The host must not reveal the answer before an attempt. */
  onExplain?(): void;
  /**
   * Mounts the answer component (text, dictation, photo) into the response
   * slot. Leave it out in chat. The screen times the answer and keeps the
   * component, with its text and photo, across re-renders of the same question.
   */
  mountAnswer?(slot: El, onSubmit: (answer: AnswerInputSubmission) => void): AnswerComponent;
  /** Timer clock, for tests. */
  clock?: () => number;
}

export interface QuestionScreen {
  /** Render again. The timer restarts only when the question id changes. */
  show(view: QuestionScreenView): void;
  /** Send a response from the answer component. Repeats reuse the first timing. */
  submit(response: number | string): void;
  /** The element the answer component mounts into, if the slot is present. */
  responseSlot(): El | null;
  destroy(): void;
}

export function mountQuestionScreen(
  root: El,
  initial: QuestionScreenView,
  options: QuestionScreenOptions,
): QuestionScreen {
  let view = initial;
  let timer = new AnswerTimer(options.clock);
  let sent: Submission | undefined;
  let chosen: number | undefined;
  let answer: AnswerComponent | undefined;

  function mountAnswer() {
    const slot = root.querySelector('[data-slot="response"]');
    if (!slot || !options.mountAnswer) return;
    if (answer) slot.append(answer.area);
    else
      answer = options.mountAnswer(slot, ({ text, photo }) =>
        send(text, photo === null ? undefined : photo),
      );
  }

  function render() {
    // The old markup is replaced, but the answer component's element is reused.
    root.innerHTML = questionScreenHtml(view);
    mountAnswer();
    const submit = root.querySelector('[data-action="submit"]');
    if (chosen !== undefined) {
      root.querySelector(`input[value="${chosen}"]`)?.toggleAttribute("checked", true);
      if (submit) submit.disabled = false;
    }
    // Start on the first display only; a re-render of the same question keeps it.
    timer.start();
  }

  function send(response: number | string, photo?: unknown) {
    // A repeat after a lost reply keeps its original timing.
    sent ??= { response, responseTimeMs: timer.elapsedMs() };
    options.onSubmit({ ...sent, response, ...(photo === undefined ? {} : { photo }) });
  }

  const onClick = (event: { target: unknown }) => {
    const action = (event.target as El | null)
      ?.closest("[data-action]")
      ?.getAttribute("data-action");
    if (action === "skip") options.onSkip?.();
    else if (action === "explain") options.onExplain?.();
    else if (action === "submit" && chosen !== undefined) send(chosen);
  };
  const onChange = (event: { target: unknown }) => {
    const input = event.target as El;
    if (input.name !== "vanilla-qs-choice") return;
    chosen = Number(input.value);
    root.querySelector('[data-action="submit"]')!.disabled = false;
  };
  root.addEventListener("click", onClick);
  root.addEventListener("change", onChange);
  render();

  return {
    show(next) {
      if (next.id !== view.id) {
        timer = new AnswerTimer(options.clock);
        answer?.destroy();
        answer = undefined;
        sent = undefined;
        chosen = undefined;
      }
      view = next;
      render();
    },
    submit: send,
    responseSlot: () => root.querySelector('[data-slot="response"]'),
    destroy() {
      root.removeEventListener("click", onClick);
      root.removeEventListener("change", onChange);
      answer?.destroy();
      answer = undefined;
      root.innerHTML = "";
    },
  };
}
