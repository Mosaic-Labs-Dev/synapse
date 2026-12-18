// The renderer's only way to reach the host: key and model-setting operations, each
// checked for who is asking and what was sent. The preload script
// (preload.cts) exposes exactly these channels; a test keeps the two in step.

import { isAppUrl } from "./navigation.js";
import {
  isOfferedModel,
  listProviderModels,
  LLM_PROVIDERS,
  modelChoices,
  type LlmProvider,
  type ModelChoices,
} from "@vanilla/core";
import { REASON_TEXT, type KeyStatus, type KeyStore } from "./key-store.js";
import type { ModelSettings } from "./model-settings.js";

export const CHANNELS = {
  keyStatus: "vanilla:key-status",
  keySave: "vanilla:key-save",
  keyRemove: "vanilla:key-remove",
  settingsGet: "vanilla:settings-get",
  settingsProvider: "vanilla:settings-provider",
  settingsModel: "vanilla:settings-model",
} as const;
export type Channel = (typeof CHANNELS)[keyof typeof CHANNELS];

export type SaveReply = { ok: true } | { ok: false; message: string };

interface Handler {
  /** Exact number of arguments the channel takes. */
  arity: number;
  run(args: unknown[]): Promise<unknown>;
}

type KeyChannel = "vanilla:key-status" | "vanilla:key-save" | "vanilla:key-remove";
type Handlers = Partial<Record<Channel, Handler>>;

export function keyHandlers(
  keys: Pick<KeyStore, "status" | "save" | "remove">,
  log: (message: string) => void,
): Record<KeyChannel, Handler> {
  return {
    [CHANNELS.keyStatus]: {
      arity: 0,
      run: (): Promise<KeyStatus> => keys.status(),
    },
    [CHANNELS.keySave]: {
      arity: 1,
      async run([key]): Promise<SaveReply> {
        const result = await keys.save(key);
        if (result.ok) return { ok: true };
        // The reason never contains the key.
        log(`API key not saved: ${result.reason}.`);
        return { ok: false, message: REASON_TEXT[result.reason] };
      },
    },
    [CHANNELS.keyRemove]: {
      arity: 0,
      async run(): Promise<{ ok: true }> {
        await keys.remove();
        return { ok: true };
      },
    },
  };
}

/** What the settings screen shows: the key's state and the model choices, never the key. */
export interface SettingsReply extends ModelChoices {
  keySaved: boolean;
  secureStorage: boolean;
}

export type ModelFetch = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface SettingsDeps {
  keys: Pick<KeyStore, "status" | "read">;
  settings: Pick<ModelSettings, "get" | "setProvider" | "setModel">;
  /** Reaches only the chosen provider's list endpoint, with the key in a header. */
  fetch: ModelFetch;
}

/** The settings screen's view, as the settings-get channel and the settings page show it. */
export async function settingsView({
  keys,
  settings,
  fetch,
}: SettingsDeps): Promise<SettingsReply> {
  const [status, saved] = await Promise.all([keys.status(), settings.get()]);
  const key = status.saved ? await keys.read() : null;
  const live = key ? await listProviderModels(saved.provider, key, fetch) : null;
  return {
    ...modelChoices({ provider: saved.provider, live, saved: saved.models[saved.provider] }),
    keySaved: status.saved,
    secureStorage: status.secureStorage,
  };
}

export function settingsHandlers(
  deps: SettingsDeps,
): Pick<
  Record<Channel, Handler>,
  "vanilla:settings-get" | "vanilla:settings-provider" | "vanilla:settings-model"
> {
  return {
    [CHANNELS.settingsGet]: { arity: 0, run: () => settingsView(deps) },
    [CHANNELS.settingsProvider]: {
      arity: 1,
      async run([provider]): Promise<SettingsReply | { ok: false }> {
        if (!LLM_PROVIDERS.includes(provider as LlmProvider)) return { ok: false };
        await deps.settings.setProvider(provider as LlmProvider);
        return settingsView(deps);
      },
    },
    [CHANNELS.settingsModel]: {
      arity: 1,
      async run([model]): Promise<SettingsReply | { ok: false }> {
        // Only a model the dropdown offers can be saved.
        const current = await settingsView(deps);
        if (!isOfferedModel(current, model)) return { ok: false };
        await deps.settings.setModel(current.provider, model);
        return settingsView(deps);
      },
    },
  };
}

/** Every handler the window may reach. */
export function hostHandlers(
  keys: Pick<KeyStore, "status" | "save" | "remove" | "read">,
  log: (message: string) => void,
  settings: Pick<SettingsDeps, "settings" | "fetch">,
): Record<Channel, Handler> {
  return { ...keyHandlers(keys, log), ...settingsHandlers({ keys, ...settings }) };
}

/** Channels whose success changes the key or the model choice. */
export const CHANGING_CHANNELS: readonly Channel[] = [
  CHANNELS.keySave,
  CHANNELS.keyRemove,
  CHANNELS.settingsProvider,
  CHANNELS.settingsModel,
];

/**
 * Calls `listener` after any channel that changes the key or the model choice
 * has run, so the host can rebuild its model client.
 */
export function afterChange(
  handlers: Record<Channel, Handler>,
  listener: (channel: Channel) => void | Promise<void>,
): Record<Channel, Handler> {
  const wrapped = { ...handlers };
  for (const channel of CHANGING_CHANNELS) {
    const handler = handlers[channel];
    wrapped[channel] = {
      arity: handler.arity,
      async run(args) {
        const reply = await handler.run(args);
        await listener(channel);
        return reply;
      },
    };
  }
  return wrapped;
}

export class IpcRefused extends Error {
  constructor(reason: string) {
    super(`Request refused: ${reason}`);
    this.name = "IpcRefused";
  }
}

/** Checks one request and runs it. Throws IpcRefused, without echoing arguments, if it is not allowed. */
export async function handleRequest(
  handlers: Handlers,
  channel: string,
  senderUrl: string | undefined,
  args: unknown[],
): Promise<unknown> {
  if (!Object.hasOwn(handlers, channel)) throw new IpcRefused("unknown channel");
  if (!senderUrl || !isAppUrl(senderUrl)) throw new IpcRefused("not from an app page");
  const handler = handlers[channel as Channel]!;
  if (args.length !== handler.arity) throw new IpcRefused("wrong number of arguments");
  return handler.run(args);
}

/** The parts of Electron's ipcMain used here. */
export interface IpcMainLike {
  handle(
    channel: string,
    listener: (event: { senderFrame: { url: string } | null }, ...args: unknown[]) => unknown,
  ): void;
}

export function registerIpc(ipcMain: IpcMainLike, handlers: Handlers): void {
  for (const channel of Object.keys(handlers)) {
    ipcMain.handle(channel, (event, ...args) =>
      handleRequest(handlers, channel, event.senderFrame?.url, args),
    );
  }
}
