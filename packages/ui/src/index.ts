export { stateHtml, stateText, type FailureReason, type ScreenState } from "./states.js";
export * from "./question.js";
export * from "./lesson.js";

export interface StatusCounts {
  items: number;
  edges: number;
  queuedQuestions: number;
  tunables: number;
}

function count(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? "" : "s"}`;
}

/** Plain text for the development page and text-only chat clients. */
export function statusSummary({ items, edges, queuedQuestions, tunables }: StatusCounts): string {
  return (
    `The map has ${count(items, "item")} and ${count(edges, "link")}. ` +
    `The queue holds ${count(queuedQuestions, "question")}. ` +
    `The server has ${count(tunables, "tunable")}.`
  );
}

export * from "./feedback-screen.js";
export * from "./question-screen.js";
export * from "./first-open-screen.js";
export * from "./settings-screen.js";
