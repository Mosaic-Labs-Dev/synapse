// Update on open (ADR-0075): once per launch, ask GitHub Releases whether a
// newer version is out. On Windows and macOS a packaged app downloads it with
// Electron's built-in updater and offers a restart. Everywhere else (Linux,
// or an unpackaged development build) the student is told a new version is
// out and can open its release page.
//
// The check never blocks opening the app and never throws: it is skipped
// when offline, and any failure is logged and dropped.

import type { Tunables } from "@vanilla/core";
import {
  isReleasePageUrl,
  latestReleaseApiUrl,
  nativeFeed,
  RELEASE_REPOSITORY,
} from "./release.js";
import { compareVersions, parseVersion } from "./version.js";

/** Register ID of the update check time limit (docs/parameters.md#c110). */
export const UPDATE_CHECK_TIMEOUT_ID = "C110";

export type UpdateCheck =
  | { kind: "offline" }
  | { kind: "none-published" }
  | { kind: "current"; latest: string }
  | { kind: "available"; version: string; tag: string; pageUrl: string }
  | { kind: "failed"; reason: string };

export interface CheckDeps {
  currentVersion: string;
  isOnline: () => boolean;
  fetch: typeof fetch;
  /** Milliseconds, or null for no time limit of the check's own (C110 unset). */
  timeoutMs: number | null;
  repository?: string;
}

/** C110 in milliseconds, or null while the register leaves it TBD. */
export function updateCheckTimeout(tunables: Tunables): number | null {
  return tunables.sourceOf(UPDATE_CHECK_TIMEOUT_ID) === "unset"
    ? null
    : tunables.number(UPDATE_CHECK_TIMEOUT_ID);
}

export async function checkForNewerRelease(deps: CheckDeps): Promise<UpdateCheck> {
  const repository = deps.repository ?? RELEASE_REPOSITORY;
  const current = parseVersion(deps.currentVersion);
  if (!current) return { kind: "failed", reason: "the app's own version is not a release version" };
  if (!deps.isOnline()) return { kind: "offline" };

  let response: Response;
  try {
    response = await deps.fetch(latestReleaseApiUrl(repository), {
      headers: { accept: "application/vnd.github+json" },
      ...(deps.timeoutMs === null ? {} : { signal: AbortSignal.timeout(deps.timeoutMs) }),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return { kind: "failed", reason: timedOut ? "timed out" : "network error" };
  }
  if (response.status === 404) return { kind: "none-published" };
  if (!response.ok) return { kind: "failed", reason: `GitHub answered ${response.status}` };

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { kind: "failed", reason: "the release information is not JSON" };
  }
  const release = readRelease(body, repository);
  if (!release) return { kind: "failed", reason: "the release information is incomplete" };
  const latest = parseVersion(release.tag);
  if (!latest) return { kind: "failed", reason: "the latest release tag is not a version" };

  if (compareVersions(latest, current) <= 0) return { kind: "current", latest: release.tag };
  return {
    kind: "available",
    version: `${latest.major}.${latest.minor}.${latest.patch}${latest.pre.length ? `-${latest.pre.join(".")}` : ""}`,
    tag: release.tag,
    pageUrl: release.pageUrl,
  };
}

function readRelease(body: unknown, repository: string): { tag: string; pageUrl: string } | null {
  if (typeof body !== "object" || body === null) return null;
  const { tag_name: tag, html_url: pageUrl, draft, prerelease } = body as Record<string, unknown>;
  if (typeof tag !== "string" || typeof pageUrl !== "string") return null;
  if (draft === true || prerelease === true) return null;
  if (!isReleasePageUrl(pageUrl, repository)) return null;
  return { tag, pageUrl };
}

/** The parts of Electron's autoUpdater this flow uses. */
export interface NativeUpdater {
  setFeedURL(options: { url: string; serverType?: "json" | "default" }): void;
  checkForUpdates(): void;
  quitAndInstall(): void;
  once(event: "update-downloaded", listener: () => void): unknown;
  once(event: "error", listener: (error: Error) => void): unknown;
}

/** How the student is told. Each returns whether they accepted. */
export interface UpdatePrompts {
  /** A downloaded update is ready: restart now? */
  offerRestart(version: string): Promise<boolean>;
  /** A new version is out: open its release page? */
  announce(version: string, pageUrl: string): Promise<boolean>;
}

export interface LaunchDeps {
  platform: NodeJS.Platform;
  arch: string;
  /** False in development builds, which the native updater cannot replace. */
  isPackaged: boolean;
  check: () => Promise<UpdateCheck>;
  native: NativeUpdater | null;
  prompts: UpdatePrompts;
  openExternal: (url: string) => Promise<void>;
  log: (message: string) => void;
  repository?: string;
}

/** Runs the whole update-on-open flow. Resolves with the check result; never rejects. */
export async function updateOnLaunch(deps: LaunchDeps): Promise<UpdateCheck> {
  let result: UpdateCheck;
  try {
    result = await deps.check();
  } catch {
    result = { kind: "failed", reason: "unexpected error" };
  }
  if (result.kind === "failed") deps.log(`Update check failed: ${result.reason}.`);
  if (result.kind !== "available") return result;

  deps.log(`Version ${result.version} is available.`);
  const { platform, native } = deps;
  if ((platform === "win32" || platform === "darwin") && deps.isPackaged && native) {
    try {
      downloadNatively(deps, native, platform, result);
      return result;
    } catch {
      deps.log("Update download could not start; showing the release page instead.");
    }
  }
  try {
    await announce(deps, result);
  } catch {
    deps.log("Update prompt failed.");
  }
  return result;
}

function downloadNatively(
  deps: LaunchDeps,
  native: NativeUpdater,
  platform: "win32" | "darwin",
  release: Extract<UpdateCheck, { kind: "available" }>,
): void {
  let settled = false;
  native.once("update-downloaded", () => {
    if (settled) return;
    settled = true;
    deps.prompts
      .offerRestart(release.version)
      .then((restart) => {
        if (restart) native.quitAndInstall();
      })
      .catch(() => deps.log("Update prompt failed."));
  });
  native.once("error", () => {
    if (settled) return;
    settled = true;
    // The download failed (unsigned build, missing feed file, network): fall
    // back to pointing at the release page.
    deps.log("Update download failed; showing the release page instead.");
    void announce(deps, release).catch(() => deps.log("Update prompt failed."));
  });
  native.setFeedURL(nativeFeed(platform, release.tag, deps.arch, deps.repository));
  native.checkForUpdates();
}

async function announce(
  deps: LaunchDeps,
  release: Extract<UpdateCheck, { kind: "available" }>,
): Promise<void> {
  const open = await deps.prompts.announce(release.version, release.pageUrl);
  if (open && isReleasePageUrl(release.pageUrl, deps.repository)) {
    await deps.openExternal(release.pageUrl);
  }
}
