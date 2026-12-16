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
  if (!Array.isArray(node))
    return node === "Nothing" || (typeof node === "string" && /^'\s*'$/.test(node));
  if (isSpacing(node) || (node[0] === "Delimiter" && node.length === 1)) return true;
  const operands = Array.from<MathJsonExpression>(node).slice(1);
  if (node[0] !== "InvisibleOperator") return operands.some(missingOperand);
  const factors = operands.filter((item) => !isSpacing(item));
  return !factors.length || factors.some(missingOperand);
}

// Even nested empty groups in a script can disappear from the raw tree.
function emptyScript(latex: string): boolean {
  const visible = latex.replace(/\\(?:\s|space\b|text\s*\{\s*\})/g, "");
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
  // Raw parsing can silently drop an empty script or use a placeholder's hint.
  if (
    typeof latex !== "string" ||
    !latex.trim() ||
    /\\(?:placeholder|[hv]?phantom)\b/.test(latex) ||
    emptyScript(latex)
  )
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
