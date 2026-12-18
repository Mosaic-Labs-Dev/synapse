import { describe, expect, it } from "vitest";
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { lessonHtml, lessonText, workedExampleView, type LessonView } from "@vanilla/ui";

const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function violations(body: string) {
  const html = `<!doctype html><html lang="en"><head><title>Lesson</title></head><body><main>${body}</main></body></html>`;
  const { window } = new JSDOM(html, { runScripts: "outside-only" });
  window.eval(axe.source);
  const run = (window as unknown as { axe: typeof axe }).axe.run;
  const result = await run(window.document as Parameters<typeof axe.run>[0], {
    runOnly: { type: "tag", values: WCAG_22_AA },
    rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } },
  });
  window.close();
  return result.violations.map(({ id }) => id);
}

const worked: LessonView = {
  kind: "worked-example",
  topic: "Perimeter",
  problem: "Find the perimeter of a square with side 2 m.",
  steps: [
    { kind: "shown", text: "A square has four equal sides." },
    { kind: "faded", hint: "Multiply the side by the number of sides." },
    { kind: "faded" },
  ],
};

describe("text lesson", () => {
  it("escapes the text and splits paragraphs on blank lines", () => {
    const html = lessonHtml({
      kind: "text",
      topic: "<b>Sets</b>",
      text: "One\nline.\n\n  \nTwo <i>",
    });
    expect(html).toContain("<h2>&#60;b&#62;Sets&#60;/b&#62;</h2>");
    expect(html).toContain("<p>One\nline.</p><p>Two &#60;i&#62;</p>");
    expect(html).not.toContain("<i>");
  });

  it("renders delimited maths only, and cites its source", () => {
    const html = lessonHtml({
      kind: "text",
      topic: "Area",
      text: "Area is \\(l \\times w\\), not $x$ or <b>bold</b>.",
      source: { fileName: "L1.pdf", pages: [2, 3] },
    });
    expect(html).toContain('<span class="vanilla-maths">');
    expect(html).toContain("not $x$ or &#60;b&#62;bold&#60;/b&#62;.");
    expect(html).toContain('<p class="vanilla-lesson-source">L1.pdf · pp. 2, 3</p>');
    expect(
      lessonText({
        kind: "text",
        topic: "Area",
        text: "A",
        source: { fileName: "L1.pdf", pages: [2] },
      }),
    ).toBe("Area\n\nA\n\nL1.pdf, p. 2");
  });

  it("has a plain-text form", () => {
    expect(lessonText({ kind: "text", topic: "Sets", text: "  A set.\n" })).toBe("Sets\n\nA set.");
  });

  it("passes automated accessibility checks", async () => {
    expect(await violations(lessonHtml({ kind: "text", topic: "Sets", text: "A set." }))).toEqual(
      [],
    );
  });
});

describe("worked example", () => {
  it("shows shown steps in order and a labelled field for each faded step", () => {
    const html = lessonHtml(worked);
    expect(html).toContain("A square has four equal sides.");
    expect(html).toContain('<label for="vanilla-step-2">Your step 2</label>');
    expect(html).toContain('aria-describedby="vanilla-step-2-hint"');
    expect(html).toContain('<button type="button" data-action="reveal-step" data-step="3">');
    expect(html.indexOf("vanilla-step-1")).toBe(-1);
    expect((html.match(/<li /g) ?? []).length).toBe(3);
  });

  it("never writes a faded step's answer into the page", () => {
    const leaky = {
      ...worked,
      steps: [{ kind: "faded", text: "4 × 2 = 8 m" }],
    } as unknown as LessonView;
    expect(lessonHtml(leaky)).not.toContain("8 m");
    expect(lessonText(leaky)).not.toContain("8 m");
  });

  it("decides nothing about fading: every step follows its input", () => {
    const allShown: LessonView = {
      ...worked,
      steps: [
        { kind: "shown", text: "a" },
        { kind: "shown", text: "b" },
      ],
    };
    expect(lessonHtml(allShown)).not.toContain("<textarea");
    const allFaded: LessonView = { ...worked, steps: [{ kind: "faded" }, { kind: "faded" }] };
    expect((lessonHtml(allFaded).match(/<textarea/g) ?? []).length).toBe(2);
  });

  it("rejects an example with no steps", () => {
    expect(() => lessonHtml({ ...worked, steps: [] } as LessonView)).toThrow(/at least one step/);
  });

  it("has a plain-text form with blanks for faded steps", () => {
    expect(lessonText(worked)).toBe(
      "Perimeter\n\nFind the perimeter of a square with side 2 m.\n\n" +
        "1. A square has four equal sides.\n" +
        "2. [Your step: Multiply the side by the number of sides.]\n" +
        "3. [Your step]",
    );
  });

  it("passes automated accessibility checks and works by keyboard alone", async () => {
    expect(await violations(lessonHtml(worked))).toEqual([]);
    const { window } = new JSDOM(lessonHtml(worked));
    type Doc = {
      querySelectorAll(s: string): ArrayLike<{ getAttribute(n: string): string | null }>;
    };
    const controls = Array.from((window.document as Doc).querySelectorAll("textarea, button"));
    for (const control of controls) expect(control.getAttribute("tabindex")).toBeNull();
    expect(controls.length).toBe(4);
    window.close();
  });
});

describe("worked example maths and core input", () => {
  it("renders delimited maths in the problem and shown steps, and escapes the rest", () => {
    const html = lessonHtml({
      kind: "worked-example",
      topic: "T",
      problem: "Solve \\(x+1=3\\) <b>now</b>",
      steps: [{ kind: "shown", text: "Subtract: \\(x=2\\)" }],
    });
    expect(html.match(/vanilla-maths/g)?.length).toBe(2);
    expect(html).toContain("&#60;b&#62;now&#60;/b&#62;");
    expect(html).not.toContain("<b>");
  });

  it("takes the core's visible faded example without the hidden key", () => {
    const view = workedExampleView("Perimeter", {
      problem: "P?",
      steps: [{ hidden: false, explanation: "Add sides", result: "8 m" }, { hidden: true }],
    });
    expect(view).toMatchObject({
      kind: "worked-example",
      steps: [{ kind: "shown" }, { kind: "faded" }],
    });
    const html = lessonHtml(view);
    expect(html).toContain("Add sides");
    expect((html.match(/<textarea/g) ?? []).length).toBe(1);
  });
});
