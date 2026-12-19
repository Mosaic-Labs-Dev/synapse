/* eslint-disable @typescript-eslint/no-explicit-any */
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import {
  mountQuestionScreen,
  questionScreenHtml,
  questionScreenText,
  type QuestionScreenView,
  type Submission,
} from "@vanilla/ui";

const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const choice: QuestionScreenView = {
  id: "q1",
  prompt: "Which is prime?",
  choices: ["4", "7", "9"],
};

function setup(view: QuestionScreenView = choice, clockValues?: { now: number }) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><head><title>Q</title></head><body><main></main></body></html>`,
    {
      runScripts: "outside-only",
    },
  );
  const window = dom.window as any;
  const root = window.document.querySelector("main")! as any;
  const clock = clockValues ?? { now: 1000 };
  const sent: Submission[] = [];
  const onExplain = vi.fn();
  const screen = mountQuestionScreen(root, view, {
    onSubmit: (s) => sent.push(s),
    onExplain,
    clock: () => clock.now,
  });
  return { window, root, screen, sent, clock, onExplain };
}

async function violations(window: any) {
  window.eval(axe.source);
  const run = (window as unknown as { axe: typeof axe }).axe.run;
  const result = await run(window.document as Parameters<typeof axe.run>[0], {
    runOnly: { type: "tag", values: WCAG_22_AA },
    rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } },
  });
  return result.violations.map(({ id }) => id);
}

describe("question screen markup", () => {
  it("escapes the prompt and choices, and renders delimited maths", () => {
    const html = questionScreenHtml({
      id: "q",
      prompt: "<b>x</b> \\(x^2\\)",
      choices: ["<i>a</i>", "b"],
    });
    expect(html).toContain("&#60;b&#62;x&#60;/b&#62;");
    expect(html).toContain("vanilla-maths");
    expect(html).toContain("&#60;i&#62;a&#60;/i&#62;");
    expect(html).not.toContain("<i>");
  });

  it("renders without the response slot for chat", () => {
    const html = questionScreenHtml({ ...choice, responseSlot: false });
    expect(html).not.toContain('data-slot="response"');
    expect(html).toContain("Which is prime?");
  });

  it("renders alt text for images and refuses unsafe or unlabelled ones", () => {
    const ok = questionScreenHtml({
      id: "q",
      prompt: "p",
      image: { src: "/img/a.png", alt: "A triangle" },
    });
    expect(ok).toContain('alt="A triangle"');
    for (const image of [
      { src: "https://example.com/a.png", alt: "x" },
      { src: "//example.com/a.png", alt: "x" },
      { src: "javascript:alert(1)", alt: "x" },
      { src: "data:image/svg+xml;base64,AAAA", alt: "x" },
      { src: "/img/a.png", alt: "  " },
    ]) {
      const html = questionScreenHtml({ id: "q", prompt: "p", image });
      expect(html).not.toContain("<img");
      expect(html).toContain("Figure unavailable.");
    }
  });

  it("has plain text for text-only clients", () => {
    expect(questionScreenText(choice)).toBe("Which is prime?\nA. 4\nB. 7\nC. 9");
  });

  it("never renders answer-key fields, even when the host passes a whole spec", () => {
    const spec = {
      ...choice,
      correctOption: 1,
      rubric: [{ criteria: "SECRETKEY" }],
      expectedLatex: "SECRETKEY",
    };
    const html = questionScreenHtml(spec as QuestionScreenView);
    expect(html).not.toContain("SECRETKEY");
    expect(html).not.toContain("checked");
  });

  it("shows exactly one extra button, Explain, and no Skip (ADR-0160)", () => {
    const html = questionScreenHtml({ ...choice });
    expect(html.match(/<button[^>]*data-action="(?!submit)[^"]*"/g)).toHaveLength(1);
    expect(html).toContain('data-action="explain"');
    expect(html).not.toContain('data-action="skip"');
    expect(html).not.toContain(">Skip<");
  });

  it("can hide the Explain control", () => {
    const html = questionScreenHtml({ ...choice, controls: { explain: false } });
    expect(html).not.toContain('data-action="explain"');
    expect(html).not.toContain("vanilla-qs-controls");
  });
});

describe("question screen behaviour", () => {
  it("passes the accessibility checks with choices, an image and a response slot", async () => {
    const { window } = setup({ ...choice, image: { src: "/a.png", alt: "A number line" } });
    expect(await violations(window)).toEqual([]);
  });

  it("labels the choice group by the prompt and uses native radios", () => {
    const { root } = setup();
    const group = root.querySelector("fieldset")!;
    expect(group.getAttribute("aria-labelledby")).toBe("vanilla-qs-prompt");
    expect(root.querySelector("#vanilla-qs-prompt")!.textContent).toContain("Which is prime?");
    expect(root.querySelectorAll('input[type="radio"]')).toHaveLength(3);
    // Radios and buttons are native, so Tab, arrows and Space work without scripts.
    expect([...root.querySelectorAll("button")].every((b) => b.type === "button")).toBe(true);
  });

  it("keeps Answer disabled until a choice is made, then submits it with the timing", () => {
    const { window, root, sent, clock } = setup();
    const answer = root.querySelector('[data-action="submit"]')!;
    expect(answer.disabled).toBe(true);
    answer.click();
    expect(sent).toEqual([]);
    clock.now = 1000 + 4200;
    const radio = root.querySelectorAll('input[type="radio"]')[1]!;
    radio.checked = true;
    radio.dispatchEvent(new window.Event("change", { bubbles: true }));
    expect(answer.disabled).toBe(false);
    answer.click();
    expect(sent).toEqual([{ response: 1, responseTimeMs: 4200 }]);
  });

  it("does not restart timing when the same question is rendered again", () => {
    const { screen, sent, clock } = setup();
    clock.now = 3000;
    screen.show({ ...choice });
    screen.show({ ...choice });
    clock.now = 5000;
    screen.submit(0);
    expect(sent[0]!.responseTimeMs).toBe(4000);
  });

  it("keeps the chosen option across a re-render", () => {
    const { window, root, screen } = setup();
    const radio = root.querySelectorAll('input[type="radio"]')[2]!;
    radio.dispatchEvent(Object.assign(new window.Event("change", { bubbles: true })));
    radio.checked = true;
    radio.dispatchEvent(new window.Event("change", { bubbles: true }));
    screen.show({ ...choice });
    expect(root.querySelectorAll('input[type="radio"]')[2]!.checked).toBe(true);
    expect(root.querySelector('[data-action="submit"]')!.disabled).toBe(false);
  });

  it("starts a new timer for a different question", () => {
    const { screen, sent, clock } = setup();
    clock.now = 9000;
    screen.show({ id: "q2", prompt: "Next?" });
    clock.now = 9500;
    screen.submit("text");
    expect(sent[0]).toEqual({ response: "text", responseTimeMs: 500 });
  });

  it("reuses the first timing when a submission is repeated", () => {
    const { screen, sent, clock } = setup();
    clock.now = 2000;
    screen.submit("a");
    clock.now = 9000;
    screen.submit("a");
    expect(sent.map((s) => s.responseTimeMs)).toEqual([1000, 1000]);
  });

  it("Explain only tells the host and leaves the page unchanged", () => {
    const { root, onExplain, sent } = setup();
    const before = root.innerHTML;
    root.querySelector('[data-action="explain"]')!.click();
    expect(onExplain).toHaveBeenCalledOnce();
    expect(root.innerHTML).toBe(before);
    expect(sent).toEqual([]);
  });

  it("offers the response slot for the answer component, and none in chat", () => {
    const app = setup({ id: "q", prompt: "Find x." });
    expect(app.screen.responseSlot()).not.toBeNull();
    const chat = setup({ id: "q", prompt: "Find x.", responseSlot: false });
    expect(chat.screen.responseSlot()).toBeNull();
    expect(chat.root.textContent).toContain("Find x.");
  });

  it("removes its listeners and markup on destroy", () => {
    const { screen, root, onExplain } = setup();
    const explain = root.querySelector('[data-action="explain"]')!;
    screen.destroy();
    explain.click();
    expect(onExplain).not.toHaveBeenCalled();
    expect(root.innerHTML).toBe("");
  });
});

describe("question screen with the answer component (#180)", () => {
  async function app(view: QuestionScreenView, responseSlot = true) {
    // @ts-expect-error The browser module ships without type declarations.
    const { mountAnswerInput } = await import("../assets/study.mjs");
    const dom = new JSDOM(
      `<!doctype html><html lang="en"><head><title>Q</title></head><body><main></main></body></html>`,
      { runScripts: "outside-only" },
    );
    const window = dom.window as any;
    window.URL.createObjectURL = () => "blob:p";
    window.URL.revokeObjectURL = () => {};
    const root = window.document.querySelector("main");
    const clock = { now: 1000 };
    const sent: Submission[] = [];
    const screen = mountQuestionScreen(
      root,
      { ...view, responseSlot },
      {
        onSubmit: (s) => sent.push(s),
        clock: () => clock.now,
        mountAnswer: (slot, onSubmit) =>
          mountAnswerInput(slot, { labelledBy: "vanilla-qs-prompt", onSubmit }),
      },
    );
    const field = () => root.querySelector("textarea");
    const enter = () =>
      field().dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    return { window, root, screen, sent, clock, field, enter };
  }
  const open: QuestionScreenView = { id: "q1", prompt: "Find x." };

  it("mounts the answer input in the slot, labelled by the prompt, and times the answer", async () => {
    const { field, enter, sent, clock } = await app(open);
    expect(field().getAttribute("aria-labelledby")).toBe("vanilla-qs-prompt");
    clock.now = 4000;
    field().value = "x = 2";
    enter();
    expect(sent).toEqual([{ response: "x = 2", responseTimeMs: 3000 }]);
  });

  it("keeps typed text and the timer when the same question renders again", async () => {
    const { screen, field, enter, sent, clock } = await app(open);
    field().value = "half done";
    clock.now = 2000;
    screen.show({ ...open, prompt: "Find x again." });
    expect(field().value).toBe("half done");
    expect((screen.responseSlot() as any).querySelectorAll("textarea").length).toBe(1);
    clock.now = 5000;
    enter();
    expect(sent[0]).toMatchObject({ response: "half done", responseTimeMs: 4000 });
  });

  it("starts a fresh, empty answer component for a different question", async () => {
    const { screen, field } = await app(open);
    field().value = "old";
    screen.show({ id: "q2", prompt: "Next." });
    expect(field().value).toBe("");
    expect((screen.responseSlot() as any).querySelectorAll("textarea").length).toBe(1);
  });

  it("passes a photo of working on to the host", async () => {
    const { window, root, enter, sent } = await app(open);
    const picker = root.querySelector('input[type="file"]');
    const file = new window.File(["x"], "w.jpg", { type: "image/jpeg" });
    Object.defineProperty(picker, "files", { value: [file] });
    picker.dispatchEvent(new window.Event("change"));
    enter();
    expect(sent[0]!.response).toBe("");
    expect(sent[0]!.photo).toBe(file);
  });

  it("leaves the answer input out in chat", async () => {
    const { root, screen } = await app(open, false);
    expect(root.querySelector("textarea")).toBeNull();
    expect(screen.responseSlot()).toBeNull();
  });

  it("removes the answer input on destroy", async () => {
    const { root, screen } = await app(open);
    screen.destroy();
    expect(root.innerHTML).toBe("");
  });

  it("passes the accessibility checks with the answer input", async () => {
    const { window } = await app(open);
    expect(await violations(window)).toEqual([]);
  });
});
