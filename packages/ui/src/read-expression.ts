import { parseExpressionAnswer, type ExpressionAnswer } from "@synapse/core/expression";

interface FieldValue {
  readonly errors: readonly unknown[];
  getValue(format: "latex"): string;
}

export function readExpressionAnswer(field: FieldValue): ExpressionAnswer {
  if (field.errors.length) throw new Error("Check the mathematical expression");
  return parseExpressionAnswer(field.getValue("latex"));
}
