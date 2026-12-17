// Separate entry point so reading a question never loads a computer algebra system.
import { ComputeEngine } from "@cortex-js/compute-engine";
import type { MathJsonExpression } from "@cortex-js/compute-engine/math-json";

export interface ExpressionAnswer {
  readonly latex: string;
  readonly mathJson: MathJsonExpression;
}

const engine = new ComputeEngine();

function isSpacing(node: MathJsonExpression): boolean {
  return Array.isArray(node) && node[0] === "HorizontalSpacing";
}

// Ignore spacing within a product, but never count it as a whole operand.
function missingOperand(node: MathJsonExpression): boolean {
  // A root without a radicand can be a bare symbol instead of a Sqrt array.
  if (!Array.isArray(node))
    return (
      node === "Nothing" || node === "Sqrt" || (typeof node === "string" && /^'\s*'$/.test(node))
    );
  if (isSpacing(node) || (node[0] === "Delimiter" && node.length === 1)) return true;
  const operands = Array.from<MathJsonExpression>(node).slice(1);
  if (node[0] !== "InvisibleOperator") return operands.some(missingOperand);
  const factors = operands.filter((item) => !isSpacing(item));
  return !factors.length || factors.some(missingOperand);
}

function unsupportedSource(latex: string): boolean {
  // A TeX comment drops the rest of a line. Keep escaped percent signs.
  if (/(?:^|[^\\])(?:\\\\)*%/.test(latex)) return true;
  // TeX commands can have a single unbraced digit as their argument.
  if (/\\(?:placeholder|[hv]?phantom)(?![a-zA-Z])/.test(latex)) return true;

  // The tokenizer drops controls such as \relax and accepts group aliases.
  // Inspect past those, spacing and styles. Always parse the original source.
  const visible = latex
    .replace(/\\(?:relax|noexpand|obeyspaces|endcsname|(?:math)?strut)(?![a-zA-Z])/g, "")
    .replace(/\\bgroup(?![a-zA-Z])/g, "{")
    .replace(/\\egroup(?![a-zA-Z])/g, "}")
    .replace(/\\(?:[\s,;:!]|(?:enskip|enspace|space|q?quad)(?![a-zA-Z])|text\s*\{\s*\})/g, "")
    .replace(/\\hspace\*?\s*\{[^{}]*\}|\\(?:kern|hskip)\s*[+-]?[\d.]+[a-z]{2}/g, "")
    .replace(/\\color\s*\{[^{}]*\}|\\smash(?![a-zA-Z])(?:\s*\[[bt]*\])?/g, "")
    .replace(/\\(?:display|text|script|scriptscript)style(?![a-zA-Z])/g, "");
  // The parser can join digits across a braced decimal comma, even across {}.
  if (/\d[\s~]*\{[\s~]*,[\s~]*\}[\s~]*\d/.test(visible.replace(/\{[\s~]*\}/g, ""))) return true;
  // An empty font command can become a symbol such as "_upright".
  if (/\\(?:math(?:rm|bf|sf|it|tt|bb|cal|frak|scr|normal)|boldsymbol)\s*\{[\s~]*\}/.test(visible))
    return true;
  // A style declaration can leave a script with no operand.
  if (/(?<!\\)[_^][\s~]*(?=$|\})/.test(visible)) return true;
  // Even nested empty groups in a script can disappear from the raw tree.
  for (const match of visible.matchAll(/[_^]\s*\{/g)) {
    let depth = 1;
    for (let i = match.index + match[0].length; i < visible.length; i++) {
      const token = visible[i]!;
      if (token === "{") depth++;
      else if (token === "}") {
        if (--depth === 0) return true;
      } else if (/[^\s~]/.test(token)) break;
    }
  }
  return false;
}

/** Convert the final field value or literal chat LaTeX. No evaluation or marking. */
export function parseExpressionAnswer(latex: string): ExpressionAnswer {
  const message = "Enter a complete mathematical expression";
  if (typeof latex !== "string" || !latex.trim() || unsupportedSource(latex))
    throw new Error(message);
  try {
    const parsed = engine.parse(latex, { form: "raw" });
    const mathJson = parsed.json;
    if (parsed.isValid && !missingOperand(mathJson)) return { latex, mathJson };
  } catch {
    // A parser error can include the student's source.
  }
  throw new Error(message);
}
