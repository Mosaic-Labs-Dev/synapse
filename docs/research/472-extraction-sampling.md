# How much of a course should we label?

For [#139](https://github.com/Mosaic-Labs-Dev/vanilla/issues/139), **label one complete, preselected double lecture and compare two runs of A with two of B**. Report the four maps separately. This pilot can expose omissions. It cannot establish that B usually wins. The scope and error budgets are **team judgement, unverified**. [#480](https://github.com/Mosaic-Labs-Dev/vanilla/issues/480) asks what gain would pay for the extra work. No course files or model runs were used here.

## Freeze the answer key first

Have reviewers independently inventory the material, reconcile disagreements blind to system and record unresolved alternatives. Freeze canonical items, directed direct prerequisites (prerequisite → dependent), joint learning groups, external prerequisites and exclusions. Score internal direct links separately from joint learning and reachability. Report sensitivity to disputed labels. Keep all source material private.

Use a blind one-to-one alignment to the key. Require equivalent scope and skill, adjudicate ties before scoring, and count unmatched predictions and missing targets, including incident edges. A split or merge gets at most one match per endpoint. Never drop a true edge because neither run found an endpoint. For items and links separately, precision = matches / predictions and recall = matches / reference positives. Record failed runs and zero denominators as unavailable, with counts. Do not silently discard them.

| Reference items G | Directed pairs G(G−1) | One more item found changes recall by |
| ---: | ---: | ---: |
| 66 | 4,290 | 1.515 percentage points |
| 78 | 6,006 | 1.282 percentage points |

These sizes illustrate [C35](../parameters.md#c35) **output** counts. Use the actual complete reference even if its size falls outside that range. Check every prediction too. Conditional on these runs and this adjudication, each defined census score has a point interval [score, score] for label sampling. One link changes recall by 1 / true links. Precision steps are 1 / predictions at a fixed denominator. Resolution alone says nothing about repeatability or generalisation.

[Extraction](../../packages/core/src/extraction/extract.ts#L142-L181) merges items first. [Link proposals](../../packages/core/src/extraction/links.ts#L139-L168) have lecture constraints. [Validation](../../packages/core/src/extraction/links.ts#L237-L302) rejects invalid edges, combines duplicates, converts cycles to groups and removes indirect edges. Score the final map. Audit losses at each stage separately. Sampling only surviving edges as in the [map spot check](../decisions/0009-map-prerequisite-web.md) can inform precision but cannot distinguish one hit out of one from one out of two.

## If a census is too costly

Freeze the complete item key and the link rubric first. In this alternative, reviewers label only selected pairs, blind to their origin. Check the union of mapped link predictions across **all** frozen runs. Let T be true positives in that union, counted once. From the remaining N internal pairs draw m uniformly without replacement, saving the ordering and seed. If m > 0 and x are true, estimate the total as T + Nx/m by inverse inclusion weighting. This total is design-unbiased. Recall with that estimated denominator can be biased.

For a conditional 95% interval keep each possible missed count K whose hypergeometric lower and upper inclusive tail probabilities at x are both at least 0.025. Compute recall at both extremes as hits / (T + K). For a difference use the **same** K with the signed difference in hits, then sort the endpoints. If a feasible denominator vanishes, flag undefined recall. Precision still has a census. For N = 0 use K = 0. With N > 0 and no sample, allow every K from 0 through N and give no point estimate for the total.

With zero hits the chance of seeing none given K is choose(N−K,m) / choose(N,m). Even ruling out one miss under that interval requires m > 0.975N. For N = 4,290 or 6,006 that means 4,183 or 5,856 checks. Those are upper workload examples before subtracting the union. Choose m from a tolerable interval width across outcomes before sampling or complete the census. Checking a few apparent negatives cannot guarantee useful recall limits.

## What improvement can the comparison detect?

For independent positive cases, let b and c be the probabilities of a B-only and A-only hit. The paired recall difference has variance (b + c − (b − c)²) / n because the squared difference indicates disagreement. A gain alone cannot specify power. Edges share endpoints, precision denominators can change, and [C35](../parameters.md#c35) gives no score variance.

For a **fixed complete key**, prespecify one score. Pair whole runs by input and conditions, drawing independent pairs with frozen versions, settings and no cache sharing. Average the R within-pair differences B − A, weighting each run equally. The guarantee assumes the score is always defined. If runs can fail or yield undefined scores, report descriptively and withhold the verdict unless a complete outcome rule was prespecified. Use separate material to estimate transfer across courses.

Borrow only the error conventions of [C72](../parameters.md#c72) and [C73](../parameters.md#c73) as a sensitivity check. For differences in [−1,1], the 95% interval is mean ± h clipped to [−1,1], where h = √(2 ln(40) / R). Indeed the second derivative of the log moment generating function is a tilted variance, at most 1 on this range. Integrating twice bounds the centred log moment by t²/2. Independence and the exponential Markov bound at t = h give each tail ≤ exp(−Rh²/2) = 0.025.

Declare a gain only when the lower limit exceeds zero. A true gain of **2h** suffices for at most 0.025 miss probability by the same tail bound. Equivalently plan at least ceil(8 ln(40) / gain²) pairs for this conservative guarantee.

- Two pairs give h ≈ 1.921 and a sufficient gain of 3.841, beyond the possible range. **No feasible gain has this guarantee at pilot size.**
- A change of 0.10 would require 2,952 pairs under this rule. This is the spacing of [C47](../parameters.md#c47) labels used only to illustrate scale. It confers no educational value on that threshold.

The actual minimum detectable effect under a fitted model is unknown. Use pilot disagreement and run differences to plan a fresh comparison. Predeclare the primary contrast or adjust for searching across metrics. Neither sampled-key uncertainty nor multiple courses are covered by this single bound. Validate a worthwhile gain against downstream exam marks per minute before choosing it.

## Reproduce the arithmetic

Run with Python 3 in the pinned LB-Paper directory below. Both CSV files are headerless.

```python
import csv
from collections import Counter, defaultdict
from math import ceil, log, sqrt

with open("208topics.csv", encoding="utf-8-sig") as f:
    topics = {int(row[0]) for row in csv.reader(f)}
labels, counts = defaultdict(set), Counter()
with open("prerequisite_annotation.csv", encoding="utf-8-sig") as f:
    for row in csv.reader(f):
        a, b, y = map(int, row)
        labels[a, b].add(y)
        counts[y] += 1
inside = [v for (a, b), v in labels.items() if a != b and {a, b} <= topics]
assert counts == {1: 921, 0: 41829}
assert (len(topics), len(labels), len(inside)) == (208, 42340, 41513)
assert (inside.count({1}), inside.count({0}), inside.count({0, 1})) == (909, 40600, 4)
for g in (66, 78):
    n = g * (g - 1)
    print(n, 100/g, 39*n//40 + 1)
print(sqrt(2*log(40)/2), ceil(8*log(40)/0.10**2))
```

## Evidence and limits

Read the linked open files on 16 December 2026. High confidence in the file counts and conditional algebra, low confidence in transfer to a course. The software references are inspectable methods, with no Vanilla participants. Sponsorship and conflicts unverified. No associated papers were independently checked for these results.

- Irene Li, Alexander R. Fabbri, Robert R. Tung and Dragomir R. Radev (2019), *What Should I Learn First: Introducing LectureBank for NLP Education and Prerequisite Chain Learning*, AAAI 33(1), 6674–6681. [Archive description](https://github.com/Yale-LILY/LectureBank/blob/b237565ded5b112295fd5bc39035f53b0dd4286b/LB-Paper/README.md#L55-L66), [topics](https://github.com/Yale-LILY/LectureBank/blob/b237565ded5b112295fd5bc39035f53b0dd4286b/LB-Paper/208topics.csv) and [annotations](https://github.com/Yale-LILY/LectureBank/blob/b237565ded5b112295fd5bc39035f53b0dd4286b/LB-Paper/prerequisite_annotation.csv). Despite the all-pairs description, 42,750 rows give 42,340 distinct keys. Only 41,513 of 43,056 in-catalogue non-self pairs appear. Four conflict. The 909 positive and 40,600 negative unambiguous keys establish neither the missing labels nor a transferable prevalence.
- Yves Tillé and Alina Matei (2025), *sampling* 2.11, CRAN [stratified Horvitz–Thompson estimation](https://github.com/cran/sampling/blob/a73573ab537052751d475c16aa644d70363f9d1c/man/HTstrata.Rd#L1-L34). Inclusion weighting applies to totals. The municipality example supplies no link rate. Juliane Manitz (2021), *Some Remarks on Sprop*, in Juliane Manitz and Helmut Kuechenhoff, *samplingbook* 1.2.4, CRAN [finite-population intervals](https://github.com/cran/samplingbook/blob/1253c518ff04c41c537b0100bebaadd94b96a0ae/inst/doc/Sprop-remarks.Rmd#L22-L31). Use the explicit integer tails above to avoid rounding differences.
- Michael P. Fay (2025), *exact2x2* 1.7.0, CRAN [paired power](https://github.com/cran/exact2x2/blob/7e5a06dd4816cff7b9b65986bd826c582873c02a/man/powerPaired2x2.Rd#L7-L41). Discordance matters. Christian Stock, Thomas Hielscher and Andrea Discacciati (2024), *DTComPair* 1.2.6, CRAN [paired predictive values](https://github.com/cran/DTComPair/blob/ccbe0213aef96ac91a31d21c82169752556a8ce3/R/DTComPair.R#L629-L649). The separate denominators explain why one recall calculation cannot cover precision. Neither establishes independence on a graph.
- Rishabh Agarwal, Google Research (2024 snapshot), *rliable* 1.2.0, [resampling runs and tasks](https://github.com/google-research/rliable/blob/3ccd9f4dea577a04d3d2b557f259aac08badbd81/rliable/library.py#L78-L122). This distinction carries over from reinforcement learning. No bootstrap coverage claim follows for two extractions.
