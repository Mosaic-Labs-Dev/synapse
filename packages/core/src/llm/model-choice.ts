// Which models the settings dropdown offers (ADR-0158, ADR-0016).
//
// The dropdown is the models on both the shipped evaluated list and the
// provider's live list for the student's key, plus the default, which is always
// there. A model the provider adds stays hidden until it is evaluated. If the
// student's saved choice is no longer offered, the default is used and the
// student is told.

import {
  DEFAULT_MODELS,
  EVALUATED_MODELS,
  type EvaluatedModels,
  type LlmProvider,
} from "./evaluated-models.js";

export interface ModelOption {
  id: string;
  isDefault: boolean;
}

export interface ModelChoices {
  provider: LlmProvider;
  options: ModelOption[];
  /** The model to use: the saved choice if still offered, otherwise the default. */
  selected: string;
  /** True when a saved choice is no longer offered and `selected` is the default. */
  fellBack: boolean;
  /** True when the provider's list could not be read, so only the default is offered. */
  listUnavailable: boolean;
  /** Whether any evaluated model exists for this provider yet. */
  anyEvaluated: boolean;
}

export interface ModelChoiceInput {
  provider: LlmProvider;
  /** Model IDs the provider says the key can use, or null if the list could not be read. */
  live: readonly string[] | null;
  /** The student's saved choice for this provider, if any. */
  saved?: string | undefined;
  /** Defaults to the shipped list. Tests pass their own. */
  evaluated?: EvaluatedModels;
}

export function modelChoices({
  provider,
  live,
  saved,
  evaluated = EVALUATED_MODELS,
}: ModelChoiceInput): ModelChoices {
  const defaultId = DEFAULT_MODELS[provider];
  const passed = evaluated[provider].map((model) => model.id);
  const liveSet = new Set(live ?? []);
  const ids = [defaultId, ...passed.filter((id) => id !== defaultId && liveSet.has(id))];
  const options = ids.map((id) => ({ id, isDefault: id === defaultId }));
  const keep = saved !== undefined && ids.includes(saved);
  return {
    provider,
    options,
    selected: keep ? saved : defaultId,
    fellBack: saved !== undefined && !keep,
    listUnavailable: live === null,
    anyEvaluated: passed.length > 0,
  };
}

/** True when `model` is one the dropdown offers; hosts check a saved choice with this. */
export function isOfferedModel(choices: ModelChoices, model: unknown): model is string {
  return typeof model === "string" && choices.options.some((option) => option.id === model);
}

type Fetch = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{
  ok: boolean;
  json(): Promise<unknown>;
}>;

/** Where each provider lists the models a key can use. */
const LIST_ENDPOINTS: Record<LlmProvider, string> = {
  anthropic: "https://api.anthropic.com/v1/models",
  openai: "https://api.openai.com/v1/models",
};

/**
 * The one host a provider's API is served from. A host that sends the student's
 * key only to their provider (the desktop app's model loop) allows this host
 * and no other.
 */
export function providerHost(provider: LlmProvider): string {
  return new URL(LIST_ENDPOINTS[provider]).host;
}

function listHeaders(provider: LlmProvider, apiKey: string): Record<string, string> {
  return provider === "anthropic"
    ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
    : { authorization: `Bearer ${apiKey}` };
}

function idsOf(body: unknown): string[] {
  const data = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new Error("unexpected list shape");
  return data.flatMap((entry) => {
    const id = (entry as { id?: unknown } | null)?.id;
    return typeof id === "string" ? [id] : [];
  });
}

/**
 * Asks the provider which models the key can use. The key goes only to that
 * provider's list endpoint. Returns null on any failure, with no detail: errors
 * from the call are never passed on, so the key cannot reach a log through them.
 */
export async function listProviderModels(
  provider: LlmProvider,
  apiKey: string,
  fetchFn: Fetch,
): Promise<string[] | null> {
  try {
    const headers = listHeaders(provider, apiKey);
    const ids: string[] = [];
    let url = LIST_ENDPOINTS[provider];
    if (provider === "anthropic") url += "?limit=1000";
    // Anthropic pages with after_id; each page must move the cursor on, so this ends.
    for (;;) {
      const response = await fetchFn(url, { headers });
      if (!response.ok) return null;
      const body = await response.json();
      ids.push(...idsOf(body));
      const page = body as { has_more?: unknown; last_id?: unknown };
      if (provider !== "anthropic" || page.has_more !== true || typeof page.last_id !== "string") {
        return ids;
      }
      url = `${LIST_ENDPOINTS.anthropic}?limit=1000&after_id=${encodeURIComponent(page.last_id)}`;
    }
  } catch {
    return null;
  }
}
