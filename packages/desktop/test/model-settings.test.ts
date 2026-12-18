import { describe, expect, it } from "vitest";
import { ModelSettings, parseSettings, type ModelSettingsFile } from "../src/model-settings.js";

function memoryFile(initial: string | null = null) {
  const file = { text: initial };
  const api: ModelSettingsFile = {
    read: async () => file.text,
    write: async (text) => {
      file.text = text;
    },
  };
  return { file, api };
}

describe("ModelSettings", () => {
  it("defaults to Anthropic with no saved models", async () => {
    expect(await new ModelSettings(memoryFile().api).get()).toEqual({
      provider: "anthropic",
      models: {},
    });
  });

  it("keeps a model choice per provider", async () => {
    const { api } = memoryFile();
    const settings = new ModelSettings(api);
    await settings.setModel("anthropic", "a");
    await settings.setModel("openai", "b");
    await settings.setProvider("anthropic");
    expect(await settings.get()).toEqual({
      provider: "anthropic",
      models: { anthropic: "a", openai: "b" },
    });
  });

  it("ignores unknown providers and non-string models in a damaged file", () => {
    expect(
      parseSettings('{"provider":"x","models":{"anthropic":3,"openai":"m","other":"z"}}'),
    ).toEqual({ provider: "anthropic", models: { openai: "m" } });
    expect(parseSettings("not json")).toEqual({ provider: "anthropic", models: {} });
  });

  it("writes no key: the file holds only provider and model IDs", async () => {
    const { file, api } = memoryFile();
    const settings = new ModelSettings(api);
    await settings.setModel("openai", "gpt-6.2-sol");
    expect(Object.keys(JSON.parse(file.text!) as object).sort()).toEqual(["models", "provider"]);
  });
});
