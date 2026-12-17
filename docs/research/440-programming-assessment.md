# Can tests award programming exam marks?

**Defer executable programming answers beyond v1.** A test can settle a criterion that explicitly defines success by that test. A pass count alone cannot recover method marks, say which skill earned them or establish that practice improved later exam performance.

[Research #440](https://github.com/Mosaic-Labs-Dev/vanilla/issues/440) · [Proposed ADR-0114](../decisions/0114-programming-assessment.md) · [Human review #488](https://github.com/Mosaic-Labs-Dev/vanilla/issues/488)

## What the examiner awards

Cambridge University Press & Assessment, *Cambridge International AS & A Level Computer Science 9618/41, Paper 4 Practical*, published mark schemes. Read the following public archive copies on 16 December 2026. Publisher copies were not checked directly.

- [May/June 2024](https://github.com/AmmarSAA/CS-P4/blob/1eb0f334360fc79966ee3aecc7642ace1a8400e1/9618_s24_41/9618_s24_ms_41.pdf), pp. 10–13, question 1(e). Six marks cover the search function, including how it updates its bounds. Three more concern input, calling the function and output. Two are explicitly for tests. Even with both demonstrations, the examiner still has nine marks to assess. These demonstrations are not identified as an automatic test suite. A [second copy](https://github.com/SuhairPasta/CS-P4/blob/627aa03d5ee764456f1ca3fa430b1f3514efa952/9618_s24_41/9618_s24_ms_41.pdf) has the same SHA-256. This checks the file only.
- [May/June 2025](https://github.com/AmmarSAA/CS-P4/blob/1eb0f334360fc79966ee3aecc7642ace1a8400e1/9618_s25_41/9618_s25_ms_41.pdf), pp. 6, 13 and 29. The scheme uses dependent marks. In 1(d), credit for wrapping the queue pointer depends on the preceding increment mark. In 2(e), three marks involve using and calling the routine and two concern screenshots. A marker needs the dependency as well as the maximum.

**Strong for the published criteria, weak for transfer.** Two papers from one board illustrate how the method can matter. Neither is a measured sample of our target courses, actual marker decisions or paired scores. We cannot estimate how common these criteria are, or infer that a non-running answer always earns method credit.

## When tests can determine the score

Olimpiadi Italiane di Informatica, Salerno 2013, *Mozzarelle di bufala*. Read the [subtask scheme](https://github.com/olimpiadi-informatica/oii/blob/ce6bc7e8b40a32c01611f4b20ee72f8a9318eafd/2014/nazionali/bufale/testo/testo.tex#L84-L93), [input definitions](https://github.com/olimpiadi-informatica/oii/blob/ce6bc7e8b40a32c01611f4b20ee72f8a9318eafd/2014/nazionali/bufale/gen/GEN#L3-L50) and [archive conventions](https://github.com/olimpiadi-informatica/oii/blob/ce6bc7e8b40a32c01611f4b20ee72f8a9318eafd/README.md#L25-L35) on 16 December 2026. Count nonempty, noncomment definitions after each `#ST:` line in GEN, without running the generator.

| Subtask | Inputs | Available points |
| ---: | ---: | ---: |
| 0 | 1 | 5 |
| 1 | 6 | 7 |
| 2 | 6 | 12 |
| 3 | 8 | 33 |
| 4 | 8 | 35 |
| 5 | 8 | 8 |
| Total | 37 | 100 |

Three groups of eight inputs carry different credit. Strong evidence for the declared budget of this one contest. These are input definitions, with no student outcomes or comparison to later exams.

The Contest Management System developers, *CMS*, 14 December 2026 source snapshot, inspected 16 December. [Sum](https://github.com/cms-dev/cms/blob/3369ce405d21cd383842b381ecf6e85a50348ad1/cms/grading/scoretypes/Sum.py#L162-L172) scales and adds outcomes. [GroupMin](https://github.com/cms-dev/cms/blob/3369ce405d21cd383842b381ecf6e85a50348ad1/cms/grading/scoretypes/GroupMin.py#L29-L48) takes a minimum within a group. Equal-weight binary tests can give an exact fraction under the first rule. A single failure can cost the whole group under the second. Strong for the implementation. We did not verify which scorer ran at Salerno.

### What is identifiable?

If two answers yield the same vector of test outcomes and their total rubric scores differ by m points for an unobserved method, with all other marks equal, every test-only prediction is the same for both answers. At least one absolute error is at least m/2 by the triangle inequality. This conditional bound requires no assumption about how often those answers occur. Even the totals can conceal different item results. Swapping a pass and a failure between two independently assessed skills leaves the pass rate unchanged.

The following controls use synthetic outcomes only. Run with Python 3, passing the pinned GEN file as the argument. No submission or generator runs.

```python
import sys
from pathlib import Path

groups = []
for line in Path(sys.argv[1]).read_text().splitlines():
    line = line.strip()
    if line.startswith("#ST:"):
        groups.append([int(line.split()[1]), 0])
    elif line and not line.startswith("#"):
        groups[-1][1] += 1
assert groups == [[5, 1], [7, 6], [12, 6], [33, 8], [35, 8], [8, 8]]
assert tuple(map(sum, zip(*groups))) == (100, 37)
a, b = (1, 0), (0, 1)
assert a != b and sum(a) == sum(b)
assert sum(a) / len(a) == 1 / 2 and min(a) == 0
with_copy = (*a, a[0])
assert sum(with_copy) / len(with_copy) == 2 / 3
```

A duplicated diagnostic changes the raw fraction while adding no evidence. Unless the scheme explicitly changes, duplicating or reordering checks must leave credit, confidence and the number of skill updates unchanged.

## Evidence for and against automation

All three sources below were inspected on 16 December 2026. The two arXiv entries are archived abstracts only. Direct full texts, peer-review status of these versions, ages and conflicts of interest are unverified.

- Umar Alkafaween, Ibrahim Albluwi and Paul Denny (2024), [Automating Autograding: Large Language Models as Test Suite Generators for Introductory Programming](https://github.com/ehijano/rss_fetch/blob/669e5c453699125e24104187b5621773a42c7853/rss_data/cs.CY/2024-11-15_cs.CY.xml#L201-L213), arXiv:2411.09261v1. Across 26 introductory problems and over 25,000 attempted solutions, GPT-4 suites generated with a reference solution identified most valid solutions and on most tasks were at least as comprehensive as instructor suites. **Moderate** support for studying test generation on similar tasks. The comparison is against tests. It cannot establish method credit or later marks.
- Marcus Messer, Neil C. C. Brown, Michael Kölling and Miaojing Shi (2025), [How Consistent Are Humans When Grading Programming Assignments?](https://github.com/ehijano/rss_fetch/blob/669e5c453699125e24104187b5621773a42c7853/rss_data/cs.CY/2025-07-23_cs.CY.xml#L117-L129), arXiv:2409.12967v3. Seven groups of four assessors each graded 40 introductory Java assignments per assessor including a repeat. The authors report disagreement across graders and inconsistency within graders despite a shared rubric. **Moderate** reason to check human reliability too. No automated test comparison follows from that result.
- maobupa (2026 snapshot), [Consistency-Based Evaluation of LLM Grading in Computer Science Education](https://github.com/maobupa/multi-agent-autograder/blob/9abd7c788ae97a7e89c308e8e804985abaa4197d/README.md), [grading notebook](https://github.com/maobupa/multi-agent-autograder/blob/9abd7c788ae97a7e89c308e8e804985abaa4197d/experiments/grading/grading_visualizations.ipynb), “Inter-Rater Reliability Summary”. Stored output for 100 submissions with five human graders reports quadratic-weighted κ against human median scores of 0.954 and 0.988 for input handling, versus 0.049 and 0.057 for syntax errors, for single and multi-agent graders respectively. Median human pairwise κ was 0.988 and 0.055 for those categories. These comparators differ. Do not rank systems against individuals from this. **Weak**, one archived analysis of rubric-based model ratings. We checked the code and stored summary. We did not independently recompute the estimates from individual rows. It does not measure executable tests.

No checked source identifies the predictive relationship between a learner's practice pass rate and their subsequent human-marked exam score.

## What a later marker would need

1. Freeze the course scheme, the mapping of checks to rubric criteria, dependencies and the maximum for each item before scoring. Use the published grouping and weighting. Divide points earned for the item by that item's positive maximum once. Withhold the result for review when required method evidence is missing or a test is invalid. Avoid turning an unknown into a failure.
2. Compare to independent blinded human marks on the same answers, retain disagreements and adjudicate. Split by task and learner to limit leakage. Report per-item signed and absolute point errors, false awards, lost credit, coverage and deferrals. Include partly correct, non-running and alternative valid answers. Calibrate confidence separately from the fraction passed under [#442](https://github.com/Mosaic-Labs-Dev/vanilla/issues/442). Keep any future learner records local under [ADR-0006](../decisions/0006-per-student-data-only.md).
3. Test later exam prediction on independently scored, unseen work. For a learning-gain prior compare formats with equal study time and comparable starting knowledge. Neither immediate score agreement nor prediction alone identifies the causal gain.

At dev 0afa790, the [question schema](../../packages/core/src/queue/types.ts#L7-L43) supports text and choices. The [marking result](../../packages/core/src/marking/result.ts#L8-L54) requires every item exactly once, a fraction, confidence and feedback. It has no partial pending state. [Belief updates](../../packages/core/src/model/irt.ts#L89-L99) consume a fraction per observation. Sending each test as an answer would overcount evidence. The [selector](../../packages/core/src/selector/score.ts#L210-L259) needs expected gain and time. [B22](../parameters.md#b22) specifies no executable format. No guessed prior, confidence or runtime implementation follows from this audit.
