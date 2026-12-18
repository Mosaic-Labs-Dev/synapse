# What can an expression check tell us about a mark?

[Research #445](https://github.com/Mosaic-Labs-Dev/vanilla/issues/445) for [#105](https://github.com/Mosaic-Labs-Dev/vanilla/issues/105) · [Proposed ADR-0129](../decisions/0129-equivalence-confidence.md) · [C86](../parameters.md#c86) and [C87](../parameters.md#c87)

**Keep `markingConfidence` unset for every expression outcome.** On the constructed cases below, copying the engine's verdict into a binary mark would have rejected three of nine credited answers. Even a sound proof about a parsed expression leaves open whether the parser preserved the answer and whether the comparison settles the rubric. There is no measured confidence for the whole process.

## Proposed routing

First preserve the source and check the question, key, interpretation, domain before simplification, units, permitted forms and numerical allowances under [C79](../parameters.md#c79) and [ADR-0115](../decisions/0115-expression-equivalence.md). Apply the table to **one binary criterion**. The fractions below mean all or none of that criterion's credit. They determine the [item score](../decisions/0039-per-item-marking.md) only if they settle the entire part.

| Evidence | Credit supported | Next step |
| --- | --- | --- |
| `identical` from sampling, or an unknown proof method | Unresolved | Seek an exact check on the required domain or apply the explicit scheme rule. |
| Verified identity or a verified match to an accepted alternative | 1 if all conditions hold | Keep the justification. Check requirements such as showing work separately. |
| `different` with a verified counterexample | 0 only if the scheme requires identity and all permissible alternatives have been ruled out | Verify the point belongs to the required set and re-evaluate the original expressions there. Check any difference against permitted allowances. |
| `different` without a usable point | Unresolved unless another check proves the mismatch | For example, compare exact constants directly against an explicit range. An out-of-domain witness proves nothing about equality on the required set. |
| `undecided` or checker failure | Unresolved | Retain the reason and refer the original work for review. |
| Blank, invalid or ambiguously parsed input | Unresolved | Offer correction before submission. After submission preserve the original for review. Route an invalid key to the author. |

Keep method, unit, partial and follow-through credit independent where the scheme permits. If a key or mark is disputed, preserve the first result and refer affected and dependent parts for independent adjudication ([#146](https://github.com/Mosaic-Labs-Dev/vanilla/issues/146), [#489](https://github.com/Mosaic-Labs-Dev/vanilla/issues/489)). Never turn a parser failure into a recorded learner failure.

Test a **model hand-off for advice only** when the original work, assumptions and scheme can be represented faithfully and the unresolved question concerns the reasoning or acceptable form. Hide the first verdict and objection on the first pass. Have a reviewer consider those separately. Missing evidence, a disputed key or conflicting judgements require human review. Keep unresolved work pending if nobody can check it. This routing is a proposal. Its cost, coverage and benefit remain unverified.

## What changes with the denominator?

We reran the [#444 controls and labels](444-expression-equivalence.md#hand-labelled-controls) with Python 3 and SymPy 1.14.0. They are constructed variants of the 2024 GATE DA Q35 and 2025 IPhO Q1–3 criteria. The #444 analysis assigned labels from the published criteria. There were no independent examiner awards on these variants. We used the twelve numeric and eight symbolic comparisons separately.

These columns ask how often an **emitted** decision agreed with the label. From each [replay tuple](444-expression-equivalence.md#replay), subtract false rejections and unresolved positives from all positives to get true accepts. Do the converse for true rejects. Count the labels of `None` results in the replay to split abstentions by class.

| Replayed rule | Credited / accepted | Uncredited / rejected | Resolved / all |
| --- | ---: | ---: | ---: |
| Fixed absolute comparison | 3/7 | 3/5 | 12/12 |
| WeBWorK PG arithmetic approximation | 3/5 | 5/7 | 12/12 |
| Numeric scheme with unmatched radii deferred | 5/5 | 4/4 | 9/12 |
| Restricted polynomial check | 3/3 | 4/4 | 7/8 |

The numeric scheme deferred three uncredited variants. The polynomial check deferred one credited variant involving an absolute value. Zero observed errors on the remainder gives no assurance about harder cases. The first two rules reconstruct arithmetic only.

## Direct engine check

CortexJS contributors, [Compute Engine 0.224.0](https://www.npmjs.com/package/@cortex-js/compute-engine/v/0.224.0), 15 December 2026. We ran the release's ESM code with default parsing, no supplied seed and a fresh engine for each pair. **Node 24.22.3 was below the [declared minimum of 26.13.0](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/package.json#L167-L170).** The repository pins [`@cortex-js/compute-engine` 0.173.0](../../packages/core/package.json), so these observations may not hold for the version it runs. These are exploratory observations. Repeat on a supported host and record runtime, package, settings and witnesses before relying on them. The engine received the key and answer only, without the exam's domain restrictions or ranges.

| #444 subset | Credited / `identical` | Uncredited / `different` | Undecided or invalid |
| --- | ---: | ---: | ---: |
| Numeric | 3/3 | 7/9 | 0/12 |
| Symbolic | 3/3 | 4/5 | 0/8 |

Counting `identical` as a pass and `different` as a fail gives **0/11 false accepts and 3/9 false rejects**. Two answers, 1.2 and 1.9 times 10⁻⁶, differ from the worked value of 1.6 times 10⁻⁶ but lie in the accepted interval. The third, `|n|nr`, equals `n²r` for positive integer n and positive r. The returned witness n = r = −1 was outside that domain. In contrast, `nr` really is wrong. At n = 2 and r = 1 it gives 2 instead of 4. At n = 1 that error disappears.

**Fifteen separate probes were excluded from the table.** The clearest false acceptance needed neither tiny constants nor a domain hole. The engine returned `identical` for **|x − 1000| and 1000 − x** over the reals. They agree throughout the [fixed points and sampling range](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/stochastic-equal.ts#L20-L32). The [random draws](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/stochastic-equal.ts#L365-L373) cannot reach x = 1001. Substituting that point gives 1 and −1 and the engine returned `different`. More samples inside the same range cannot resolve this case.

The engine distinguished zero from ±10⁻¹⁹ in the main controls. In the extra probes it returned `identical` after reversing the sign or doubling the coefficient of 1.6 × 10⁻¹⁹ V, and after adding 8.85 × 10⁻¹² to C. It also accepted three pairs with different natural real domains. Two invalid `x+` parses compared as `identical`, as did two blanks. The parser read `1/2x` as `1/(2x)`. With an assumption x > 0, x against x + 1 returned `undecided`. Even a simple difference can need a separate check. The frequency of these cases in exams is unknown.

### Replay the engine observations

Run this as an ES module in an isolated environment with that package version available. The audit deliberately compares invalid inputs to test the boundary. A marker should stop before comparison. Witness positions can vary. Count each labelled pair once.

```js
import { ComputeEngine } from "@cortex-js/compute-engine";

const groups = [
  ["0", ["0"], ["10^{-19}", "-10^{-19}"]],
  ["5.31\\times10^{-11}", ["53.1\\times10^{-12}"],
    ["-5.31\\times10^{-11}", "10.62\\times10^{-11}", "0"]],
  ["1.6\\times10^{-6}", ["1.6", "1.2", "1.9"].map(x => x+"\\times10^{-6}"),
    ["0.9", "2.1"].map(x => x+"\\times10^{-6}")],
  ["n^2r", ["n(nr)", "|n|nr"], ["nr", "-n^2r"]],
  ["\\frac{(p-q)d}{4L}", ["\\frac{pd-qd}{4L}", "\\frac{(q-p)d}{-4L}"],
    ["\\frac{pd}{4L}", "\\frac{(q-p)d}{4L}"]]
];

function test(key, answer, assumption) {
  const ce = new ComputeEngine();
  if (assumption) ce.assume(ce.parse(assumption));
  const a = ce.parse(key), b = ce.parse(answer);
  const result = a.checkIdentity(b); // Inspect even invalid pairs for this audit only.
  console.log(key, answer, a.isValid, b.isValid, JSON.stringify(result));
  return !key.trim() || !answer.trim() || !a.isValid || !b.isValid ? "invalid" : result.result;
}

const counts = {};
for (const [key, yes, no] of groups) {
  for (const [label, cases] of [no, yes].entries()) {
    for (const x of cases) (counts[test(key, x)] ??= [0, 0])[label]++;
  }
}
console.log("Counts [uncredited, credited]", counts);
test("1.6\\times10^{-19}V", "-1.6\\times10^{-19}V");
test("1.6\\times10^{-19}V", "3.2\\times10^{-19}V");
test("C", "C+8.85\\times10^{-12}");
test("\\frac{x^2-1}{x-1}", "x+1");
test("e^{\\ln x}", "x");
test("x/x", "1");
test("x+1", "x+2");
test("x", "x+1", "x>0");
test("x+", "x");
test("x+", "x+");
test("", "");
test("1/2x", "1/(2x)");
test("1/2x", "(1/2)x");
test("|x-1000|", "1000-x");
test("|1001-1000|", "1000-1001");
```

## Source audit and contrary evidence

Checked the open material below on 16 December 2026. Source code and author documentation provide **strong** evidence for the pinned paths and **weak** evidence for transferring their grading policies. We did not deploy STACK or WeBWorK. These code paths supply no learner sample or calibration study. Independent peer review and conflicts of interest are unverified.

- **Compute Engine 0.224.0.** [`checkIdentity`](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/compare.ts#L1002-L1020) can return `different` without an `at` field. The witness path [rechecks exact substitutions](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/compare.ts#L1053-L1088). [Sampled agreement can yield true](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/compare.ts#L1418-L1444). The [minimum of 20 informative samples](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/stochastic-equal.ts#L145-L158) applies only with a domain argument. See the [declared minimum](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/stochastic-equal.ts#L37-L43). The [finite component comparison](https://github.com/cortex-js/compute-engine/blob/f47da3a078a8c3d789289ef58e8b78ff909d434a/src/compute-engine/boxed-expression/stochastic-equal.ts#L553-L572) scales tolerance by the maximum of one and the two magnitudes. The reported default tolerance of 10⁻¹⁰ alone cannot explain a particular verdict.
- **STACK developers, STACK, 8 December 2026.** A [response tree](https://github.com/maths/moodle-qtype_stack/blob/e8f0e2ec25599a1dd47585803c39bbe587580ba4/doc/en/Authoring/Potential_response_trees.md#L59-L63) scores valid inputs. A [separate tree can still be gradable](https://github.com/maths/moodle-qtype_stack/blob/e8f0e2ec25599a1dd47585803c39bbe587580ba4/question.php#L1132-L1145). The authors give [Cardano's identity](https://github.com/maths/moodle-qtype_stack/blob/e8f0e2ec25599a1dd47585803c39bbe587580ba4/doc/en/Authoring/Answer_Tests/Equivalence.md#L69-L75) as a true equality their algebraic test can miss. The two real cube roots equal √3 + 1 and √3 − 1, as cubing confirms.
- **OpenWeBWorK developers, PG, 15 December 2026.** The [MathObjects checker](https://github.com/openwebwork/pg/blob/587d6b6b73342ae25dcb10cc1abcf3d08850da27/lib/Value/AnswerChecker.pm#L138-L185) starts at zero and routes parse failures to [zero plus an error message](https://github.com/openwebwork/pg/blob/587d6b6b73342ae25dcb10cc1abcf3d08850da27/lib/Value/AnswerChecker.pm#L319-L347). [Insufficient valid test points](https://github.com/openwebwork/pg/blob/587d6b6b73342ae25dcb10cc1abcf3d08850da27/lib/Value/Formula.pm#L390-L405) can raise a comparison error. A checker field alone cannot tell us how a course treats previews, retries or final credit. Transferring its zero into learner history could encode a technical error as demonstrated failure.

## Shared-core audit and validation

At [0aa43a3](https://github.com/Mosaic-Labs-Dev/vanilla/tree/0aa43a3), the [question contract](../../packages/core/src/queue/types.ts#L22-L46) covers text and choice. [Expression input in #450](https://github.com/Mosaic-Labs-Dev/vanilla/blob/b26edcb916d17571fb80a2bdc02a25edf13d5029/packages/core/src/questions/expression.ts#L67-L81) is separate. The [free-text marker](../../packages/core/src/marking/free-text.ts#L6-L34) requests a judgement on the original answer. It has no expression hand-off contract. The [validator](../../packages/core/src/marking/result.ts) and [A10](../parameters.md#a10) require a score, confidence and feedback for every tested item. Hold the complete result until all fields have support. Zero is a real value. [Nullable attempt fields](../../packages/core/src/db/attempt-store.ts#L19-L38) allow preserving incomplete evidence without authorising a partial marking result. No learner update follows from a pending decision.

An alternative is [A14](../parameters.md#a14)'s full confidence in a [deterministic key comparison](../../packages/core/src/marking/choice.ts#L25-L34). A proof can settle a proposition just as exactly. It cannot tell whether the submitted notation, domain or scoring scheme was translated faithfully. We propose measuring agreement with the human award for the original part before supplying confidence.

K. M. K. Abdul-Fattah, G. Khoriba and W. Al-Atabany (2026), [*Fine-Tuned Open-Weight LLM for Rubric-Based Short-Answer Grading*, v2.0](https://github.com/KamalEzzo/short-answer-grading-llm/tree/9f4f1c28ba99cf2f6e4be78a2fb50458e4c799b2), public scores checked 16 December. We reconfirmed [#164's comparison](https://github.com/Mosaic-Labs-Dev/vanilla/blob/35137476662707a311ed68405fd6714b13c853d6/docs/research/164-marking-agreement.md) for GPT-4o and Claude Opus 4.6 on 510 answers to 17 held-out auditing questions. The original examiner differed on 511 of 1,467 criterion scores where the models agreed. **Strong** for those counts, **weak** for transfer. These were accounting responses, the original marks can be disputed and the score files lack paired confidence forecasts. We used no restricted answer text. There is no matched comparison of model versus code on these expression cases.

1. **Check the whole route.** Freeze the original work, task, rubric increments, key, parser, checker and model versions. Seek independent blinded subject markers on ordinary, challenged, invalid and deferred answers. Record disagreements before adjudication. Compare code, model advice and review on the same held-out questions, including alternatives, domain holes and partial credit. Report false accepts, false rejects, unresolved cases, appeal outcomes, delay and cost with their denominators. Cluster uncertainty by question and learner.
2. **Calibrate separately.** Following [#242](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242) and [#255](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255), test the probability of an exact independent part match for discrete scores. Fit on earlier questions and compare against the earlier match rate on unseen questions using mean squared probability error. Assess discrimination separately. For continuous credit without an increment report signed and absolute error. Keep [learner data separate](../decisions/0006-per-student-data-only.md). Without prior independent same-learner checks there is no local baseline. Without held-out labels there is no local calibration claim. Track coverage and repeatability only.
3. **Test later outcomes.** Compare unscaled updates, deferral and candidate weighting against later independently checked unaided probes on matched histories. Preserve earned credit. [C29](../parameters.md#c29) concerns the influence of a free-text mark under [proposed ADR-0043](../decisions/0043-scale-updates-by-marking-confidence.md). It remains unset. No sample count, threshold or fallback multiplier follows from these controls.
