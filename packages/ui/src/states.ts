// Shared empty, working and error states (#182), for the standalone app and
// the MCP widget alike (ADR-0064). Each state renders as plain text for
// text-only chat clients and as a small accessible HTML fragment that takes
// its look from the host's tokens. Nothing here animates, so the states are
// the same with reduced motion.

/** Why something failed. Only these fixed messages are shown, never a raw error. */
export type FailureReason = "model" | "storage" | "files" | "connection";

export type ScreenState =
  /** No course yet: point the student to the upload. */
  | { kind: "empty" }
  /** Work in progress, such as "Reading your lecture notes". */
  | { kind: "working"; step: string }
  /** A failure, with an optional retry button label. */
  | { kind: "error"; reason: FailureReason; retry?: string };

const EMPTY = {
  title: "No course yet",
  detail: "Add your lecture notes and past papers to build your course.",
};

// Provider and storage errors can echo request details, including a key.
// Show a fixed message that tells the student what to check instead.
const FAILURES: Record<FailureReason, { title: string; detail: string }> = {
  model: {
    title: "The model did not answer",
    detail: "Check your API key and model in settings, then try again.",
  },
  storage: {
    title: "Your study data could not be saved",
    detail: "Check that the data folder exists and has free space, then try again.",
  },
  files: {
    title: "These files could not be read",
    detail: "Choose text-based PDFs or plain text files, then try again.",
  },
  connection: {
    title: "The connection was lost",
    detail: "Your work so far is kept. Try again when you are back online.",
  },
};

function parts(state: ScreenState): { title: string; detail?: string } {
  if (state.kind === "empty") return EMPTY;
  if (state.kind === "working") return { title: state.step };
  return FAILURES[state.reason];
}

/** Plain text, for text-only chat clients and logs. */
export function stateText(state: ScreenState): string {
  const { title, detail } = parts(state);
  if (state.kind === "working") return `${title}…`;
  return detail ? `${title}. ${detail}` : `${title}.`;
}

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * An HTML fragment for element content. Working states are announced politely
 * (`role="status"`), errors at once (`role="alert"`). A retry button carries
 * `data-action="retry"` for the host to handle.
 */
export function stateHtml(state: ScreenState): string {
  const { title, detail } = parts(state);
  const role =
    state.kind === "error" ? ' role="alert"' : state.kind === "working" ? ' role="status"' : "";
  const busy = state.kind === "working" ? ' aria-busy="true"' : "";
  const body = [
    `<p class="synapse-state-title">${escape(title)}${state.kind === "working" ? "…" : ""}</p>`,
    detail ? `<p class="synapse-state-detail">${escape(detail)}</p>` : "",
    state.kind === "error" && state.retry
      ? `<button type="button" data-action="retry">${escape(state.retry)}</button>`
      : "",
  ].join("");
  return `<div class="synapse-state synapse-state-${state.kind}"${role}${busy}>${body}</div>`;
}
