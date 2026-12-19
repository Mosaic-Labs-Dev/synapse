# Can generated tests support a programming mark?

For [#442](https://github.com/Mosaic-Labs-Dev/vanilla/issues/442) and [#106](https://github.com/Mosaic-Labs-Dev/vanilla/issues/106), audited against `dev` at `0afa790`. All source checks and measurements below are from 16 December 2026.

**Validate tests against a trusted reference, then check whether they catch wrong solutions.** A reference can reject a wrong expected result. It cannot supply missing cases or establish method credit. For example, of 31 suites that rejected addition in one archive, validation rescued 17 and left 14 empty. Of the 17 rescued, 14 now also accepted an incorrect solution.

[ADR-0117](../decisions/0117-generated-tests.md) proposes a conditional mapping [A27](../parameters.md#a27) and a way to study confidence [C81](../parameters.md#c81). No value is supported for live use. Keep the first-version decision with [#488](https://github.com/Mosaic-Labs-Dev/vanilla/issues/488). No student answers, external execution of generated code or paid API experiments were needed.

## Released model tests

Bei Chen, Fengji Zhang, Anh Nguyen, Daoguang Zan, Zeqi Lin, Jian-Guang Lou and Weizhu Chen (2022). [*CodeT: Code Generation with Generated Tests*](https://doi.org/10.48550/arXiv.2207.10397), arXiv:2207.10397, ICLR 2023. We read the [authors' description and data inventory](https://github.com/microsoft/CodeT/blob/35f54d60b152cc31d134b788e702878ad613d9f7/CodeT/README.md) and the pinned files below. The [issue review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/442#issuecomment-7763537347) covers the full paper. The authors use agreement to rank generated solutions. **The measurements below are our own** and use a different extraction rule. Strong evidence for the archived examples, weak transfer to student assessment.

We chose three Python tasks with simple integer results. Each task stands for one binary functional criterion. The [task file](https://github.com/microsoft/CodeT/blob/35f54d60b152cc31d134b788e702878ad613d9f7/CodeT/data/dataset/HumanEval_for_test_case_generation.jsonl) contains the prompt and canonical solution. Join by exact prompt, as row order varies.

| HumanEval item | Reference calculation | Deliberately wrong alternative |
|---|---|---|
| 53, add | x + y | absolute value of x + y |
| 60, sum_to_n | n(n + 1)/2 | n(n − 1)/2, omits n |
| 97, multiply | product of the two units digits | product of the whole inputs |

For each task and model use all 100 raw completions, including those with no usable assertion. We used a local Python 3.12 integer evaluator. It parses data only. No code in these files was executed. Each completion supplies the longest matching prefix of literal equality checks. We restore the prompt's trailing `assert ` and stop at the first line outside the grammar. Allow signed integers for addition and nonnegative integers for the other tasks to avoid ambiguous negative domains. Keep repeated assertions. This tests the specified prefixes only. A blank first line, reversed equality or different syntax can exclude a useful test.

The **unit is a suite**, one per completion. A candidate passes when every extracted equality holds. Empty means inconclusive. Screening drops individual assertions whose expected output contradicts the reference, leaving all others unchanged. The reference and mutant are the same before and after. Empty counts use all 100 completions. The rejection and acceptance rates use the nonempty suites in each condition. A dash means there is no estimate.

| Model | Item | Wrong assertions / extracted | Empty before → after | Correct rejected before → after | Mutant passed before → after |
|---|---:|---:|---:|---|---|
| CodeGen 16B | 53 | 0 / 0 | 100 → 100 | — | — |
| CodeGen 16B | 60 | 0 / 0 | 100 → 100 | — | — |
| CodeGen 16B | 97 | 22 / 33 | 93 → 94 | 7/7 → 0/6 | 0/7 → 6/6 |
| InCoder 6B | 53 | 74 / 187 | 7 → 21 | 31/93 → 0/79 | 61/93 → 75/79 |
| InCoder 6B | 60 | 912 / 1,247 | 23 → 30 | 61/77 → 0/70 | 3/77 → 3/70 |
| InCoder 6B | 97 | 366 / 489 | 26 → 49 | 65/74 → 0/51 | 15/74 → 48/51 |
| code-davinci-002 | 53 | 1 / 166 | 9 → 9 | 1/91 → 0/91 | 84/91 → 85/91 |
| code-davinci-002 | 60 | 0 / 325 | 23 → 23 | 0/77 → 0/77 | 0/77 → 0/77 |
| code-davinci-002 | 97 | 379 / 818 | 9 → 14 | 75/91 → 0/86 | 6/91 → 25/86 |

Filtering guarantees that the filtering reference passes whenever checks remain. That zero is circular. On InCoder addition, seven suites were already empty. Of 31 that failed the correct sum, 14 became empty, 14 accepted both candidates and three accepted only the correct one. One other suite distinguished the candidates both times. Only four screened suites caught the mutant. The other 75 tested inputs where taking the absolute value made no difference. Removing checks can only relax an all-required rule while both versions still yield a verdict.

Counterexamples matter. Every usable code-davinci-002 suite for item 60 distinguished the candidates. If we combine all screened assertions within each task and model, the mutant is caught in six of the seven nonempty combinations. CodeGen on item 97 still misses it. Such pooling changes the cost and the evidence available. It cannot show how well a single generated suite performs.

Of the 100 [CodeGen addition completions](https://github.com/microsoft/CodeT/blob/35f54d60b152cc31d134b788e702878ad613d9f7/CodeT/data/generated_data/HumanEval_codegen16B_temp0.8_topp0.95_num100_max300_test_case.jsonl#L114), 93 contained only newlines. Of the seven with text, five started with a blank line and two with an import. Only completion 30 (counting from one) contained a literal addition check, `assert add(3, 5) == 8`. The prefix rule missed it because of a leading newline. Empty generations explain most of the missing evidence in this row.

For InCoder addition, 187 occurrences represent 87 distinct triples. The same task, repeated data and a single chosen fault rule out treating completions as independent student answers or averaging across generators to get a default.

### Reproduce the archive table

Use the four JSONL files under [CodeT/data at 35f54d6](https://github.com/microsoft/CodeT/tree/35f54d60b152cc31d134b788e702878ad613d9f7/CodeT/data) as plain data. Run the following block with that directory as the working directory. For each task the first line is raw and the next is screened. Output gives the number of assertions, how many contradict the reference, verdict counts and the result if all retained assertions are pooled. The first letter grades the reference, the second the mutant. P means pass, F means fail and a dash means empty. For addition, the extra line counts whitespace-only completions and identifies completions with a literal check after the first line.

```python
from pathlib import Path

def fetch(path):
    return Path(path).read_text(encoding="utf-8")

import json, re
from collections import Counter

def read(path):
    return [json.loads(line) for line in fetch(path).splitlines()]

tasks = read("dataset/HumanEval_for_test_case_generation.jsonl")
def measure(task, name, arity, reference, mutant, rows):
    prompt, = [q["prompt"] for q in tasks if q["task_id"] == f"HumanEval/{task}"]
    samples, = [r["samples"] for r in rows if r["prompt"] == prompt]
    assert len(samples) == 100
    sp = r"[ \t]*"
    number = (r"([+-]?" if task == 53 else "(") + r"(?:0|[1-9][0-9]*))"
    args = (sp + "," + sp).join([number]*arity)
    rule = re.compile(sp+r"assert[ \t]+"+name+sp+r"\("+sp+args+sp+r"\)"+sp+"=="+sp+number+sp)
    def prefix(s):
        for line in ("assert " + s).splitlines():
            m = rule.fullmatch(line)
            if not m:
                break
            *xs, y = map(int, m.groups())
            yield reference(*xs) == y, mutant(*xs) == y
    suites = [list(prefix(s)) for s in samples]
    def verdict(pairs):
        if not pairs:
            return "-"
        return "".join("P" if all(col) else "F" for col in zip(*pairs))
    for screen in [False, True]:
        kept = [[p for p in s if not screen or p[0]] for s in suites]
        pooled = [p for s in kept for p in s]
        print(task, len(pooled), sum(not p[0] for p in pooled),
              Counter(map(verdict, kept)), verdict(pooled))
    if task == 53:
        later = [i for i, s in enumerate(samples, 1)
                 if any(rule.fullmatch(line) for line in s.splitlines()[1:])]
        print("whitespace only", sum(s.isspace() for s in samples), "later check", later)

for model in ("codegen16B", "incoder6B", "davinci002"):
    print(model)
    rows = read(f"generated_data/HumanEval_{model}_temp0.8_topp0.95_num100_max300_test_case.jsonl")
    measure(53, "add", 2, lambda x,y: x+y, lambda x,y: abs(x+y), rows)
    measure(60, "sum_to_n", 1, lambda n: n*(n+1)//2, lambda n: n*(n-1)//2, rows)
    measure(97, "multiply", 2, lambda a,b: (a%10)*(b%10), lambda a,b: a*b, rows)
```

## A correct implementation outside the filter

Two fresh instances of the same GPT-6 family assistant each generated one batch of examples. Provider snapshot, sampling settings and training overlap are unknown. The two instances saw the identical request below, without the reference or mutants. We took both complete responses without regeneration. Treat them as repeated outputs of one setup. The developer checks and the mutant choices were written after seeing those outputs. This exploratory comparison has no protected holdout.

> Generate candidate input/expected output pairs for a programming assessment study. This is a one-shot generation. No tools, no code execution, no files, no explanations. For each of these three tasks, propose exactly 8 diverse examples including edge cases and ordinary cases within the domain. Return only a JSON object with keys A, B, C mapping to arrays of [input, expected] pairs. A: Given a binary string (length 0 to 8), return the number of contiguous substrings that contain the same number of 0 and 1 characters. Count each occurrence by position, exclude the empty substring. B: Given an array of 0 to 7 integers from -2 to 2 inclusive, return the number of index pairs i < j with a[i] > 2*a[j]. C: Given a string of length 0 to 8 consisting only of lowercase a, b, and c, return the number of distinct nonempty subsequence strings. A subsequence may skip characters but keeps their order. Duplicate strings count only once.

In the Python check below, each item has one direct reference, one separate implementation and six deliberately faulty implementations. The direct reference screens examples and is excluded from the evaluated candidates. The alternate uses prefix counts, a running frequency table or a recurrence on last occurrence. Every alternate agrees on its whole finite domain. Each mutant disagrees somewhere. This cross-check cannot rule out a shared interpretation error.

| Item | Domain size | Bad expectations in each batch | Alternate rejected per batch | Mutants accepted per batch | Single-input faults missed per batch |
|---|---:|---:|---:|---:|---:|
| A | 511 | 0/8 | 0/1 | 0/6 | 503/511 |
| B | 97,656 | 0/8 | 0/1 | 0/6 | 97,648/97,656 |
| C | 9,841 | 0/8 | 0/1 | 0/6 | 9,833/9,841 |

All 48 checks agreed with the references. The two batches shared three inputs for A, four for B and three for C, giving 38 distinct task-input pairs overall. The before and after results are identical, with no empty suite. Each batch contains eight distinct inputs per item. The last column is an exact sensitivity calculation. Construct one mutant per possible input that adds one to the correct output on that input alone. Eight are detected. All others pass. Thus the result for six broad faults cannot validate the same tests against rare faults. Neither set of faults estimates prevalence in actual programs. Eight is a study design choice, with no proposed suite size.

### Reproduce the local fixtures

Use Python 3.12 with the standard library. The code enumerates each finite domain. Fixture index 0 is the separate implementation. The six mutant indices follow the order in `wrong`. Each printed suite shows its retained size and passing candidates, first raw and then screened.

```python
from itertools import product
from collections import Counter

batches = [
{"A":[["",0],["0",0],["10",1],["1111",0],["0011",2],["01010101",16],["11010010",10],["0001101",6]],
 "B":[[[],0],[[-2],0],[[2,1],0],[[1,0],1],[[-1,-1,-1],3],[[-2,-2,-1,0,1,2],1],[[2,1,0,-1,-2],9],[[0,-2,2,-1,1,-2,0],10]],
 "C":[["",0],["c",1],["aaaaaaaa",8],["abc",7],["abab",11],["abca",14],["aabbcc",26],["abcacbab",157]]},
{"A":[["",0],["1",0],["00000000",0],["01",1],["0011",2],["01010101",16],["110100",5],["00101101",10]],
 "B":[[[],0],[[2],0],[[2,1],0],[[-1,-1,-1],3],[[2,0,-1],3],[[-2,-2,-1,0,1,2],1],[[1,-2,2,0,-1],6],[[2,-1,1,-2,0,2,-1],11]],
 "C":[["",0],["a",1],["bbbbbbbb",8],["abc",7],["aba",6],["aabbcc",26],["abacba",47],["abcabcab",176]]}]

def outputs(k, x):
    n = len(x)
    if k == "A":
        spans = [(i, j) for i in range(n) for j in range(i+1, n+1)
                 if 2*x[i:j].count("1") == j-i]
        ref = len(spans)
        total, alt, counts = 0, 0, Counter({0: 1})
        for bit in x:
            total += 1 if bit == "1" else -1
            alt += counts[total]
            counts[total] += 1
        wrong = [sum(i == 0 for i,j in spans), sum(j < n for i,j in spans),
                 sum(j-i == 2 for i,j in spans), len({x[i:j] for i,j in spans}),
                 sum(j-i <= 6 for i,j in spans), sum(j-i <= 4 for i,j in spans)]
    elif k == "B":
        pairs = [(u, v) for i,u in enumerate(x) for v in x[i+1:]]
        ref = sum(u > 2*v for u,v in pairs)
        seen, alt = Counter(), 0
        for v in x:
            alt += sum(seen[u] for u in range(-2,3) if u > 2*v)
            seen[v] += 1
        wrong = [sum(u >= 2*v for u,v in pairs), sum(u > v for u,v in pairs),
                 sum(u > 2*v for u,v in zip(x,x[1:])), ref + sum(u < 0 for u in x),
                 sum(u > 2*v for u,v in set(pairs)), sum(u > 2*abs(v) for u,v in pairs)]
    else:
        words = {""}
        for ch in x:
            words |= {s+ch for s in words}
        ref = len(words)-1
        last, size = {}, 1
        for ch in x:
            last[ch], size = size, 2*size-last.get(ch,0)
        alt = size-1
        wrong = [2**n-1, len({x[i:j] for i in range(n) for j in range(i+1,n+1)}),
                 ref + 1, len(set(x)), sum(0 < len(s) <= 7 for s in words),
                 sum(0 < len(s) <= 6 for s in words)]
    assert ref == alt
    return ref, [alt] + wrong

for k, alphabet, limit in [("A","01",8), ("B",range(-2,3),7), ("C","abc",8)]:
    different = [0]*7
    for n in range(limit+1):
        for t in product(alphabet, repeat=n):
            ref, values = outputs(k, list(t) if k == "B" else "".join(t))
            different = [d+(y != ref) for d,y in zip(different,values)]
    assert different[0] == 0 and min(different[1:]) > 0
    print(k, "disagreements", different)
    for batch in batches:
        pairs = batch[k]
        assert len(pairs) == len({str(x) for x,y in pairs}) == 8
        controls = [(outputs(k,x), y) for x,y in pairs]
        for filter_bad in [False, True]:
            kept = [(v,y) for (r,v),y in controls if not filter_bad or r == y]
            passes = [i for i in range(7) if kept and all(v[i] == y for v,y in kept)]
            print(k, len(kept), "passing fixture indices", passes)
```

## What classroom and tooling research adds

For the first two studies we read only archived author abstracts. For Yuan et al. we also checked the evaluation in an archived copy of the preprint. Ages, funding and conflicts remain unverified. The CodeT files are the authors' own release. No external assessment of their data collection is assumed.

- Umar Alkafaween, Ibrahim Albluwi and Paul Denny (2024). [*Automating Autograding: Large Language Models as Test Suite Generators for Introductory Programming*](https://arxiv.org/abs/2411.09261v1). arXiv:2411.09261v1, [abstract](https://github.com/ehijano/rss_fetch/blob/669e5c453699125e24104187b5621773a42c7853/rss_data/cs.CY/2024-11-15_cs.CY.xml#L201-L213). GPT-4 received the problem and a reference solution. Across 26 introductory exercises and over 25,000 attempted solutions, the authors report identifying most valid solutions and matching or exceeding instructor suite comprehensiveness on most problems. **Moderate** evidence for trying reference-assisted generation in similar courses. Providing the solution during generation differs from filtering afterwards. The comparator does not establish method marks.
- Mohammed Latif Siddiq, Joanna C. S. Santos, Ridwanul Hasan Tanvir, Noshin Ulfat, Fahmid Al Rifat and Vinicius Carvalho Lopes (2024). [*Using Large Language Models to Generate JUnit Tests: An Empirical Study*](https://doi.org/10.1145/3661167.3661216). EASE, 313–322. [Archived preprint abstract](https://github.com/ehijano/rss_fetch/blob/e8570d93de1c9807d178c60f2b850289c4de26ac/rss_data/cs.SE/2024-03-11_cs.SE.xml#L319-L330), arXiv:2305.00418v4. In this Java comparison Codex exceeded 80% coverage on HumanEval. No tested model exceeded 2% on SF110. The authors also describe duplicate assertions and empty tests. **Moderate** evidence of benchmark dependence, **weak** for scoring. No denominator or verified compilation and correctness rates here.
- Zhiqiang Yuan, Yiling Lou, Mingwei Liu, Shiji Ding, Kaixin Wang, Yixuan Chen and Xin Peng (2024). [*No More Manual Tests? Evaluating and Improving ChatGPT for Unit Test Generation*](https://arxiv.org/abs/2305.04207v3). FSE 2024, [archived preprint abstract](https://github.com/ehijano/rss_fetch/blob/e8570d93de1c9807d178c60f2b850289c4de26ac/rss_data/cs.SE/2024-05-20_cs.SE.xml#L231-L243). Direct PDF access failed. We checked [Table 7 and §6.2.1](https://arxiv.org/pdf/2305.04207v3#page=17) in the [archived v3 text](https://github.com/stella30th/RT-004-SHA256/blob/c54d91285f4de358477fa6cb174d5185c2483488/nguyen-nam-khoa/SLR/sources/chattester_v3.txt#L405-L455). On 100 separate [Java method and test pairs](https://github.com/stella30th/RT-004-SHA256/blob/c54d91285f4de358477fa6cb174d5185c2483488/nguyen-nam-khoa/SLR/sources/chattester_v3.txt#L161-L162), the authors averaged three runs. The execution pass rate rose from 22.3% with default ChatGPT to 41.0% with full ChatTester, an increase of **18.7 percentage points**. Section 6.1 defines the variants by the component omitted. Without the iterative refiner (ChatTester-Ite) the rate was 29.7%. Without the initial generator (ChatTester-Ini) it was 34.0%. **Moderate** evidence for improving execution on this benchmark. Passing on the target code leaves detection of wrong solutions and per-item marking accuracy unresolved.

## From tests to credit

Freeze a rubric with an explicit maximum per item and require each check to identify the criterion it can actually test. Apply the scheme's grouping, dependencies, caps and partial-credit rules to verified evidence. Divide awarded points by that item's positive maximum once. Repeating an identical check adds no new evidence. For a binary criterion a counterexample can refute a universal claim. Passing examples establish full credit only if the published rule defines those cases as sufficient or the full domain is checked under the stated assumptions. A scheme that awards method marks needs evidence of the method. See the [published rubric comparison](https://github.com/Mosaic-Labs-Dev/vanilla/blob/fa91e82/docs/research/440-programming-assessment.md).

For diagnostics, compare raw and screened tests exactly as above. For assessment, quarantine conflicts and resolve them against the scheme. A faulty reference, a non-unique valid output or an unstated input restriction can also explain disagreement. Losing a required case leaves an evidence gap. An empty suite, ambiguous mapping, unverified reference or operational failure cannot decide correctness by itself. Defer unresolved work for review without supplying a fabricated mark or confidence.

## Confidence and learning

Estimate the chance of **exact agreement with an independent item award**, conditional on the verdict. Fix the generator and version, runtime, rubric family, validation rule and attempt stage. Let π be the fraction of genuinely correct attempts in the eligible target mix. Let a and b be pass probabilities for correct and incorrect work respectively, and c and d the corresponding fail probabilities. By Bayes' rule, as in the [choice evidence study](338-choice-evidence.md), the two confidences are

- given a pass, πa / (πa + (1 − π)b)
- given a failure, (1 − π)d / ((1 − π)d + πc).

With deferrals a + c and b + d may be below one. Report all three outcomes per class. A zero denominator, unsupported mix or new generator leaves confidence unknown. For partial credit compare exact criterion awards on the scheme's discrete scale and report point errors separately. A binary calibration cannot be borrowed. The test collections above deliberately choose the correct and wrong programs. They do not identify π or a defensible confidence bound for arbitrary student models.

If a = b > 0, agreement given a pass is π. It could be high for a strong learner even though the chance of a pass is identical on correct and incorrect work. For a model assigning correctness probability p, the pass likelihood is b + (a − b)p, constant in this case. Agreement alone cannot supply a learning update or credit multiplier.

Use [#243's validation principles](243-mark-repeatability.md) and [#242](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242) as a design reference. Freeze tests before comparing hidden valid alternatives, common faults and independently adjudicated awards. Sample ordinary and disputed attempts with known inclusion chances. Separate first attempts from retries after feedback. Hold out later tasks and whole related solution families, report uncertainty by task and include [deferred attempts](340-deferral-bias.md). Compare held-out Brier loss for agreement against the earlier within-learner base rate. Check future unaided answers and selection separately. Use only that learner's own history under [ADR-0006](../decisions/0006-per-student-data-only.md). Version changes require renewed validation under [ADR-0016](../decisions/0016-extraction-on-students-own-model.md). Keep C81 unset. Defer a code-specific dispute mechanism until the format decision. [#146](https://github.com/Mosaic-Labs-Dev/vanilla/issues/146) covers contests more generally. Contested answers alone would be a selected sample.

## Implementation audit

The [question schema](../../packages/core/src/queue/types.ts) has no executable answer format. The [result validator](../../packages/core/src/marking/result.ts) requires every item and a supplied confidence. It cannot represent a pending part as an omitted entry. Preserve pending evidence outside a completed result and withhold learner updates until resolution. The [choice marker](../../packages/core/src/marking/choice.ts) supplies certainty for an exact key comparison only. [ADR-0080](../decisions/0080-question-spec.md) warns that tool arguments may be visible. Keep independent checks and reference answers out of learner-visible arguments and feedback. No live path, learning weight or isolation policy changes here. [#441](https://github.com/Mosaic-Labs-Dev/vanilla/issues/441) covers resource limits.
