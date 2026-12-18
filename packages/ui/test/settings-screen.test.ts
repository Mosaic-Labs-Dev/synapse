/* eslint-disable @typescript-eslint/no-explicit-any */
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import {
  FELL_BACK_NOTE,
  MORE_MODELS_NOTE,
  mountSettingsScreen,
  settingsScreenHtml,
  settingsScreenText,
  type SettingsView,
} from "@vanilla/ui";

const view: SettingsView = {
  provider: "anthropic",
  keySaved: false,
  secureStorage: true,
  options: [{ id: "claude-opus-5-5", isDefault: true }],
  selected: "claude-opus-5-5",
  fellBack: false,
  listUnavailable: false,
  anyEvaluated: false,
};

function setup(v: SettingsView = view) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><head><title>Settings</title></head><body><main></main></body></html>`,
    { runScripts: "outside-only" },
  );
  const window = dom.window as any;
  const root = window.document.querySelector("main")!;
  const handlers = {
    onSaveKey: vi.fn(),
    onRemoveKey: vi.fn(),
    onSelectModel: vi.fn(),
    onSelectProvider: vi.fn(),
  };
  const screen = mountSettingsScreen(root, v, handlers);
  const click = (action: string) =>
    root
      .querySelector(`[data-action="${action}"]`)
      .dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  return { window, root, screen, click, ...handlers };
}

describe("settings screen", () => {
  it("shows only the default model with a note that more appear once tested", () => {
    const { root } = setup();
    const options = [...root.querySelectorAll("#vanilla-set-model option")] as any[];
    expect(options.map((o) => o.value)).toEqual(["claude-opus-5-5"]);
    expect(options[0].textContent).toContain("(default)");
    expect(root.textContent).toContain(MORE_MODELS_NOTE);
  });

  it("lists every offered model, and drops the 'more models' note once some passed", () => {
    const html = settingsScreenHtml({
      ...view,
      anyEvaluated: true,
      options: [
        { id: "claude-opus-5-5", isDefault: true },
        { id: "claude-a", isDefault: false },
      ],
      selected: "claude-a",
    });
    expect(html).toContain('value="claude-a" selected');
    expect(html).not.toContain(MORE_MODELS_NOTE);
  });

  it("says when a saved model fell back to the default", () => {
    expect(settingsScreenHtml({ ...view, fellBack: true })).toContain(FELL_BACK_NOTE);
    expect(settingsScreenText({ ...view, fellBack: true })).toContain(FELL_BACK_NOTE);
  });

  it("shows no spend and no cost figures", () => {
    expect(settingsScreenHtml(view)).not.toMatch(/\$|spend|cost/i);
  });

  it("hands the typed key to the host once, then clears the field", () => {
    const { root, click, onSaveKey } = setup();
    const field = root.querySelector("#vanilla-set-key");
    expect(field.getAttribute("type")).toBe("password");
    field.value = " sk-synthetic-ui-key ";
    click("save-key");
    expect(onSaveKey).toHaveBeenCalledWith({ provider: "anthropic", key: "sk-synthetic-ui-key" });
    expect(field.value).toBe("");
    expect(root.innerHTML).not.toContain("sk-synthetic-ui-key");
  });

  it("does not save an empty key", () => {
    const { root, click, onSaveKey } = setup();
    click("save-key");
    expect(onSaveKey).not.toHaveBeenCalled();
    expect(root.querySelector('[data-slot="error"]').textContent).toContain("Paste");
  });

  it("reports model and provider changes, and removes the key on request", () => {
    const { root, window, click, onSelectModel, onSelectProvider, onRemoveKey } = setup({
      ...view,
      keySaved: true,
    });
    const change = (selector: string, value: string) => {
      const select = root.querySelector(selector);
      select.value = value;
      select.dispatchEvent(new window.Event("change", { bubbles: true }));
    };
    change("#vanilla-set-model", "claude-opus-5-5");
    expect(onSelectModel).toHaveBeenCalledWith("claude-opus-5-5");
    change("#vanilla-set-provider", "openai");
    expect(onSelectProvider).toHaveBeenCalledWith("openai");
    click("remove-key");
    expect(onRemoveKey).toHaveBeenCalledOnce();
  });

  it("disables the key field when the OS has no secure storage", () => {
    const { root } = setup({ ...view, secureStorage: false });
    expect(root.querySelector("#vanilla-set-key").hasAttribute("disabled")).toBe(true);
    expect(root.textContent).toContain("no secure place");
  });

  it("keeps a half-typed key when the view updates, and tears down cleanly", () => {
    const { root, screen } = setup();
    root.querySelector("#vanilla-set-key").value = "abc";
    screen.update({ ...view, keySaved: true });
    expect(root.querySelector("#vanilla-set-key").value).toBe("abc");
    screen.destroy();
    expect(root.innerHTML).toBe("");
  });

  it("has no accessibility violations", async () => {
    const { window } = setup();
    window.eval(axe.source);
    const results = await window.axe.run(window.document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
