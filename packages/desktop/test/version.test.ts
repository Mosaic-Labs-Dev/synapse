import { describe, expect, it } from "vitest";
import { compareVersions, parseVersion } from "../src/version.js";

const v = (text: string) => {
  const parsed = parseVersion(text);
  if (!parsed) throw new Error(`not a version: ${text}`);
  return parsed;
};

describe("parseVersion", () => {
  it("reads plain, v-prefixed, pre-release and build versions", () => {
    expect(parseVersion("1.2.3")).toEqual({ major: 1, minor: 2, patch: 3, pre: [] });
    expect(parseVersion("v0.10.0")).toEqual({ major: 0, minor: 10, patch: 0, pre: [] });
    expect(parseVersion("1.0.0-beta.2+build.7")?.pre).toEqual(["beta", "2"]);
  });

  it.each(["", "1.2", "1.2.3.4", "01.2.3", "latest", "v", "1.2.3-", "desktop-1.0.0"])(
    "rejects %j",
    (text) => expect(parseVersion(text)).toBeNull(),
  );
});

describe("compareVersions", () => {
  it("orders by major, minor then patch numerically", () => {
    expect(compareVersions(v("1.10.0"), v("1.9.9"))).toBeGreaterThan(0);
    expect(compareVersions(v("2.0.0"), v("10.0.0"))).toBeLessThan(0);
    expect(compareVersions(v("v1.2.3"), v("1.2.3"))).toBe(0);
  });

  it("follows the semver pre-release order", () => {
    const order = [
      "1.0.0-alpha",
      "1.0.0-alpha.1",
      "1.0.0-alpha.beta",
      "1.0.0-beta",
      "1.0.0-beta.2",
      "1.0.0-beta.11",
      "1.0.0-rc.1",
      "1.0.0",
    ];
    for (let i = 1; i < order.length; i++) {
      expect(compareVersions(v(order[i - 1]!), v(order[i]!))).toBeLessThan(0);
      expect(compareVersions(v(order[i]!), v(order[i - 1]!))).toBeGreaterThan(0);
    }
  });

  it("ignores build metadata", () => {
    expect(compareVersions(v("1.0.0+a"), v("1.0.0+b"))).toBe(0);
  });
});
