import { expect, it, vi } from "vitest";
import { readExpressionAnswer } from "../src/read-expression.js";

it("reads the field's latest LaTeX on each submission", () => {
  const getValue = vi.fn().mockReturnValueOnce("\\frac64").mockReturnValueOnce("x-y");
  const field = { getValue, errors: [] };
  expect(readExpressionAnswer(field)).toEqual({ latex: "\\frac64", mathJson: ["Divide", 6, 4] });
  expect(readExpressionAnswer(field)).toEqual({ latex: "x-y", mathJson: ["Subtract", "x", "y"] });
  expect(getValue.mock.calls).toEqual([["latex"], ["latex"]]);
});

it("checks field errors before converting, and rejects unfinished fractions", () => {
  const getValue = vi.fn(() => "\\frac{6}{\\placeholder{}}");
  expect(() => readExpressionAnswer({ getValue, errors: [{}] })).toThrow("Check");
  expect(getValue).not.toHaveBeenCalled();
  expect(() => readExpressionAnswer({ getValue, errors: [] })).toThrow("complete");
});
