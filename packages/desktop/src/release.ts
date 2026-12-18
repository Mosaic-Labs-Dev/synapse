// Where the desktop app looks for new versions: this repository's GitHub
// Releases. A fork that publishes its own builds changes this one line.

export const RELEASE_REPOSITORY = "Mosaic-Labs-Dev/vanilla";

/** GitHub's REST endpoint for the newest published, non-draft, non-prerelease release. */
export function latestReleaseApiUrl(repository: string = RELEASE_REPOSITORY): string {
  return `https://api.github.com/repos/${repository}/releases/latest`;
}

/** The release page a student is sent to. Only pages of this repository are accepted. */
export function isReleasePageUrl(url: string, repository: string = RELEASE_REPOSITORY): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === "https:" &&
    parsed.host === "github.com" &&
    parsed.username === "" &&
    parsed.password === "" &&
    parsed.pathname.startsWith(`/${repository}/releases/`)
  );
}

/**
 * Where Electron's built-in updater downloads a release from (Windows and
 * macOS only). Publishing these files is not automated yet; see the package
 * README for the files each release must carry.
 */
export function nativeFeed(
  platform: "win32" | "darwin",
  tag: string,
  arch: string,
  repository: string = RELEASE_REPOSITORY,
): { url: string; serverType?: "json" } {
  const base = `https://github.com/${repository}/releases/download/${encodeURIComponent(tag)}`;
  // Squirrel.Windows reads RELEASES and the .nupkg files from a directory URL.
  if (platform === "win32") return { url: base };
  // Squirrel.Mac reads a static JSON file listing the release's zip.
  return { url: `${base}/darwin-${arch}-update.json`, serverType: "json" };
}
