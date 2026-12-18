import { renderToString } from "katex";

function literal(source: string): string {
  return source.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// Inspect KaTeX's generated tags after macro expansion. MathML Core can
// silently drop enclosures, table rules and variants other than "normal".
// A \rule uses a coloured space that our theme would make invisible.
const unsupportedLayout =
  /<menclose\b|<mspace\b[^>]* mathbackground=| mathvariant="(?!normal")| (?:row|column)lines="/;

/** An HTML fragment for one bare LaTeX expression, as returned by the equation field.
 * Insert it in element content only. Keep surrounding prose separate (ADR-0104). */
export function renderMaths(latex: string, mode: "inline" | "display"): string {
  const display = mode === "display";
  const tag = display ? "div" : "span";
  let content: string;
  try {
    content = renderToString(latex, {
      output: "mathml",
      displayMode: display,
      strict: "error",
      throwOnError: true,
      // MathLive 0.111.4 shortcut expansions. KaTeX may mutate this map
      // for global definitions, so each expression gets a fresh copy.
      macros: {
        "\\differentialD": "\\mathrm{d}",
        "\\exponentialE": "\\mathrm{e}",
        "\\imaginaryI": "\\mathrm{i}",
      },
      // Refuse links, external images and HTML extensions. A plain false can
      // leave just the command name in the output, losing the original source.
      trust: () => {
        throw new Error("Untrusted LaTeX command");
      },
    });
    if (unsupportedLayout.test(content)) throw new Error("Unsupported MathML layout");
  } catch {
    // Parse errors can themselves contain markup from the expression.
    content = `<code>${literal(latex)}</code>`;
  }
  return `<${tag} class="vanilla-maths">${content}</${tag}>`;
}

/** Prose with maths: only explicit LaTeX delimiters, \\( \\) inline and \\[ \\] display,
 * opt in. Every other character stays text, including HTML in an uploaded passage.
 * Returns undefined when the text has no complete delimited expression. */
export function mathsParts(text: string): (string | { maths: string })[] | undefined {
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
