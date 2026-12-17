/* global document */
// Real browser smoke test. See packages/ui/README.md for the local harness.
import { createExpressionInput } from "@synapse/ui/expression";

const { field, read } = createExpressionInput("Your answer");
document.body.append(field);
if (field.getAttribute("aria-label") !== "Your answer") throw new Error("Missing label");
field.value = "\\frac{6}{4}";
const answer = read();
if (
  answer.latex !== field.getValue("latex") ||
  JSON.stringify(answer.mathJson) !== '["Divide",6,4]'
)
  throw new Error("Lost the unsimplified answer");

field.value = "\\frac{6}{\\placeholder{}}";
let rejected = false;
try {
  read();
} catch {
  rejected = true;
}
if (!rejected) throw new Error("Accepted a field placeholder");
field.value = "x-y";
if (JSON.stringify(read().mathJson) !== '["Subtract","x","y"]')
  throw new Error("Lost the edited answer");

const result = document.createElement("output");
result.textContent = "Passed";
document.body.append(result);
field.addEventListener("input", () => {
  try {
    result.textContent = JSON.stringify(read());
  } catch {
    result.textContent = "Incomplete";
  }
});
