// Shared feedback screen (#120, ADR-0064): the mark for each part of a marked
// answer, what was missed and why, and one way to continue. Both apps render
// the same fragment. It marks nothing (ADR-0074): it only shows a result that
// core has already validated against the question.
//
// It leaves out what must not be shown: the marker's confidence (uncalibrated,
// C29), the rubric criteria, and any rating prompt (ADR-0014, ADR-0077). After
// a skip there was no attempt, so it shows nothing about the answer (ADR-0014).
// Right and wrong are said in words and a symbol, never by colour alone.

import type { MarkingResult } from "@vanilla/core";
import { prose } from "./question-screen.js";
import { escape, stateHtml, stateText, type FailureReason } from "./states.js";

/** The part of a rubric the screen needs. Criteria are not read. */
export interface FeedbackPart {
  itemId: string;
  marks: number;
}

export type FeedbackOutcome =
  | { kind: "marked"; result: MarkingResult }
  /** Marking failed or was not possible. Never shown as zero marks (ADR-0084). */
  | { kind: "unmarked"; reason?: FailureReason }
  /** The student skipped: no attempt, so nothing about the answer is shown. */
  | { kind: "skipped" };

export interface FeedbackScreenView {
  question: { rubric: FeedbackPart[] };
  outcome: FeedbackOutcome;
  /** Display names of the items, by item id. A part without one is shown as "Part N". */
  labels?: Record<string, string>;
  /** Decimal places for earned marks (C111). Null or absent shows the exact value. */
  markDecimals?: number | null;
  /** Text of the one primary action. */
  continueLabel?: string;
}

export const feedbackScreenCss = `
  .vanilla-fb { font-family: var(--font-interface); color: var(--ink); overflow-wrap: anywhere }
  .vanilla-fb ol { list-style: none; padding: 0 }
  .vanilla-fb li { padding: .5rem 0; border-block-end: 1px solid var(--ink-muted) }
  .vanilla-fb-marks { font-weight: 600 }
  .vanilla-fb-text { margin: .25rem 0; white-space: pre-wrap }
`;

/** Floating-point noise only (0.1 × 3). Not a design value, so not a tunable. */
const NOISE_DIGITS = 12;

/** Earned marks for one part: the score is a share of the part's marks. */
export function earnedMarks(score: number, marks: number, decimals?: number | null): string {
  const exact = score * marks;
  const value =
    decimals == null ? Number(exact.toPrecision(NOISE_DIGITS)) : Number(exact.toFixed(decimals));
  return String(value);
}

function availableMarks(marks: number): string {
  return String(Number(marks.toPrecision(NOISE_DIGITS)));
}

function verdict(score: number): { symbol: string; word: string } {
  if (score >= 1) return { symbol: "✓", word: "Full marks" };
  if (score > 0) return { symbol: "◐", word: "Partly correct" };
  return { symbol: "✗", word: "No marks" };
}

/** Results are matched to rubric parts by item id, in any order. Null if they do not match. */
function matched(view: FeedbackScreenView, result: MarkingResult) {
  const byId = new Map(result.parts.map((part) => [part.itemId, part]));
  const rows = view.question.rubric.map((part) => ({ part, mark: byId.get(part.itemId) }));
  const complete =
    rows.every((row) => row.mark) &&
    byId.size === rows.length &&
    result.parts.length === rows.length;
  return complete ? rows.map((row) => ({ part: row.part, mark: row.mark! })) : null;
}

const SKIPPED = "You skipped this question.";
const UNMARKED = {
  title: "This answer could not be marked",
  detail: "Your answer was not counted as wrong.",
};

