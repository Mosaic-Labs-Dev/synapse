import { readFileSync } from "node:fs";

function asset(name: string): Buffer {
  return readFileSync(new URL(`../assets/${name}`, import.meta.url));
}

let cached: string | undefined;

/** An opt-in Node entry point for hosts that need a self-contained stylesheet. */
export function inlineTokenCss(): string {
  if (cached) return cached;

  const css = asset("tokens.css").toString();
  const notices = ["bodoni-moda", "dm-sans"].map((family) => `/*\n${asset(`${family}/OFL.txt`)}*/`);
  // Only substitute this package's static, relative asset references.
  const localUrl = /url\("((?:[a-z-]+\/)?[a-z0-9-]+\.(woff2|png))"\)/g;
  const embedded = css.replaceAll(localUrl, (_, name, type) => {
    const mime = type === "woff2" ? "font/woff2" : "image/png";
    return `url("data:${mime};base64,${asset(name).toString("base64")}")`;
  });
  cached = [...notices, embedded].join("\n");
  return cached;
}
