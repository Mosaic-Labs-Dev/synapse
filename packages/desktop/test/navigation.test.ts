import { describe, expect, it } from "vitest";
import { APP_HOME, externalUrl, isAppUrl } from "../src/navigation.js";
import { isReleasePageUrl, latestReleaseApiUrl, nativeFeed } from "../src/release.js";

describe("isAppUrl", () => {
  it("accepts the app's own pages", () => {
    expect(isAppUrl(APP_HOME)).toBe(true);
    expect(isAppUrl("vanilla://app/course?id=1#top")).toBe(true);
  });

  it.each([
    "https://app/",
    "vanilla://other/",
    "vanilla://user@app/",
    "file:///etc/passwd",
    "http://localhost:3000/",
    "javascript:alert(1)",
    "",
    "not a url",
  ])("refuses %j", (url) => expect(isAppUrl(url)).toBe(false));
});

describe("externalUrl", () => {
  it("passes https links to the browser", () => {
    expect(externalUrl("https://example.org/a?b=c")).toBe("https://example.org/a?b=c");
  });

  it.each([
    "http://example.org/",
    "file:///tmp/x",
    "javascript:alert(1)",
    "vanilla://app/",
    "https://u:p@example.org/",
    "nonsense",
  ])("opens nothing for %j", (url) => expect(externalUrl(url)).toBeNull());
});

describe("release locations", () => {
  it("asks GitHub for the latest release of the repository", () => {
    expect(latestReleaseApiUrl("owner/repo")).toBe(
      "https://api.github.com/repos/owner/repo/releases/latest",
    );
  });

  it("only accepts release pages of the repository", () => {
    expect(
      isReleasePageUrl("https://github.com/owner/repo/releases/tag/v1.0.0", "owner/repo"),
    ).toBe(true);
    expect(
      isReleasePageUrl("https://github.com/other/repo/releases/tag/v1.0.0", "owner/repo"),
    ).toBe(false);
    expect(isReleasePageUrl("http://github.com/owner/repo/releases/tag/v1.0.0", "owner/repo")).toBe(
      false,
    );
    expect(
      isReleasePageUrl("https://github.com.evil.example/owner/repo/releases/", "owner/repo"),
    ).toBe(false);
    expect(isReleasePageUrl("https://x@github.com/owner/repo/releases/", "owner/repo")).toBe(false);
    expect(isReleasePageUrl("https://github.com/owner/repo/issues/1", "owner/repo")).toBe(false);
    expect(isReleasePageUrl("not a url", "owner/repo")).toBe(false);
  });

  it("points the native updater at the release's files", () => {
    expect(nativeFeed("win32", "v1.2.0", "x64", "owner/repo")).toEqual({
      url: "https://github.com/owner/repo/releases/download/v1.2.0",
    });
    expect(nativeFeed("darwin", "v1.2.0", "arm64", "owner/repo")).toEqual({
      url: "https://github.com/owner/repo/releases/download/v1.2.0/darwin-arm64-update.json",
      serverType: "json",
    });
  });
});
