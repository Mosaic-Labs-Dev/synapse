// The models that passed Vanilla's quality bar (ADR-0158, C64), as shipped data.
//
// A model is listed only after a run of the fixture evaluation (#831) in which
// its pass rate met the minimum for extraction (C116), question writing (C117)
// and marking (C118). Nothing has been evaluated yet, so every list is empty and
// settings offer only the default model. Add an entry here, in the same PR as
// the evaluation run that justifies it; never edit one by hand. The `entry`
// field of an `npm run eval:models` result has exactly this shape.

/** Providers a student can bring a key for. */
export const LLM_PROVIDERS = ["anthropic", "openai"] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

/** Pass rates from one evaluation run, each between 0 and 1. */
export interface EvaluatedPassRates {
  extraction: number;
  questionWriting: number;
  marking: number;
}

export interface EvaluatedModel {
  /** The provider's exact model ID. */
  id: string;
  /** The day the evaluation ran (YYYY-MM-DD). */
  runDate: string;
  /** Version of each prompt the model was tested with, by prompt name. A change means a re-run. */
  promptVersions: Readonly<Record<string, string>>;
  passRates: EvaluatedPassRates;
}

export type EvaluatedModels = Readonly<Record<LlmProvider, readonly EvaluatedModel[]>>;

/** Empty until the first evaluation run (#831). */
export const EVALUATED_MODELS: EvaluatedModels = {
  anthropic: [],
  openai: [],
};

/**
 * The model preselected for each provider, as in code before this list existed.
 * Both are unverified (C66). Once models pass, the rule is the cheapest passing one.
 */
export const DEFAULT_MODELS: Readonly<Record<LlmProvider, string>> = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-6.2-sol",
};
