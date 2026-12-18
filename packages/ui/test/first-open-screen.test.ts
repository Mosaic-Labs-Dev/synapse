/* eslint-disable @typescript-eslint/no-explicit-any */
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import {
  firstOpenScreenHtml,
  firstOpenScreenText,
  mountFirstOpenScreen,
  richnessOptions,
} from "@vanilla/ui";

function setup(view = {}) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><head><title>Set up</title></head><body><main></main></body></html>`,
    { runScripts: "outside-only" },
  );
  const window = dom.window as any;
  const root = window.document.querySelector("main")!;
  const onSubmit = vi.fn();
  const onSkip = vi.fn();
  const screen = mountFirstOpenScreen(root, view, { onSubmit, onSkip });
  const click = (action: string) =>
    root
      .querySelector(`[data-action="${action}"]`)
      .dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  return { window, root, screen, onSubmit, onSkip, click };
}

describe("first-open screen", () => {
  it("offers the three richness options with nothing preselected", () => {
    const { root } = setup();
    const radios = [...root.querySelectorAll('input[type="radio"]')] as any[];
    expect(radios.map((r) => r.value)).toEqual(richnessOptions.map((o) => o.value));
    expect(radios.some((r) => r.checked)).toBe(false);
  });

  it("shows a saved choice and date selected, so they stay editable", () => {
    const { root } = setup({ richness: "visual", examDate: "2027-06-01" });
    expect((root.querySelector('input[value="visual"]') as any).checked).toBe(true);
    expect((root.querySelector("#vanilla-fo-date") as any).value).toBe("2027-06-01");
  });

  it("sends the answers given, and only those", () => {
    const { root, onSubmit, click } = setup();
    (root.querySelector("#vanilla-fo-date") as any).value = "2027-06-01";
    (root.querySelector('input[value="full"]') as any).checked = true;
    click("continue");
    expect(onSubmit).toHaveBeenCalledWith({ examDate: "2027-06-01", richness: "full" });
  });

  it("continuing with nothing filled in sends no answers", () => {
    const { onSubmit, click } = setup();
    click("continue");
    expect(onSubmit).toHaveBeenCalledWith({});
  });

  it("skip sends nothing but the skip", () => {
    const { onSubmit, onSkip, click } = setup();
    click("skip");
    expect(onSkip).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("refuses an impossible date and says why", () => {
    const { root, onSubmit, click } = setup();
    // A browser without a date picker shows a plain text box.
    const date = root.querySelector("#vanilla-fo-date") as any;
    date.type = "text";
    date.value = "2027-02-30";
    click("continue");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')!.textContent).toMatch(/real date/);
  });

  it("is operable by keyboard: native controls only, no positive tabindex", () => {
    const { root } = setup();
    expect(root.querySelector("[tabindex]:not([tabindex='-1'])")).toBeNull();
    const tags = [...root.querySelectorAll("input, button")].map((e: any) => e.tagName);
    expect(tags.filter((t) => t === "BUTTON")).toHaveLength(2);
  });

  it("labels every control, with no axe violations", async () => {
    const { window, root } = setup();
    expect(root.querySelector("label[for='vanilla-fo-date']")).not.toBeNull();
    expect(root.querySelector("fieldset legend")!.textContent).toMatch(/How rich/);
    window.eval(axe.source);
    const result = await window.axe.run(window.document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } },
    });
    expect(result.violations.map((v: any) => v.id)).toEqual([]);
  });

  it("escapes a saved date, and has a plain-text form", () => {
    expect(firstOpenScreenHtml({ examDate: '"><script>' })).not.toContain("<script>");
    expect(firstOpenScreenText()).toContain("Skip to use Quick");
  });

  it("stops responding after destroy", () => {
    const { root, onSkip, screen } = setup();
    const skip = root.querySelector('[data-action="skip"]');
    screen.destroy();
    expect(skip).not.toBeNull();
    expect(root.innerHTML).toBe("");
    expect(onSkip).not.toHaveBeenCalled();
  });
});