/** Plain text for text-only clients. */
export function feedbackScreenText(view: FeedbackScreenView): string {
  const { outcome } = view;
  if (outcome.kind === "skipped") return SKIPPED;
  const rows = outcome.kind === "marked" ? matched(view, outcome.result) : null;
  if (!rows) {
    return outcome.kind === "unmarked" && outcome.reason
      ? `${UNMARKED.title}. ${UNMARKED.detail} ${stateText({ kind: "error", reason: outcome.reason })}`
      : `${UNMARKED.title}. ${UNMARKED.detail}`;
  }
  return rows
    .map(({ part, mark }, i) => {
      const name = view.labels?.[part.itemId] ?? `Part ${i + 1}`;
      const earned = earnedMarks(mark.score, part.marks, view.markDecimals);
      const lines = [
        `${name}: ${earned} out of ${availableMarks(part.marks)} (${verdict(mark.score).word})`,
        mark.feedback,
      ];
      if (mark.misconception) lines.push(mark.misconception);
      return lines.join("\n");
    })
    .join("\n\n");
}

export function feedbackScreenHtml(view: FeedbackScreenView): string {
  const { outcome } = view;
  const headingId = "vanilla-fb-heading";
  const action = `<button type="button" data-action="continue">${escape(view.continueLabel ?? "Continue")}</button>`;
  const rows = outcome.kind === "marked" ? matched(view, outcome.result) : null;

  let body: string;
  let heading: string;
  if (outcome.kind === "skipped") {
    heading = "Skipped";
    body = `<p>${SKIPPED}</p>`;
  } else if (!rows) {
    heading = UNMARKED.title;
    body =
      `<p role="status">${UNMARKED.detail}</p>` +
      (outcome.kind === "unmarked" && outcome.reason
        ? stateHtml({ kind: "error", reason: outcome.reason })
        : "");
  } else {
    heading = "Your marks";
    body = `<ol>${rows
      .map(({ part, mark }, i) => {
        const name = view.labels?.[part.itemId] ?? `Part ${i + 1}`;
        const earned = earnedMarks(mark.score, part.marks, view.markDecimals);
        const v = verdict(mark.score);
        return `<li data-item="${escape(part.itemId)}">
          <h3>${escape(name)}</h3>
          <p class="vanilla-fb-marks"><span aria-hidden="true">${v.symbol}</span> ${v.word}: ${earned} out of ${availableMarks(part.marks)} marks</p>
          <div class="vanilla-fb-text" data-field="feedback">${prose(mark.feedback)}</div>
          ${mark.misconception ? `<div class="vanilla-fb-text" data-field="misconception">${prose(mark.misconception)}</div>` : ""}
        </li>`;
      })
      .join("")}</ol>`;
  }
  return `<section class="vanilla-fb" aria-labelledby="${headingId}">
    <h2 id="${headingId}" tabindex="-1">${escape(heading)}</h2>
    ${body}
    <div class="vanilla-fb-controls">${action}</div>
  </section>`;
}

interface El {
  innerHTML: string;
  closest(selector: string): El | null;
  getAttribute(name: string): string | null;
  querySelector(selector: string): (El & { focus?(): void }) | null;
  addEventListener(type: string, listener: (event: { target: unknown }) => void): void;
  removeEventListener(type: string, listener: (event: { target: unknown }) => void): void;
}

export interface FeedbackScreenOptions {
  /** Asks the loop for whatever it serves next. The screen never picks it, and never advances alone. */
  onContinue(): void;
}

export interface FeedbackScreen {
  show(view: FeedbackScreenView): void;
  destroy(): void;
}

export function mountFeedbackScreen(
  root: El,
  initial: FeedbackScreenView,
  options: FeedbackScreenOptions,
): FeedbackScreen {
  function render(view: FeedbackScreenView) {
    root.innerHTML = feedbackScreenHtml(view);
    // Move a screen reader to the new result.
    root.querySelector("h2")?.focus?.();
  }
  const onClick = (event: { target: unknown }) => {
    const action = (event.target as El | null)
      ?.closest("[data-action]")
      ?.getAttribute("data-action");
    if (action === "continue") options.onContinue();
  };
  root.addEventListener("click", onClick);
  render(initial);
  return {
    show: render,
    destroy() {
      root.removeEventListener("click", onClick);
      root.innerHTML = "";
    },
  };
}
