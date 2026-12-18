// Shared settings screen (#126, ADR-0158, ADR-0016): the student's own API key
// and the model to use with it. Both apps render the same fragment; the host
// keeps the key (the desktop app in the OS credential store) and saves the model.
//
// The screen never receives a saved key, only whether one is saved. The key typed
// into the field is passed to the host once and the field is cleared. The dropdown
// lists the models the host offers, which are only models that passed Vanilla's
// quality bar plus the default. No spend is shown (#188).

import { escape } from "./states.js";

export type SettingsProvider = "anthropic" | "openai";

export const providerLabels: Readonly<Record<SettingsProvider, string>> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI",
};

export interface SettingsView {
  provider: SettingsProvider;
  /** Whether a key is saved for the app. The key itself is never sent to the screen. */
  keySaved: boolean;
  /** False when the OS cannot keep the key safely; the key field is then disabled. */
  secureStorage: boolean;
  /** The models offered, as the host computed them. The default is always among them. */
  options: readonly { id: string; isDefault: boolean }[];
  selected: string;
  /** A saved model is no longer offered, so the default is in use. */
  fellBack: boolean;
  /** The provider's list could not be read. */
  listUnavailable: boolean;
  /** Whether any model has passed the quality bar yet. */
  anyEvaluated: boolean;
}

export const settingsScreenCss = `
  .vanilla-set { font-family: var(--font-interface); color: var(--ink) }
  .vanilla-set fieldset { border: 0; padding: 0; margin: 1rem 0 }
  .vanilla-set-note { display: block; color: var(--ink-muted) }
  .vanilla-set-actions { display: flex; gap: 1rem; margin-block-start: .5rem }
`;

export const MORE_MODELS_NOTE =
  "More models will appear here once they have been tested for Vanilla.";
export const FELL_BACK_NOTE =
  "The model you chose is no longer available, so Vanilla is using the default.";
export const LIST_UNAVAILABLE_NOTE =
  "Vanilla could not read your provider's model list, so only the default is shown.";

function notes(view: SettingsView): string[] {
  return [
    ...(view.fellBack ? [FELL_BACK_NOTE] : []),
    ...(view.listUnavailable ? [LIST_UNAVAILABLE_NOTE] : []),
    ...(view.anyEvaluated ? [] : [MORE_MODELS_NOTE]),
  ];
}

/** Plain text for text-only clients. */
export function settingsScreenText(view: SettingsView): string {
  return [
    `Provider: ${providerLabels[view.provider]}`,
    view.keySaved ? "An API key is saved on this device." : "No API key is saved.",
    `Model: ${view.selected}`,
    ...notes(view),
  ].join("\n");
}

export function settingsScreenHtml(view: SettingsView): string {
  const providers = (Object.keys(providerLabels) as SettingsProvider[])
    .map(
      (p) =>
        `<option value="${p}"${p === view.provider ? " selected" : ""}>${escape(providerLabels[p])}</option>`,
    )
    .join("");
  const models = view.options
    .map(
      (o) =>
        `<option value="${escape(o.id)}"${o.id === view.selected ? " selected" : ""}>${escape(o.id)}${
          o.isDefault ? " (default)" : ""
        }</option>`,
    )
    .join("");
  const unsafe = view.secureStorage
    ? ""
    : `<p class="vanilla-set-note" id="vanilla-set-secure">This device has no secure place to keep a key, so Vanilla cannot save one.</p>`;
  return `<section class="vanilla-set" aria-labelledby="vanilla-set-title">
    <h2 id="vanilla-set-title" tabindex="-1">Settings</h2>
    <p><label for="vanilla-set-provider">Provider</label>
      <select id="vanilla-set-provider" name="provider">${providers}</select></p>
    <p><label for="vanilla-set-key">API key</label>
      <input id="vanilla-set-key" type="password" name="apiKey" autocomplete="off" spellcheck="false"${
        view.secureStorage ? "" : " disabled"
      } aria-describedby="vanilla-set-key-help">
      <span class="vanilla-set-note" id="vanilla-set-key-help">${
        view.keySaved ? "A key is saved on this device. " : ""
      }It is kept in your computer's credential store and sent only to your provider.</span></p>
    ${unsafe}
    <div class="vanilla-set-actions">
      <button type="button" data-action="save-key"${view.secureStorage ? "" : " disabled"}>Save key</button>
      <button type="button" data-action="remove-key"${view.keySaved ? "" : " disabled"}>Remove key</button>
    </div>
    <p><label for="vanilla-set-model">Model</label>
      <select id="vanilla-set-model" name="model">${models}</select></p>
    <p class="vanilla-set-note" role="status" data-slot="notes">${notes(view).map(escape).join(" ")}</p>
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

export interface SettingsOptions {
  /** The key typed in and its provider. The screen clears the field straight after. */
  onSaveKey(input: { provider: SettingsProvider; key: string }): void;
  onRemoveKey(): void;
  onSelectModel(model: string): void;
  /** The student picked another provider; the host sends back a new view. */
  onSelectProvider(provider: SettingsProvider): void;
}

export interface SettingsScreen {
  /** Shows a new view, such as after the host saved something. Never touches the key field. */
  update(view: SettingsView): void;
  /** Shows a message from the host, such as why a key was not saved. */
  showError(message: string): void;
  destroy(): void;
}

export function mountSettingsScreen(
  root: El,
  view: SettingsView,
  options: SettingsOptions,
): SettingsScreen {
  root.innerHTML = settingsScreenHtml(view);
  const error = () => root.querySelector('[data-slot="error"]')!;
  const onClick = (event: { target: unknown }) => {
    const action = (event.target as El | null)
      ?.closest("[data-action]")
      ?.getAttribute("data-action");
    const keyField = root.querySelector("#vanilla-set-key")!;
    if (action === "remove-key") return options.onRemoveKey();
    if (action !== "save-key") return;
    const key = keyField.value.trim();
    if (!key) {
      error().textContent = "Paste your API key first.";
      return;
    }
    error().textContent = "";
    const provider = root.querySelector("#vanilla-set-provider")!.value as SettingsProvider;
    keyField.value = "";
    options.onSaveKey({ provider, key });
  };
  const onChange = (event: { target: unknown }) => {
    const target = event.target as El | null;
    const id = target?.getAttribute("id");
    if (id === "vanilla-set-model") options.onSelectModel(target!.value);
    if (id === "vanilla-set-provider") options.onSelectProvider(target!.value as SettingsProvider);
  };
  root.addEventListener("click", onClick);
  root.addEventListener("change", onChange);
  return {
    update(next) {
      const typed = root.querySelector("#vanilla-set-key")?.value ?? "";
      root.innerHTML = settingsScreenHtml(next);
      root.querySelector("#vanilla-set-key")!.value = typed;
    },
    showError(message) {
      error().textContent = message;
    },
    destroy() {
      root.removeEventListener("click", onClick);
      root.removeEventListener("change", onChange);
      root.innerHTML = "";
    },
  };
}
