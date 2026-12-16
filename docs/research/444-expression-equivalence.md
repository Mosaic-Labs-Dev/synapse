# When can an expression check award credit?

**Use the criterion's accepted forms, domain and units before comparing values.** Prove equality for supported exact expressions. Apply an explicit numerical range when the key gives one. A verified counterexample in the required domain can refute an identity. Agreement on finitely many points cannot generally establish one. Route insufficient evidence to review.

[Research #444](https://github.com/Mosaic-Labs-Dev/vanilla/issues/444) · [Proposed ADR-0115](../decisions/0115-expression-equivalence.md) · [Human review #497](https://github.com/Mosaic-Labs-Dev/vanilla/issues/497)

## Hand-labelled controls

These are **constructed variants of published answers**, with labels assigned from the named criteria before applying the checks. They test specific failure modes. There are no learner submissions, independently marked variants or estimates of classroom prevalence. Each comparison covers just the indicated line of a scheme. A wrong expression need not forfeit later marks.

Read 16 December 2026 from public archives. Strong evidence for the printed rules, weak transfer to other questions. The IPhO copies contain revisions. Final moderation, local exceptions and conflicts of interest are unverified.

- Indian Institute of Science, Bengaluru (2024). *Graduate Aptitude Test in Engineering, Data Science and Artificial Intelligence*, [paper p. 21](https://github.com/DS-AI-GATE/dsai-gate/blob/425b38323fc20465e5bc707ec3a4a43c224e13a5/PYQ/DA.PYQ.2024.pdf) and [final answer key p. 2](https://github.com/DS-AI-GATE/dsai-gate/blob/425b38323fc20465e5bc707ec3a4a43c224e13a5/PYQ/DA.PYQ.Keys.2024.pdf). Q35, numerical entry, accepts zero only. The matrix is singular since its third row is the sum of the first two. Its product with another matrix remains singular. Use zero and two small nonzero perturbations as arithmetic stress cases. We did not check whether the GATE entry interface accepts such inputs.
- International Physics Olympiad, France (2025). *Theory, English (Official), solutions and marking schemes*. [Q1 Hydrogen and galaxies, pp. 1–2](https://github.com/yichenhuang/IPhO2025/blob/0e0649fd44cfcecaf9dc5b60738dcbf8be50f485/source/S1.pdf), A.2.1–3. The orbital radius scales as n² for positive integer n. Test the final expression separately from any derivation. The printed three-digit numerical answer is 5.31 × 10⁻¹¹ metres. Use that printed value, an equivalent decimal spelling, and clear sign, factor and zero errors. No rounding interval was inferred.
- Same competition, [Q2 Cox’s Timepiece, p. 4](https://github.com/yichenhuang/IPhO2025/blob/0e0649fd44cfcecaf9dc5b60738dcbf8be50f485/source/S2.pdf), A.3. The worked estimate is about 1.6 × 10⁻⁶. The numerical criterion admits the range [1, 2] × 10⁻⁶. Use interior and exterior examples. A separate symbolic line allows the saturation-pressure term to be retained or omitted in the denominator. This is a direct reason to allow multiple keys when the rubric says so.
- Same competition, [Q3 Champagne!, pp. 1–2 and 12–13](https://github.com/yichenhuang/IPhO2025/blob/0e0649fd44cfcecaf9dc5b60738dcbf8be50f485/source/S3.pdf). C.3.1 requires the expression (Pᵢ − P₀)d/(4ℓ₀). Omitting P₀ is explicitly wrong on this line, with follow-through afterwards. A.2.2 supplies the separate domain example below.

## Results

Each error rate uses **all** examples with the corresponding reference label as denominator. The last column gives unresolved cases out of all variants. An unresolved case earns no automatic outcome in either direction.

| Check | False accepts / incorrect | False rejects / correct | Unresolved |
| --- | ---: | ---: | ---: |
| Fixed absolute difference below 10⁻¹⁰ | 4/7 | 2/5 | 0/12 |
| Relative 0.001 with PG near-zero rule | 2/7 | 2/5 | 0/12 |
| Published numeric rules, review unmatched radius values | 0/7 | 0/5 | 3/12 |
| Restricted exact expression check | 0/4 | 0/4 | 1/8 |

The absolute check accepts both nonzero answers to Q35, zero for the orbital radius and twice that radius. The PG comparison accepts both wrong Q35 values. Both point comparisons reject two valid answers inside the Q2 range. The scheme-aware numeric check resolves only four of seven negatives and all five positives. With no explicit radius tolerance, it sends all three nonmatching radii for review. This deliberately sacrifices coverage even on gross errors.

For the symbolic controls, n is a positive integer and r is a positive radius. The pressures p and q, diameter d and length L are positive with p > q. These are expression identities over the problem variables. A coincidence for one assignment is insufficient. The polynomial check resolves all four negatives and three of four positives. The remaining correct form uses an absolute value. The limited checker cannot establish its sign. In a single probe at n = 1 even the wrong expression nr agrees with n²r.

### Replay

Use Python 3 and [SymPy 1.14.0](https://github.com/sympy/sympy/releases/tag/sympy-1.14.0) for this offline calculation. The package is only used to form and compare the fixed polynomial coefficients. The numbers in the variant set are stress cases, never runtime thresholds. The 10⁻¹⁹ perturbation uses the scale reported in [#444](https://github.com/Mosaic-Labs-Dev/vanilla/issues/444). The two point rules are arithmetic reconstructions, not executions of the corresponding products.

```python
from fractions import Fraction as F
from sympy import Abs, Poly, symbols
from sympy.polys.polyerrors import PolynomialError

def tally(rows):
    wrong = [v for gold, v in rows if not gold]
    right = [v for gold, v in rows if gold]
    return (wrong.count(True), len(wrong), right.count(False), len(right),
            (wrong+right).count(None), len(rows))

z, R, u = F("1e-19"), F("5.31e-11"), F("1e-6")
data = [
    (0, [(0,1), (z,0), (-z,0)]),
    (R, [(F("53.1e-12"),1), (-R,0), (2*R,0), (0,0)]),
    (F("1.6e-6"), [(F(k)*u,g) for k,g in
                   [("1.6",1), ("1.2",1), ("1.9",1), ("0.9",0), ("2.1",0)]])
]
def pg(a,b):
    tol = F("1e-12") if min(abs(a),abs(b)) < F("1e-14") else abs(a)*F("0.001")
    return abs(a-b) < tol

def scheme(a,b):
    if a == 0:
        return b == 0
    if a == R:
        return True if a == b else None
    return u <= b <= 2*u

for rule in (lambda a,b: abs(a-b)<F("1e-10"), pg, scheme):
    print(tally([(g,rule(a,b)) for a,variants in data for b,g in variants]))

n,r,p,q,d,L = symbols("n r p q d L", real=True)
# The restricted test does not use the additional sign knowledge in the labels.
# Both pressure denominators are cleared by 4L, known nonzero on this domain.
symbolic = [
    (n**2*r, 1, [(n*(n*r),1), (Abs(n)*n*r,1), (n*r,0), (-n**2*r,0)]),
    ((p-q)*d/(4*L), 4*L, [((p*d-q*d)/(4*L),1), ((q-p)*d/(-4*L),1),
                            (p*d/(4*L),0), ((q-p)*d/(4*L),0)])
]
def exact(a,b,den):
    try:
        return bool(Poly(((a-b)*den).expand(), n,r,p,q,d,L, domain="QQ").is_zero)
    except PolynomialError:
        return None
print(tally([(g,exact(a,b,h)) for a,h,variants in symbolic for b,g in variants]))
```

Report the tuple in this order — false accepts, negative count, false rejects, positive count, unresolved and total. The two equivalent pressure rewrites and the repeated zeros are controls, not independent samples. Correct labels for the constructed rewrites use algebra. The schemes did not score these particular variants.

## Which domain?

The Q3 A.2.2 key has the form 2σ / [P₀(cℓ/c₀ − 1)]. Multiplying numerator and denominator by c₀ gives 2σc₀ / [P₀(cℓ − c₀)]. They agree whenever P₀ and c₀ are nonzero and cℓ differs from c₀. On the natural real domains, setting c₀ = 0 with P₀cℓ nonzero makes only the second expression defined. This is a formal counterexample treating the symbols independently. The physical problem sets c₀ = kH P₀ with positive values, excluding that case. The examiner's policy on extra domain points is unverified. This contrast is excluded from the error counts.

Similarly, (x² − 1)/(x − 1) and x + 1 agree for x ≠ 1. Requiring identical natural domains changes that verdict. Over the reals exp(log x) and x agree on x > 0 only. Record exclusions **before** cancelling or simplifying. If a task specifies a set, require both expressions to be defined throughout that set and equal there. For a natural-domain task, require domain equality too. When the task is ambiguous and the difference matters, withhold the decision. Restrict polynomial identity tests to appropriate sets. On a finite or otherwise constrained set a nonzero polynomial can vanish everywhere required.

## Library and application audit

Accessed 16 December 2026. These are source or documentation checks with no learners. Strong evidence for the pinned implementations, weak evidence for choosing an exam policy.

- OpenWeBWorK developers, *PG*, 15 December 2026 snapshot. The [distributed configuration](https://github.com/openwebwork/pg/blob/587d6b6b73342ae25dcb10cc1abcf3d08850da27/conf/pg_config.dist.yml#L158-L173) and [context overrides](https://github.com/openwebwork/pg/blob/587d6b6b73342ae25dcb10cc1abcf3d08850da27/lib/Value/WeBWorK.pm#L100-L121) give 0.1 percent and five points in this configuration. The [ordinary real comparison](https://github.com/openwebwork/pg/blob/587d6b6b73342ae25dcb10cc1abcf3d08850da27/lib/Value/Real.pm#L170-L179) switches to an absolute bound when either magnitude is below the zero threshold. [Formula testing](https://github.com/openwebwork/pg/blob/587d6b6b73342ae25dcb10cc1abcf3d08850da27/lib/Value/Formula.pm#L338-L406) can skip undefined points. Configuration and runtime context matter.
- STACK developers, *STACK*, 8 December 2026 snapshot. [Algebraic equivalence](https://github.com/maths/moodle-qtype_stack/blob/e8f0e2ec25599a1dd47585803c39bbe587580ba4/doc/en/Authoring/Answer_Tests/Equivalence.md#L21-L32) discusses simplifying a difference. [Scalar numerical checks](https://github.com/maths/moodle-qtype_stack/blob/e8f0e2ec25599a1dd47585803c39bbe587580ba4/stack/maxima/numericaltest.mac#L52-L74) use distinct rules. The separate [domain routine](https://github.com/maths/moodle-qtype_stack/blob/e8f0e2ec25599a1dd47585803c39bbe587580ba4/stack/maxima/intervals.mac#L895-L958) has limitations for unsolved denominator roots. No claim of complete domain checking.
- [Independent issue review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/444#issuecomment-7763508071) reports wrong identities and an absolute tolerance of 10⁻¹⁰ with Compute Engine 0.224.0 below its declared Node range. The scalar stress rule here isolates the scale risk only. We did not rerun that package or establish which internal step caused its results.
- [Expression input](https://github.com/Mosaic-Labs-Dev/vanilla/pull/450) preserves a raw representation. [The current marking result](../../packages/core/src/marking/result.ts#L8-L54) needs complete per-item evidence. A parser success, a sampled agreement or an inconclusive comparison cannot supply the missing score or confidence. Keep [#445](https://github.com/Mosaic-Labs-Dev/vanilla/issues/445) separate. Test unsupported domains, units, ambiguous source forms and carry-forward credit on independently marked scripts before deciding coverage.
