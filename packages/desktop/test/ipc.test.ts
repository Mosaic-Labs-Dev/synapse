import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import {
  CHANNELS,
  handleRequest,
  IpcRefused,
  hostHandlers,
  keyHandlers,
  settingsHandlers,
  registerIpc,
  type IpcMainLike,
} from "../src/ipc.js";
import type { KeyStore } from "../src/key-store.js";

const KEY = "sk-synthetic-ipc-key";
const PAGE = "vanilla://app/";

function fakeKeys(saveResult: Awaited<ReturnType<KeyStore["save"]>> = { ok: true }) {
  return {
    status: vi.fn(async () => ({ saved: true, secureStorage: true as const })),
    save: vi.fn(async () => saveResult),
    remove: vi.fn(async () => {}),
  };
}

function fakeSettings(
  saved: { provider: "anthropic" | "openai"; models: Record<string, string> } = {
    provider: "anthropic",
    models: {},
  },
) {
  const state = structuredClone(saved);
  return {
    settings: {
      get: vi.fn(async () => structuredClone(state)),
      setProvider: vi.fn(async (provider: "anthropic" | "openai") => {
        state.provider = provider;
      }),
      setModel: vi.fn(async (provider: "anthropic" | "openai", model: string) => {
        state.models[provider] = model;
      }),
    },
    fetch: vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ id: "claude-opus-5-5" }, { id: "claude-new" }] }),
    })),
  };
}

describe("handleRequest", () => {
  it("runs the key operations for the app's own pages", async () => {
    const keys = fakeKeys();
    const handlers = keyHandlers(keys, vi.fn());
    expect(await handleRequest(handlers, CHANNELS.keyStatus, PAGE, [])).toEqual({
      saved: true,
      secureStorage: true,
    });
    expect(await handleRequest(handlers, CHANNELS.keySave, PAGE, [KEY])).toEqual({ ok: true });
    expect(keys.save).toHaveBeenCalledWith(KEY);
    expect(await handleRequest(handlers, CHANNELS.keyRemove, PAGE, [])).toEqual({ ok: true });
    expect(keys.remove).toHaveBeenCalledOnce();
  });

  it("never sends the saved key back", async () => {
    const handlers = keyHandlers(fakeKeys(), vi.fn());
    for (const [channel, args] of [
      [CHANNELS.keyStatus, []],
      [CHANNELS.keySave, [KEY]],
      [CHANNELS.keyRemove, []],
    ] as const) {
      expect(JSON.stringify(await handleRequest(handlers, channel, PAGE, [...args]))).not.toContain(
        KEY,
      );
    }
  });

  it.each([
    undefined,
    "",
    "https://evil.example/",
    "file:///tmp/page.html",
    "vanilla://other/",
    "devtools://devtools/",
  ])("refuses requests from %j", async (sender) => {
    const keys = fakeKeys();
    await expect(
      handleRequest(keyHandlers(keys, vi.fn()), CHANNELS.keySave, sender, [KEY]),
    ).rejects.toBeInstanceOf(IpcRefused);
    expect(keys.save).not.toHaveBeenCalled();
  });

  it("refuses unknown channels, including inherited names", async () => {
    const handlers = keyHandlers(fakeKeys(), vi.fn());
    for (const channel of ["vanilla:key-read", "toString", "__proto__"]) {
      await expect(handleRequest(handlers, channel, PAGE, [])).rejects.toThrow("unknown channel");
    }
  });

  it("refuses the wrong number of arguments without echoing them", async () => {
    const keys = fakeKeys();
    const handlers = keyHandlers(keys, vi.fn());
    const refusal = handleRequest(handlers, CHANNELS.keySave, PAGE, [KEY, "extra"]);
    await expect(refusal).rejects.toThrow("wrong number of arguments");
    await refusal.catch((error: Error) => expect(error.message).not.toContain(KEY));
    await expect(handleRequest(handlers, CHANNELS.keyStatus, PAGE, ["x"])).rejects.toThrow();
    expect(keys.save).not.toHaveBeenCalled();
  });

  it("logs and reports a failed save without the key", async () => {
    const log = vi.fn();
    const handlers = keyHandlers(
      fakeKeys({ ok: false, reason: "unverified-credential-store" }),
      log,
    );
    const reply = await handleRequest(handlers, CHANNELS.keySave, PAGE, [KEY]);
    expect(reply).toEqual({ ok: false, message: expect.stringContaining("not saved") });
    expect(log).toHaveBeenCalledWith("API key not saved: unverified-credential-store.");
    expect(JSON.stringify([reply, log.mock.calls])).not.toContain(KEY);
  });
});

