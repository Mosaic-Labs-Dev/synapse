import { readFileSync } from "node:fs";
import { renderMaths } from "./maths.js";

/** Static packaged resources. The host chooses artwork, audio delivery and data access.
 * The view and its controller have no dependency on Hono or the learner store. */
function asset(file: string) {
  return readFileSync(new URL("../assets/" + file, import.meta.url), "utf8");
}

export const courseView = {
  html: asset("course.html"),
  css: asset("course.css") + "\n" + asset("maths.css") + "\n" + asset("figure.css"),
  figure: asset("figure.mjs"),
  module: asset("course.mjs"),
  sound: new URL("../assets/still-room.mp3", import.meta.url),
};

/** Only explicit LaTeX delimiters opt in. Keep every other character as text,
 * including HTML in an uploaded passage. Never parse prices or guess at prose. */
export function courseParts(text: string) {
  const parts: (string | { maths: string })[] = [];
  const opening = /\\[([]/g;
  let start = 0;
  let match;
  while ((match = opening.exec(text))) {
    const inline = match[0] === "\\(";
    const end = text.indexOf(inline ? "\\)" : "\\]", opening.lastIndex);
    if (end < 0) break;
    parts.push(text.slice(start, match.index), {
      maths: renderMaths(text.slice(opening.lastIndex, end), inline ? "inline" : "display"),
    });
    start = opening.lastIndex = end + 2;
  }
  if (!parts.length) return undefined;
  parts.push(text.slice(start));
  return parts;
}
