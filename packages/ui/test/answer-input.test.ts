// The standalone app's answer area (#180): typed text and a photo of working.
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error The browser module ships without type declarations.
import { mountAnswerInput } from "../assets/study.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Answer = { text: string; photo: unknown };

function setup(options: Record<string, unknown> = {}) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><head><title>Answer</title></head><body><main data-study><p id="prompt">Find x.</p></main></body></html>`,
    { runScripts: "outside-only" },
  );
  const window = dom.window as any;
  const urls: string[] = [];
  window.URL.createObjectURL = vi.fn(() => {
    urls.push(`blob:photo-${urls.length}`);
    return urls.at(-1);
  });
  window.URL.revokeObjectURL = vi.fn();
  const answers: Answer[] = [];
  const root = window.document.querySelector("main");
  const input = mountAnswerInput(root, {
    labelledBy: "prompt",
    onSubmit: (answer: Answer) => answers.push(answer),
    ...options,
  });
  function key(init: Record<string, unknown>) {
    const event = new window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    input.field.dispatchEvent(event);
    return event;
  }
  function pick(file: unknown) {
    Object.defineProperty(input.picker, "files", { value: [file], configurable: true });
    input.picker.dispatchEvent(new window.Event("change"));
  }
  function file(name: string, type: string) {
    return new window.File(["x"], name, { type });
  }
  return { window, root, input, answers, key, pick, file, dom };
}

describe("typed answer", () => {
  it("is labelled by the prompt and submits on Enter", () => {
    const { input, answers, key } = setup();
    expect(input.field.getAttribute("aria-labelledby")).toBe("prompt");
    input.field.value = "  x = 2 ";
    expect(key({ key: "Enter" }).defaultPrevented).toBe(true);
    expect(answers).toEqual([{ text: "x = 2", photo: null }]);
  });

  it("keeps Shift+Enter and composing Enter for the text", () => {
    const { input, answers, key } = setup();
    input.field.value = "line";
    expect(key({ key: "Enter", shiftKey: true }).defaultPrevented).toBe(false);
    expect(key({ key: "Enter", isComposing: true }).defaultPrevented).toBe(false);
    expect(answers).toEqual([]);
  });

  it("submits nothing when the answer is empty", () => {
    const { input, answers } = setup();
    input.field.value = "   ";
    expect(input.submit()).toBe(false);
    expect(answers).toEqual([]);
  });

  it("uses a fallback label when the host names no prompt", () => {
    const { input } = setup({ labelledBy: undefined });
    expect(input.field.getAttribute("aria-label")).toBe("Your answer");
  });
});

describe("photo of working", () => {
  it("adds, previews, replaces and removes a photo, and submits it with the text", () => {
    const { window, input, answers, pick, file } = setup();
    const click = vi.spyOn(input.picker, "click").mockImplementation(() => {});
    input.photoButton.click();
    expect(click).toHaveBeenCalledOnce();

    const first = file("working.jpg", "image/jpeg");
    pick(first);
    expect(input.photo).toBe(first);
    expect(input.preview.hidden).toBe(false);
    expect(input.preview.querySelector("img").getAttribute("src")).toBe("blob:photo-0");
    expect(input.photoButton.getAttribute("aria-label")).toMatch(/Replace/);

    const second = file("again.png", "image/png");
    pick(second);
    expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("blob:photo-0");
    expect(input.photo).toBe(second);

    expect(input.submit()).toBe(true);
    expect(answers).toEqual([{ text: "", photo: second }]);

    input.preview.querySelector(".study-photo-remove").click();
    expect(input.photo).toBeNull();
    expect(input.preview.hidden).toBe(true);
    expect(window.document.activeElement).toBe(input.photoButton);
  });

  it("refuses a file that is not an image", () => {
    const rejected: unknown[] = [];
    const { input, pick, file } = setup({ onReject: (f: unknown) => rejected.push(f) });
    const pdf = file("notes.pdf", "application/pdf");
    pick(pdf);
    expect(input.photo).toBeNull();
    expect(rejected).toEqual([pdf]);
  });

  it("can be turned off by the host", () => {
    expect(setup({ photo: false }).input.photoButton.hidden).toBe(true);
  });

  it("clears text and photo, and releases the preview on destroy", () => {
    const { window, input, pick, file, root } = setup();
    input.field.value = "draft";
    pick(file("a.jpg", "image/jpeg"));
    input.clear();
    expect(input.field.value).toBe("");
    expect(input.photo).toBeNull();
    pick(file("b.jpg", "image/jpeg"));
    input.destroy();
    expect(window.URL.revokeObjectURL).toHaveBeenLastCalledWith("blob:photo-1");
    expect(root.querySelector(".study-answer-input")).toBeNull();
  });
});

describe("accessibility", () => {
  it("passes automated WCAG 2.2 AA checks with and without a photo", async () => {
    const { window, input, pick, file } = setup();
    async function violations() {
      window.eval(axe.source);
      const result = await window.axe.run(window.document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
        rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } },
      });
      return result.violations.map(({ id }: { id: string }) => id);
    }
    expect(await violations()).toEqual([]);
    pick(file("a.jpg", "image/jpeg"));
    expect(await violations()).toEqual([]);
    expect(input.picker.getAttribute("tabindex")).toBe("-1");
  });
});
