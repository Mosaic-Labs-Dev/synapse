/* eslint-disable @typescript-eslint/no-explicit-any */
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import {
  earnedMarks,
  feedbackScreenHtml,
  feedbackScreenText,
  mountFeedbackScreen,
  type FeedbackScreenView,
} from "@vanilla/ui";

const rubric = [
  { itemId: "a", marks: 3, criteria: "SECRET CRITERION a" },
  { itemId: "b", marks: 2, criteria: "SECRET CRITERION b" },
];
const mark = (itemId: string, score: number, extra = {}) => ({
  itemId,
  score,
  markingConfidence: 0.77,
  feedback: `fb ${itemId}`,
  ...extra,
});
const marked = (parts: any[]): FeedbackScreenView => ({
  question: { rubric },
  outcome: { kind: "marked", result: { parts } },
  labels: { a: "Derivatives", b: "Limits" },
});

function mount(view: FeedbackScreenView) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><head><title>F</title></head><body><main></main></body></html>`,
    { runScripts: "outside-only" },
  );
  const window = dom.window as any;
  const root = window.document.querySelector("main");
  const onContinue = vi.fn();
  const screen = mountFeedbackScreen(root, view, { onContinue });
  return { window, root, screen, onContinue };
}

describe("feedback screen", () => {
  it("matches parts by item id in any order, with earned marks out of available", () => {
    const html = feedbackScreenHtml(marked([mark("b", 0.5), mark("a", 1)]));
    expect(html.indexOf("Derivatives")).toBeLessThan(html.indexOf("Limits"));
    expect(html).toContain("Full marks: 3 out of 3 marks");
    expect(html).toContain("Partly correct: 1 out of 2 marks");
    expect(html).toContain("fb a");
  });

  it("shows misconceptions when present and never confidence or criteria", () => {
    const html = feedbackScreenHtml(
      marked([mark("a", 0, { misconception: "Mixed up x and y" }), mark("b", 1)]),
    );
    expect(html).toContain("Mixed up x and y");
    expect(html).toContain("No marks: 0 out of 3");
    expect(html).not.toContain("0.77");
    expect(html).not.toContain("SECRET");
    expect(html).not.toMatch(/confiden|rate|grade/i);
  });

  it("does not truncate long feedback, and escapes it and renders maths", () => {
    const long = "word ".repeat(2000);
    const html = feedbackScreenHtml(
      marked([mark("a", 1, { feedback: `<b>x</b> ${long} \\(x^2\\)` }), mark("b", 1)]),
    );
    expect(html).toContain(long);
    expect(html).toContain("&#60;b&#62;");
    expect(html).toContain("vanilla-maths");
  });

  it("falls back to Part N without a label", () => {
    const view = { ...marked([mark("a", 1), mark("b", 1)]), labels: undefined };
    expect(feedbackScreenHtml(view)).toContain("Part 2");
  });

  it("removes float noise, and rounds only when a rule is set (C111)", () => {
    expect(earnedMarks(0.1, 3)).toBe("0.3");
    expect(earnedMarks(1 / 3, 2)).toBe("0.666666666667");
    expect(earnedMarks(1 / 3, 2, 1)).toBe("0.7");
    expect(earnedMarks(0, 3, 0)).toBe("0");
  });

  it("shows an unmarked state, never zero marks, when marking failed", () => {
    const view: FeedbackScreenView = {
      question: { rubric },
      outcome: { kind: "unmarked", reason: "model" },
    };
    const html = feedbackScreenHtml(view);
    expect(html).toContain("could not be marked");
    expect(html).toContain("The model did not answer");
    expect(html).not.toMatch(/out of|No marks|0 marks/);
    expect(feedbackScreenText(view)).toContain("not counted as wrong");
  });

  it("treats a result that does not fit the question as unmarked", () => {
    const html = feedbackScreenHtml(marked([mark("a", 1)]));
    expect(html).toContain("could not be marked");
    const extra = feedbackScreenHtml(marked([mark("a", 1), mark("b", 1), mark("z", 1)]));
    expect(extra).toContain("could not be marked");
  });

  it("shows nothing about the answer after a skip", () => {
    const view: FeedbackScreenView = { question: { rubric }, outcome: { kind: "skipped" } };
    const html = feedbackScreenHtml(view);
    expect(html).toContain("You skipped");
    expect(html).not.toMatch(/SECRET|fb |out of|marks/);
    expect(feedbackScreenText(view)).toBe("You skipped this question.");
  });

  it("conveys right and wrong in text and symbol, not colour alone", () => {
    const html = feedbackScreenHtml(marked([mark("a", 1), mark("b", 0)]));
    expect(html).toMatch(/✓<\/span> Full marks/);
    expect(html).toMatch(/✗<\/span> No marks/);
    expect(html).not.toMatch(/style=|color/);
  });

  it("works for a multiple-choice question's single part", () => {
    const view: FeedbackScreenView = {
      question: { rubric: [{ itemId: "m", marks: 1 }] },
      outcome: {
        kind: "marked",
        result: { parts: [mark("m", 0, { misconception: "Added instead of multiplied" })] },
      },
    };
    expect(feedbackScreenText(view)).toBe(
      "Part 1: 0 out of 1 (No marks)\nfb m\nAdded instead of multiplied",
    );
  });

  it("asks for the next step by click or keyboard and never advances alone", () => {
    vi.useFakeTimers();
    const { window, root, onContinue } = mount(marked([mark("a", 1), mark("b", 1)]));
    vi.advanceTimersByTime(10 * 60_000);
    expect(onContinue).not.toHaveBeenCalled();
    const button = root.querySelector('[data-action="continue"]');
    button.focus();
    expect(window.document.activeElement).toBe(button);
    button.click(); // Enter and Space on a button fire click
    expect(onContinue).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("moves focus to the heading and has no axe violations", async () => {
    const { window, root } = mount(marked([mark("a", 1), mark("b", 0)]));
    expect(window.document.activeElement).toBe(root.querySelector("h2"));
    window.eval(axe.source);
    const result = await window.axe.run(window.document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations.map((v: any) => v.id)).toEqual([]);
  });

  it("stops listening after destroy", () => {
    const { root, screen, onContinue } = mount(marked([mark("a", 1), mark("b", 1)]));
    const button = root.querySelector('[data-action="continue"]');
    screen.destroy();
    button.click();
    expect(onContinue).not.toHaveBeenCalled();
  });
});
