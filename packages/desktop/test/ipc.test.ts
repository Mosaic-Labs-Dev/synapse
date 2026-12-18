import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import {
  CHANNELS,
  handleRequest,
  IpcRefused,
  keyHandlers,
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
  it("registers exactly the key channels and checks the sender frame", async () => {
    const registered = new Map<string, Parameters<IpcMainLike["handle"]>[1]>();
    registerIpc(
      { handle: (channel, listener) => registered.set(channel, listener) },
      keyHandlers(fakeKeys(), vi.fn()),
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