describe("registerIpc", () => {
  it("registers exactly the host channels and checks the sender frame", async () => {
    const registered = new Map<string, Parameters<IpcMainLike["handle"]>[1]>();
    registerIpc(
      { handle: (channel, listener) => registered.set(channel, listener) },
      hostHandlers({ ...fakeKeys(), read: vi.fn(async () => null) }, vi.fn(), fakeSettings()),
    );
    expect([...registered.keys()].sort()).toEqual(Object.values(CHANNELS).sort());
    const status = registered.get(CHANNELS.keyStatus)!;
    await expect(status({ senderFrame: { url: PAGE } })).resolves.toBeTruthy();
    await expect(status({ senderFrame: null })).rejects.toBeInstanceOf(IpcRefused);
  });
});

describe("preload script", () => {
  it("invokes exactly the channels the host handles", async () => {
    const source = await readFile(new URL("../src/preload.cts", import.meta.url), "utf8");
    const invoked = [...source.matchAll(/invoke\("([^"]+)"/g)].map((match) => match[1]);
    expect(invoked.sort()).toEqual(Object.values(CHANNELS).sort());
    expect(source).not.toMatch(/\bsend\(|\bon\(|\bsendSync\(/);
  });
});

describe("settings channels", () => {
  const withKeys = (read: string | null = KEY) => ({
    ...fakeKeys(),
    read: vi.fn(async () => read),
  });

  it("offers only the default while no model has been evaluated, and never returns the key", async () => {
    const fake = fakeSettings();
    const handlers = settingsHandlers({ keys: withKeys(), ...fake });
    const reply = await handleRequest(handlers, CHANNELS.settingsGet, PAGE, []);
    expect(reply).toMatchObject({
      provider: "anthropic",
      options: [{ id: "claude-opus-5-5", isDefault: true }],
      selected: "claude-opus-5-5",
      keySaved: true,
    });
    expect(JSON.stringify(reply)).not.toContain(KEY);
    // The key reached only the list call, in a header.
    const [url, init] = fake.fetch.mock.calls[0] as unknown as [string, { headers: object }];
    expect(url.startsWith("https://api.anthropic.com/v1/models")).toBe(true);
    expect(JSON.stringify(init)).toContain(KEY);
  });

  it("makes no list call without a saved key", async () => {
    const fake = fakeSettings();
    const keys = {
      ...withKeys(null),
      status: vi.fn(async () => ({ saved: false, secureStorage: true as const })),
    };
    const reply = await handleRequest(
      settingsHandlers({ keys, ...fake }),
      CHANNELS.settingsGet,
      PAGE,
      [],
    );
    expect(fake.fetch).not.toHaveBeenCalled();
    expect(reply).toMatchObject({ keySaved: false, listUnavailable: true });
  });

  it("saves only a model the dropdown offers, and only a known provider", async () => {
    const fake = fakeSettings();
    const handlers = settingsHandlers({ keys: withKeys(), ...fake });
    expect(await handleRequest(handlers, CHANNELS.settingsModel, PAGE, ["claude-new"])).toEqual({
      ok: false,
    });
    expect(await handleRequest(handlers, CHANNELS.settingsModel, PAGE, [42])).toEqual({
      ok: false,
    });
    expect(fake.settings.setModel).not.toHaveBeenCalled();
    await handleRequest(handlers, CHANNELS.settingsModel, PAGE, ["claude-opus-5-5"]);
    expect(fake.settings.setModel).toHaveBeenCalledWith("anthropic", "claude-opus-5-5");
    expect(await handleRequest(handlers, CHANNELS.settingsProvider, PAGE, ["other"])).toEqual({
      ok: false,
    });
    await handleRequest(handlers, CHANNELS.settingsProvider, PAGE, ["openai"]);
    expect(fake.settings.setProvider).toHaveBeenCalledWith("openai");
  });

  it("falls back to the default and says so when the saved model is no longer offered", async () => {
    const fake = fakeSettings({ provider: "anthropic", models: { anthropic: "claude-retired" } });
    const reply = await handleRequest(
      settingsHandlers({ keys: withKeys(), ...fake }),
      CHANNELS.settingsGet,
      PAGE,
      [],
    );
    expect(reply).toMatchObject({ selected: "claude-opus-5-5", fellBack: true });
  });

  it("refuses settings requests from other pages", async () => {
    const handlers = settingsHandlers({ keys: withKeys(), ...fakeSettings() });
    await expect(
      handleRequest(handlers, CHANNELS.settingsGet, "https://evil.example/", []),
    ).rejects.toBeInstanceOf(IpcRefused);
  });
});
