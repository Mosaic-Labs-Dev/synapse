// Shared first-open screen (#122, ADR-0033, ADR-0045, ADR-0064): an optional
// exam date and how rich lessons should be. Both apps render the same
// fragment and the host saves the answers through the core store
// (`saveFirstOpen`); this screen stores nothing and marks nothing.
//
// Nothing is preselected, so a skipped choice stays distinguishable from an
// explicit one (ADR-0109). Skipping, or leaving a field empty, is always allowed.
// The fragment has no place of its own in the first-run flow: mount it anywhere.

import { escape } from "./states.js";

export type RichnessChoice = "quick" | "visual" | "full";

/** Wording is provisional (ADR-0033). */
export const richnessOptions: readonly { value: RichnessChoice; label: string; detail: string }[] =
  [
    { value: "quick", label: "Quick", detail: "Text and questions. Your AI plan lasts longest." },
    { value: "visual", label: "Visual", detail: "Adds diagrams and interactive demos." },
    {
      value: "full",
      label: "Full",
      detail: "Adds animated video explainers. Uses your plan's limits faster.",
    },
  ];

export interface FirstOpenView {
  /** A choice already saved, shown selected so it is kept and editable. */
  richness?: RichnessChoice;
  /** A date already saved (YYYY-MM-DD). */
  examDate?: string;
}

export interface FirstOpenAnswersView {
  examDate?: string;
  richness?: RichnessChoice;
}

export const firstOpenScreenCss = `
  .vanilla-fo { font-family: var(--font-interface); color: var(--ink) }
  .vanilla-fo fieldset { border: 0; padding: 0; margin: 1rem 0 }
  .vanilla-fo-option { display: block; padding: .5rem 0 }
  .vanilla-fo-detail { display: block; color: var(--ink-muted) }
  .vanilla-fo-actions { display: flex; gap: 1rem; margin-block-start: 1rem }
`;

const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);

/** Plain text for text-only clients. */
export function firstOpenScreenText(): string {
  return [
    "Optional: when is your exam? Give a date as YYYY-MM-DD, or skip it.",
    "How rich should your lessons be?",
    ...richnessOptions.map((o) => `${o.label}: ${o.detail}`),
    "Skip to use Quick. You can change this later.",
  ].join("\n");
}

export function firstOpenScreenHtml(view: FirstOpenView = {}): string {
  const options = richnessOptions
    .map(
      (o) =>
        `<label class="vanilla-fo-option"><input type="radio" name="vanilla-fo-richness" value="${o.value}"${
          view.richness === o.value ? " checked" : ""
        } aria-describedby="vanilla-fo-${o.value}"> ${o.label}<span class="vanilla-fo-detail" id="vanilla-fo-${o.value}">${escape(o.detail)}</span></label>`,
    )
    .join("");
  return `<section class="vanilla-fo" aria-labelledby="vanilla-fo-title">
    <h2 id="vanilla-fo-title" tabindex="-1">Set up your study</h2>
    <p><label for="vanilla-fo-date">Exam date (optional)</label>
      <input id="vanilla-fo-date" type="date" name="examDate" value="${escape(view.examDate ?? "")}" aria-describedby="vanilla-fo-date-help"></p>
    <p id="vanilla-fo-date-help" class="vanilla-fo-detail">Leave it empty if you don't know yet. You can add it later.</p>
    <fieldset><legend>How rich should your lessons be?</legend>${options}</fieldset>
    <p class="vanilla-fo-detail">Skipping uses Quick. You can change this later.</p>
    <div class="vanilla-fo-actions">
      <button type="button" data-action="continue">Continue</button>
      <button type="button" data-action="skip">Skip</button>
    </div>
    <p role="alert" data-slot="error"></p>
  </section>`;
}

// Minimal DOM shapes, so the package also compiles for hosts without the DOM library.
interface El {
  innerHTML: string;
  textContent: string | null;
  value: string;
  closest(selector: string): El | null;
  getAttribute(name: string): string | null;
  querySelector(selector: string): El | null;
  addEventListener(type: string, listener: (event: { target: unknown }) => void): void;
  removeEventListener(type: string, listener: (event: { target: unknown }) => void): void;
}

export interface FirstOpenOptions {
  /** The answers given; a field left empty is absent. Not called for an invalid date. */
  onSubmit(answers: FirstOpenAnswersView): void;
  /** Skip both questions. The host applies the fallbacks. */
  onSkip(): void;
}

export interface FirstOpenScreen {
  destroy(): void;
}

export function mountFirstOpenScreen(
  root: El,
  view: FirstOpenView,
  options: FirstOpenOptions,
): FirstOpenScreen {
  root.innerHTML = firstOpenScreenHtml(view);
  const onClick = (event: { target: unknown }) => {
    const action = (event.target as El | null)
      ?.closest("[data-action]")
      ?.getAttribute("data-action");
    if (action === "skip") return options.onSkip();
    if (action !== "continue") return;
    const date = root.querySelector("#vanilla-fo-date")!.value.trim();
    const error = root.querySelector('[data-slot="error"]')!;
    if (date && !isDate(date)) {
      error.textContent = "Enter the exam date as a real date, or leave it empty.";
      return;
    }
    error.textContent = "";
    const picked = root.querySelector('input[name="vanilla-fo-richness"]:checked')?.value;
    const richness = richnessOptions.find((o) => o.value === picked)?.value;
    options.onSubmit({ ...(date ? { examDate: date } : {}), ...(richness ? { richness } : {}) });
  };
  root.addEventListener("click", onClick);
  return {
    destroy() {
      root.removeEventListener("click", onClick);
      root.innerHTML = "";
    },
  };
}
