// The desktop app's own model loop (#127): the model client the study loop
// uses, built in the main process from the student's settings (#126) and the
// key in the OS credential store (#186).
//
// - Provider and model come from the settings: the saved model if the dropdown
//   still offers it, otherwise the default (C64, C66, ADR-0158).
// - The key is read from the KeyStore here and handed only to the provider's
//   client. It never goes to the core process, the window or a file.
// - Every request goes through a fetch that reaches the chosen provider's host
//   and nothing else, so studying works offline apart from the provider.
//
// The learning logic is not here: the core process runs the same shared loop
// as the other apps and reaches this client through llm-bridge.ts.

import {
  listProviderModels,
  modelChoices,
  providerHost,
  type LlmClient,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  type Tunables,
} from "@vanilla/core";
import { llmClient, type LlmClientInput } from "@vanilla/web/llm";
import type { KeyStore } from "./key-store.js";
import type { ModelSettings } from "./model-settings.js";

/** Shown when the loop needs the model and no key is saved. */
export const NO_KEY = "No API key is saved. Add one in Settings.";

export class BlockedRequest extends Error {
  constructor(host: string) {
    super(`Blocked a request to ${host}: the study loop only reaches the chosen provider.`);
    this.name = "BlockedRequest";
  }
}

/**
 * A fetch that reaches only `provider`'s API host over https. Anything else is
 * refused before it leaves the machine.
 */
export function providerOnlyFetch(provider: LlmProvider, fetchFn: typeof fetch): typeof fetch {
  const allowed = providerHost(provider);
  return (input, init) => {
    const href = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      return Promise.reject(new BlockedRequest("an invalid address"));
    }
    if (url.protocol !== "https:" || url.host !== allowed || url.username || url.password)
      return Promise.reject(new BlockedRequest(url.host || url.protocol));
    return fetchFn(input instanceof Request ? input : url.href, init);
  };
}

export interface ModelLoopDeps {
  keys: Pick<KeyStore, "read">;
  settings: Pick<ModelSettings, "get">;
  /** The network. Only ever called through providerOnlyFetch. */
  fetch: typeof fetch;
  /** Builds the provider client; defaults to the shared web clients. Tests pass their own. */
  build?: (input: LlmClientInput) => LlmClient;
}

/** What the loop is using now: provider and model, never the key. */
export interface LoopModel {
  provider: LlmProvider;
  model: string;
}

/**
 * The study loop's model client in the main process. The provider client is
 * built on first use and kept until `invalidate()`, which the host calls
 * whenever the key or a setting changes.
 */
export class MainLlm implements LlmClient {
  readonly supportsImages = true;
  private current: Promise<{ client: LlmClient; model: LoopModel } | null> | null = null;

  constructor(private readonly deps: ModelLoopDeps) {}

  /** Drops the built client; the next call reads the settings and key again. */
  invalidate(): void {
    this.current = null;
  }

  /** The provider and model the next call uses, or null when no key is saved. */
  async model(): Promise<LoopModel | null> {
    return (await this.resolve())?.model ?? null;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const built = await this.resolve();
    if (!built) throw new Error(NO_KEY);
    return built.client.complete(request);
  }

  private resolve() {
    const current = (this.current ??= this.build());
    // A failed build (such as an unreadable key) is retried on the next call.
    current.catch(() => {
      if (this.current === current) this.current = null;
    });
    return current;
  }

  private async build() {
    const { keys, settings, fetch, build = llmClient } = this.deps;
    const [apiKey, saved] = await Promise.all([keys.read(), settings.get()]);
    if (!apiKey) return null;
    const provider = saved.provider;
    const guarded = providerOnlyFetch(provider, fetch);
    // The same choice the settings screen shows: the saved model while it is
    // still offered, otherwise the default (ADR-0158).
    const live = await listProviderModels(provider, apiKey, guarded);
    const { selected } = modelChoices({ provider, live, saved: saved.models[provider] });
    const model = { provider, model: selected };
    return { client: build({ ...model, apiKey, fetch: guarded }), model };
  }
}

/** Register ID of how far ahead the desktop app writes questions (docs/parameters.md#c119). */
export const QUESTIONS_AHEAD_ID = "C119";

/**
 * C119: how many questions the desktop app keeps written ahead, or null while
 * the register leaves it TBD (#464). While null, each question is written when
 * the student asks for it, which is the only behaviour built so far.
 */
export function questionsAhead(tunables: Tunables): number | null {
  return tunables.sourceOf(QUESTIONS_AHEAD_ID) === "unset"
    ? null
    : tunables.number(QUESTIONS_AHEAD_ID);
}
