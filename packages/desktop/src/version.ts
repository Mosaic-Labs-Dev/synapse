// Release version parsing and ordering, following Semantic Versioning 2.0.0
// precedence rules (https://semver.org/#spec-item-11). Build metadata is ignored.

export interface Version {
  major: number;
  minor: number;
  patch: number;
  /** Pre-release identifiers, such as ["beta", "2"]. Empty for a release. */
  pre: string[];
}

const PATTERN =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Parses "1.2.3", "v1.2.3" or "1.2.3-beta.1". Returns null for anything else. */
export function parseVersion(text: string): Version | null {
  const match = PATTERN.exec(text.trim());
  if (!match) return null;
  const [, major, minor, patch, pre] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    pre: pre ? pre.split(".") : [],
  };
}

/** Negative if a comes before b, positive if after, 0 if equal in precedence. */
export function compareVersions(a: Version, b: Version): number {
  for (const key of ["major", "minor", "patch"] as const) {
    if (a[key] !== b[key]) return a[key] - b[key];
  }
  // A release ranks above any pre-release of the same version.
  if (a.pre.length === 0 || b.pre.length === 0) return b.pre.length - a.pre.length;
  const length = Math.min(a.pre.length, b.pre.length);
  for (let i = 0; i < length; i++) {
    const order = compareIdentifier(a.pre[i]!, b.pre[i]!);
    if (order !== 0) return order;
  }
  return a.pre.length - b.pre.length;
}

function compareIdentifier(a: string, b: string): number {
  const numeric = /^\d+$/;
  const aNum = numeric.test(a);
  const bNum = numeric.test(b);
  if (aNum && bNum) return Number(a) - Number(b);
  // Numeric identifiers rank below alphanumeric ones.
  if (aNum !== bNum) return aNum ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
