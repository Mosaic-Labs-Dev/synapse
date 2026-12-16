# Can a wording check protect a reserved exam question?

[Issue #400](https://github.com/Mosaic-Labs-Dev/vanilla/issues/400) · [C31](../parameters.md#c31) · [Proposed ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md)

**Wording alone cannot clear a practice question for use.** A student should be able to transfer a method without seeing the reserved problem in advance. [ADR-0003](../decisions/0003-objective-exam-marks-per-minute.md) even asks practice to match command words. A ban on every shared word would prevent that match, yet miss a restatement using synonyms and spelled-out numbers.

## What the fixture can test

[PR #204](https://github.com/Mosaic-Labs-Dev/vanilla/pull/204) put [Measuring boxes](../../packages/core/test/fixtures/geometry/README.md) on `dev`. The [synthetic paper](../../packages/core/test/fixtures/geometry/course.ts) has one question with two parts. Both inherit the same cuboid dimensions. The [offline replay](../../packages/core/test/course-fixture.test.ts) tags area as primary in (a) and secondary in (b). This is a related pair. There are no unrelated parts, other years, generated isomorphs or learner judgements here.

At [3aae6e5](https://github.com/Mosaic-Labs-Dev/vanilla/tree/3aae6e5), [paper extraction](../../packages/core/src/extraction/past-papers.ts) requests a short ask. `partsFrom` retains it with a share, omitting the printed marks and shared stem in this replay. [#100](https://github.com/Mosaic-Labs-Dev/vanilla/issues/100) needs the full part. [#402](https://github.com/Mosaic-Labs-Dev/vanilla/issues/402) covers that input and reservation state. This analysis assumes authorized access during comparison and makes no decision on retaining text ([#406](https://github.com/Mosaic-Labs-Dev/vanilla/issues/406)).

For a diagnostic, divide the longest **contiguous** shared token run by the source token count. Compare the full Q1(b) including the common stem, then its short ask alone. Strip only the fixture's numbering and mark labels before normalization. The constructed probes below isolate failure modes. They are neither student outcomes nor validated matches in difficulty.

| Practice text or transformation | Full Q1(b) | Ask only |
|---|---:|---:|
| Padded uppercase copy | 16/16 | 3/3 |
| Same template with all dimensions changed | 5/16 | 3/3 |
| Full Q1(a) | 13/16 | 1/3 |
| New tank dimensions with the same command | 3/16 | 3/3 |
| Paraphrase with new dimensions | 0/16 | 0/3 |
| Paraphrase with original dimensions and result | 0/16 | 0/3 |

The short ask cannot distinguish the tank from a copy. The full input separates those cases but still ties the last two. Reusing the original dimensions preserves the answer of 72 cubic centimetres even though no token matches. The new example gives 70 cubic metres. These conclusions are **strong for these strings only**, with **no evidence** for a safe boundary.

### Reproduce the fixture comparison

Run at repository root with Node 24 and project dependencies. Each line prints `[matched tokens, source tokens]` for full and short input.

```sh
node --import tsx --conditions=development --input-type=module <<'JS'
import { geometryCourse } from "./packages/core/test/fixtures/geometry/course.ts";
function words(text) {
  return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}
function run(source, candidate) {
  const a = words(source), b = words(candidate);
  if (!a.length || !b.length) return null;
  const row = Array(a.length + 1).fill(0);
  let longest = 0;
  for (const token of b) {
    for (let j = a.length; j > 0; --j) {
      row[j] = a[j - 1] === token ? row[j - 1] + 1 : 0;
      longest = Math.max(longest, row[j]);
    }
  }
  return [longest, a.length];
}
const [,, stem, first, second] = geometryCourse().files.paper.pages[0].split("\n");
const ask = line => line.slice(4).split(" [")[0];
const full = line => stem.slice(3) + " " + ask(line);
const src = full(second);
for (const candidate of [
  "Try this. " + src.toUpperCase(),
  src.replace("6", "7").replace("4", "5").replace("3", "2"),
  full(first),
  "The tank measures 7 m by 5 m by 2 m. Calculate its volume.",
  "Compute capacity for dimensions seven by five by two metres.",
  "Compute capacity for dimensions six by four by three centimetres."
]) console.log(run(src, candidate), run(ask(second), candidate));
JS
```
