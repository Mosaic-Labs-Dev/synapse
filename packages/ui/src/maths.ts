import { renderToString } from "katex";

function literal(source: string): string {
  return source.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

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
      // Refuse links, external images and HTML extensions. A plain false can
      // leave just the command name in the output, losing the original source.
      trust: () => {
        throw new Error("Untrusted LaTeX command");
      },
    });
  } catch {
    // Parse errors can themselves contain markup from the expression.
    content = `<code>${literal(latex)}</code>`;
  }
  return `<${tag} class="synapse-maths">${content}</${tag}>`;
}
