import { EventEmitter } from "node:events";
import { loadTunables } from "@vanilla/core";
import { describe, expect, it, vi } from "vitest";
import {
  checkForNewerRelease,
  updateCheckTimeout,
  updateOnLaunch,
  UPDATE_CHECK_TIMEOUT_ID,
  type CheckDeps,
  type LaunchDeps,
  type NativeUpdater,
  type UpdateCheck,
} from "../src/update-check.js";

const REPO = "owner/repo";
const PAGE = "https://github.com/owner/repo/releases/tag/v1.1.0";

function release(overrides: Record<string, unknown> = {}) {
  return { tag_name: "v1.1.0", html_url: PAGE, draft: false, prerelease: false, ...overrides };
}

function deps(overrides: Partial<CheckDeps> = {}): CheckDeps {
  return {
    currentVersion: "1.0.0",
    isOnline: () => true,
    fetch: vi.fn(async () => Response.json(release())),
    timeoutMs: null,
    repository: REPO,
    ...overrides,
  };
}

describe("checkForNewerRelease", () => {
  it("reports a newer published release with its page", async () => {
    const fetch = vi.fn(async () => Response.json(release()));
    const result = await checkForNewerRelease(deps({ fetch }));
    expect(result).toEqual({ kind: "available", version: "1.1.0", tag: "v1.1.0", pageUrl: PAGE });
    expect(fetch).toHaveBeenCalledWith(
      "https://api.github.com/repos/owner/repo/releases/latest",
      expect.objectContaining({ headers: { accept: "application/vnd.github+json" } }),
    );
  });

  it("does nothing when offline, without touching the network", async () => {
    const fetch = vi.fn();
    expect(await checkForNewerRelease(deps({ isOnline: () => false, fetch }))).toEqual({
      kind: "offline",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports the same or an older release as current", async () => {
    for (const tag of ["v1.0.0", "0.9.0", "1.0.0-rc.1"]) {
      const result = await checkForNewerRelease(
        deps({ fetch: async () => Response.json(release({ tag_name: tag })) }),
      );
      expect(result).toEqual({ kind: "current", latest: tag });
    }
  });

  it("offers the release to a pre-release build of the same version", async () => {
    const result = await checkForNewerRelease(
      deps({ currentVersion: "1.1.0-beta.1", fetch: async () => Response.json(release()) }),
    );
    expect(result.kind).toBe("available");
  });

  it("treats a repository with no releases as nothing to do", async () => {
    const result = await checkForNewerRelease(
      deps({ fetch: async () => new Response("", { status: 404 }) }),
    );
    expect(result).toEqual({ kind: "none-published" });
  });

  it.each<[string, () => Promise<Response>]>([
    ["a server error", async () => new Response("", { status: 503 })],
    ["rate limiting", async () => new Response("", { status: 403 })],
    ["a body that isn't JSON", async () => new Response("<html>", { status: 200 })],
    ["a missing tag", async () => Response.json(release({ tag_name: undefined }))],
    ["a tag that isn't a version", async () => Response.json(release({ tag_name: "nightly" }))],
    ["a draft", async () => Response.json(release({ draft: true }))],
    ["a pre-release", async () => Response.json(release({ prerelease: true }))],
    [
      "a page outside the repository",
      async () => Response.json(release({ html_url: "https://evil.example/" })),
    ],
    ["a JSON array", async () => Response.json([])],
  ])("fails quietly on %s", async (_name, fetch) => {
    const result = await checkForNewerRelease(deps({ fetch }));
    expect(result.kind).toBe("failed");
  });

  it("fails quietly when the network errors", async () => {
    const result = await checkForNewerRelease(
      deps({ fetch: async () => Promise.reject(new TypeError("fetch failed")) }),
    );
    expect(result).toEqual({ kind: "failed", reason: "network error" });
  });

  it("fails when its own version can't be compared, without asking GitHub", async () => {
    const fetch = vi.fn();
    const result = await checkForNewerRelease(deps({ currentVersion: "dev", fetch }));
    expect(result.kind).toBe("failed");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sets no time limit of its own while C110 is unset", async () => {
    const fetch = vi.fn(async () => Response.json(release()));
    await checkForNewerRelease(deps({ fetch, timeoutMs: null }));
    const init = (fetch.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(init.signal).toBeUndefined();
  });

  it("gives up after C110 milliseconds when it is set", async () => {
    vi.useFakeTimers();
    try {
      const fetch: typeof globalThis.fetch = (_url, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)),
        );
      const pending = checkForNewerRelease(deps({ fetch, timeoutMs: 50 }));
      await vi.advanceTimersByTimeAsync(50);
      expect(await pending).toEqual({ kind: "failed", reason: "timed out" });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("updateCheckTimeout", () => {
  it("is null while the register leaves C110 TBD", async () => {
    const tunables = await loadTunables();
    expect(tunables.sourceOf(UPDATE_CHECK_TIMEOUT_ID)).toBe("unset");
    expect(updateCheckTimeout(tunables)).toBeNull();
  });

  it("uses C110 once a value is set", async () => {
    const tunables = (await loadTunables()).forStudent({
      C110: { manual: { value: 1234, setAt: new Date().toISOString() } },
    });
    expect(updateCheckTimeout(tunables)).toBe(1234);
  });
});

const AVAILABLE: UpdateCheck = {
  kind: "available",
  version: "1.1.0",
  tag: "v1.1.0",
  pageUrl: PAGE,
};

class FakeUpdater extends EventEmitter implements NativeUpdater {
  setFeedURL = vi.fn();
  checkForUpdates = vi.fn();
  quitAndInstall = vi.fn();
}

function launch(overrides: Partial<LaunchDeps> = {}) {
  const native = new FakeUpdater();
  const log = vi.fn();
  const base: LaunchDeps = {
    platform: "linux",
    arch: "x64",
    isPackaged: true,
    check: async () => AVAILABLE,
    native,
    prompts: { offerRestart: vi.fn(async () => true), announce: vi.fn(async () => true) },
    openExternal: vi.fn(async () => {}),
    log,
    repository: REPO,
    ...overrides,
  };
  return { ...base, native: base.native as FakeUpdater | null, fake: native, log };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("updateOnLaunch", () => {
  it("on Linux tells the student and opens the release page if they ask", async () => {
    const d = launch({ platform: "linux" });
    await updateOnLaunch(d);
    expect(d.prompts.announce).toHaveBeenCalledWith("1.1.0", PAGE);
    expect(d.openExternal).toHaveBeenCalledWith(PAGE);
    expect(d.fake.setFeedURL).not.toHaveBeenCalled();
  });

  it("opens nothing when the student says later", async () => {
    const d = launch({ prompts: { offerRestart: vi.fn(), announce: vi.fn(async () => false) } });
    await updateOnLaunch(d);
    expect(d.openExternal).not.toHaveBeenCalled();
  });

  it.each(["win32", "darwin"] as const)(
    "on %s downloads with the native updater and offers a restart",
    async (platform) => {
      const d = launch({ platform, arch: "arm64" });
      await updateOnLaunch(d);
      expect(d.fake.setFeedURL).toHaveBeenCalledOnce();
      expect(d.fake.checkForUpdates).toHaveBeenCalledOnce();
      expect(d.prompts.announce).not.toHaveBeenCalled();
      expect(d.prompts.offerRestart).not.toHaveBeenCalled();
      d.fake.emit("update-downloaded");
      await settle();
      expect(d.prompts.offerRestart).toHaveBeenCalledWith("1.1.0");
      expect(d.fake.quitAndInstall).toHaveBeenCalledOnce();
    },
  );

  it("keeps running when the student declines the restart", async () => {
    const d = launch({
      platform: "win32",
      prompts: { offerRestart: vi.fn(async () => false), announce: vi.fn() },
    });
    await updateOnLaunch(d);
    d.fake.emit("update-downloaded");
    await settle();
    expect(d.fake.quitAndInstall).not.toHaveBeenCalled();
  });

  it("falls back to the release page when the native download fails", async () => {
    const d = launch({ platform: "darwin" });
    await updateOnLaunch(d);
    d.fake.emit("error", new Error("Could not get code signature"));
    await settle();
    expect(d.prompts.announce).toHaveBeenCalledWith("1.1.0", PAGE);
    expect(d.prompts.offerRestart).not.toHaveBeenCalled();
  });

  it("falls back to the release page when the native updater can't start", async () => {
    const d = launch({ platform: "win32" });
    d.fake.setFeedURL.mockImplementation(() => {
      throw new Error("Squirrel not found");
    });
    await updateOnLaunch(d);
    expect(d.prompts.announce).toHaveBeenCalled();
  });

  it("only announces in an unpackaged development build", async () => {
    const d = launch({ platform: "darwin", isPackaged: false });
    await updateOnLaunch(d);
    expect(d.fake.setFeedURL).not.toHaveBeenCalled();
    expect(d.prompts.announce).toHaveBeenCalled();
  });

  it.each<UpdateCheck>([
    { kind: "offline" },
    { kind: "none-published" },
    { kind: "current", latest: "v1.0.0" },
    { kind: "failed", reason: "network error" },
  ])("prompts nothing when the check says $kind", async (result) => {
    const d = launch({ platform: "win32", check: async () => result });
    expect(await updateOnLaunch(d)).toEqual(result);
    expect(d.prompts.announce).not.toHaveBeenCalled();
    expect(d.fake.setFeedURL).not.toHaveBeenCalled();
  });

  it("never rejects, even if the check or the prompt throws", async () => {
    const throwing = launch({ check: async () => Promise.reject(new Error("boom")) });
    await expect(updateOnLaunch(throwing)).resolves.toEqual({
      kind: "failed",
      reason: "unexpected error",
    });

    const badPrompt = launch({
      prompts: {
        offerRestart: vi.fn(),
        announce: async () => Promise.reject(new Error("no window")),
      },
    });
    await expect(updateOnLaunch(badPrompt)).resolves.toEqual(AVAILABLE);
    expect(badPrompt.log).toHaveBeenCalledWith("Update prompt failed.");
  });

  it("never opens a page outside the repository's releases", async () => {
    const d = launch({ check: async () => ({ ...AVAILABLE, pageUrl: "https://evil.example/" }) });
    await updateOnLaunch(d);
    expect(d.openExternal).not.toHaveBeenCalled();
  });
});
