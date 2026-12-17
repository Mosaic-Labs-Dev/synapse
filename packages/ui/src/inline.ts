import { readFileSync } from "node:fs";

function asset(name: string): Buffer {
  return readFileSync(new URL(`../assets/${name}`, import.meta.url));
}

let cached: string | undefined;

/** An opt-in Node entry point for hosts that need a self-contained stylesheet. */
export function inlineTokenCss(): string {
  if (cached) return cached;

  const css = asset("tokens.css").toString();
  const notice = asset("latin-modern/GUST-FONT-LICENSE.TXT");
  // Only substitute this package's static, relative asset references.
  const localUrl = /url\("((?:[a-z-]+\/)?[a-z0-9-]+\.(otf|png))"\)/g;
  const embedded = css.replaceAll(localUrl, (_, name, type) => {
    const mime = type === "otf" ? "font/otf" : "image/png";
    return `url("data:${mime};base64,${asset(name).toString("base64")}")`;
  });
  cached = `/*\n${notice}*/\n${embedded}`;
  return cached;
}

/** Static files for a local browser adapter. The JS is served as a module, never evaluated here. */
export function studyAssets(): { css: string; module: string } {
  return { css: asset("study.css").toString(), module: asset("study.mjs").toString() };
}
