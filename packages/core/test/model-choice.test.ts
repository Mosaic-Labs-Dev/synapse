import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_MODELS,
  EVALUATED_MODELS,
  isOfferedModel,
  listProviderModels,
  modelChoices,
  type EvaluatedModel,
  type EvaluatedModels,
} from "../src/index.js";

const passed = (id: string): EvaluatedModel => ({
  id,
  runDate: "2026-01-01",
  promptVersions: { extraction: "1" },
  passRates: { extraction: 1, questionWriting: 1, marking: 1 },
});
const evaluated: EvaluatedModels = {
  anthropic: [passed("claude-a"), passed("claude-b"), passed(DEFAULT_MODELS.anthropic)],
  openai: [],
};

describe("modelChoices", () => {
  it("ships an empty evaluated list", () => {
    expect(EVALUATED_MODELS).toEqual({ anthropic: [], openai: [] });
  });

  it("offers only the default while the evaluated list is empty, whatever the provider lists", () => {
    const choices = modelChoices({
      provider: "anthropic",
      live: ["claude-a", "claude-opus-5-5", "claude-new"],
    });
    expect(choices.options).toEqual([{ id: "claude-opus-5-5", isDefault: true }]);
    expect(choices.selected).toBe("claude-opus-5-5");
    expect(choices.anyEvaluated).toBe(false);
    expect(modelChoices({ provider: "openai", live: [] }).options).toEqual([
      { id: "gpt-6.2-sol", isDefault: true },
    ]);
  });

  it("intersects the evaluated list with the live list and always keeps the default", () => {
    const choices = modelChoices({
      provider: "anthropic",
      live: ["claude-a", "claude-new", "claude-c"],
      evaluated,
    });
    // claude-b is evaluated but not live; claude-new is live but not evaluated.
    expect(choices.options.map((o) => o.id)).toEqual(["claude-opus-5-5", "claude-a"]);
    expect(choices.options[0]?.isDefault).toBe(true);
    expect(choices.anyEvaluated).toBe(true);
  });

  it("keeps a saved choice that is still offered", () => {
    const choices = modelChoices({
      provider: "anthropic",
      live: ["claude-a"],
      saved: "claude-a",
      evaluated,
    });
    expect(choices).toMatchObject({ selected: "claude-a", fellBack: false });
  });

  it("falls back to the default when the saved choice is retired or unchecked", () => {
    const retired = modelChoices({ provider: "anthropic", live: [], saved: "claude-a", evaluated });
    expect(retired).toMatchObject({ selected: "claude-opus-5-5", fellBack: true });
    const unchecked = modelChoices({ provider: "anthropic", live: ["x"], saved: "x", evaluated });
    expect(unchecked).toMatchObject({ selected: "claude-opus-5-5", fellBack: true });
  });

  it("offers only the default when the live list is unavailable", () => {
    const choices = modelChoices({ provider: "anthropic", live: null, evaluated });
    expect(choices.options.map((o) => o.id)).toEqual(["claude-opus-5-5"]);
    expect(choices.listUnavailable).toBe(true);
  });

  it("checks a model against the offered ones", () => {
    const choices = modelChoices({ provider: "anthropic", live: ["claude-a"], evaluated });
    expect(isOfferedModel(choices, "claude-a")).toBe(true);
    expect(isOfferedModel(choices, "claude-new")).toBe(false);
    expect(isOfferedModel(choices, 7)).toBe(false);
  });
});

describe("listProviderModels", () => {
  const KEY = "sk-synthetic-list-key";
  const reply = (body: unknown, ok = true) => ({ ok, json: async () => body });

  it("sends the key only to the provider's list endpoint, in a header", async () => {
    const fetchFn = vi.fn(async () => reply({ data: [{ id: "m1" }, { id: "m2" }] }));
    expect(await listProviderModels("openai", KEY, fetchFn)).toEqual(["m1", "m2"]);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, { headers: object }];
    expect(url).toBe("https://api.openai.com/v1/models");
    expect(url).not.toContain(KEY);
    expect(init.headers).toEqual({ authorization: `Bearer ${KEY}` });
  });

  it("follows Anthropic's pages", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(reply({ data: [{ id: "a" }], has_more: true, last_id: "a" }))
      .mockResolvedValueOnce(reply({ data: [{ id: "b" }], has_more: false, last_id: "b" }));
    expect(await listProviderModels("anthropic", KEY, fetchFn)).toEqual(["a", "b"]);
    expect(fetchFn.mock.calls[1]?.[0]).toContain("after_id=a");
    expect(fetchFn.mock.calls[0]?.[1].headers).toMatchObject({ "x-api-key": KEY });
  });

  it("returns null on a refusal, a bad shape or a thrown error, without the key", async () => {
    expect(await listProviderModels("openai", KEY, async () => reply({}, false))).toBeNull();
    expect(await listProviderModels("openai", KEY, async () => reply({ nope: 1 }))).toBeNull();
    const failing = async () => {
      throw new Error(`boom ${KEY}`);
    };
    expect(await listProviderModels("anthropic", KEY, failing)).toBeNull();
  });
});
