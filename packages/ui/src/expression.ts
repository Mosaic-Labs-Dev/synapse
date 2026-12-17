import { MathfieldElement } from "mathlive";
import { readExpressionAnswer } from "./read-expression.js";

/** Attach the returned field to the document and call read on submission. */
export function createExpressionInput(label: string) {
  if (!label.trim()) throw new Error("Give the expression field a label");
  MathfieldElement.fontsDirectory = "/fonts";
  MathfieldElement.soundsDirectory = null;
  const field = new MathfieldElement();
  field.setAttribute("aria-label", label);
  return { field, read: () => readExpressionAnswer(field) };
}
