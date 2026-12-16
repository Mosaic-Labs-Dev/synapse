import { describe, expect, it } from "vitest";
import { parseExpressionAnswer } from "@synapse/core/expression";

describe("expression answers", () => {
  it.each([
    [" 6/4 ", ["Divide", 6, 4]],
    ["\\frac{6}{4}", ["Divide", 6, 4]],
    ["b+a", ["Add", "b", "a"]],
    ["x-y", ["Subtract", "x", "y"]],
    ["2+3", ["Add", 2, 3]],
    ["1/0", ["Divide", 1, 0]],
    ["2\\,x", ["InvisibleOperator", 2, "x"]],
    ["\\sqrt{\\,x}", ["Sqrt", ["InvisibleOperator", ["HorizontalSpacing", 3], "x"]]],
    ["x^{\\ 2}", ["Power", "x", 2]],
    ["12.300", 12.3],
  ] as const)("keeps the exact source and raw syntax for %s", (latex, mathJson) => {
    expect(parseExpressionAnswer(latex)).toEqual({ latex, mathJson });
  });

  it.each([
    "",
    " ",
    "{}",
    "6/",
    "x^",
    "x^{ }",
    "x^{{}}",
    "x^{~}",
    "x^{\\ }",
    "x^{\\space}",
    "x_{\\text{}}",
    "x^{\\phantom{4}}",
    "x_{ { } }",
    "\\quad",
    "\\frac{6}{\\,}",
    "\\frac{6}{\\text{ }}",
    "\\sqrt{\\,\\,}",
    "a+()",
    "\\sqrt{}",
    "\\frac{6}{}",
    "\\placeholder{}",
    "a+\\placeholder{12}",
    "\\badcmd",
  ])("rejects incomplete or unsupported input %s", (latex) => {
    expect(() => parseExpressionAnswer(latex)).toThrow(
      /^Enter a complete mathematical expression$/,
    );
  });
});
