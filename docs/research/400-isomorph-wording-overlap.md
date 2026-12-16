# Can a wording check protect a reserved exam question?

[Issue #400](https://github.com/Mosaic-Labs-Dev/vanilla/issues/400) · [C31](../parameters.md#c31) · [Proposed ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md) · [Decision review #415](https://github.com/Mosaic-Labs-Dev/vanilla/issues/415)

**Proposed for testing only.** Reject copies. Measure how much of the source wording survives, allowing common command words and technical terms. A student should be able to transfer a method without seeing the reserved problem in advance. [ADR-0003](../decisions/0003-objective-exam-marks-per-minute.md) even asks practice to match command words. Banning every shared word would prevent that match, yet miss a restatement using synonyms and spelled-out numbers.

**No validated cut-off emerged.** The evidence supports a local comparison, with no evidence yet for a safe release threshold. Withhold variants of reserved parts while protection is unverified. Even a perfect lexical check would need independent checks for the same story, data or solution. This is a proposal for [#100](https://github.com/Mosaic-Labs-Dev/vanilla/issues/100). It changes no generator, storage or tunable.

## What to measure

Use **source-token coverage**. For source S and candidate C, count each occurrence once. This is the fraction of the source token multiset present in the candidate.

```text
coverage(S, C) = sum over distinct tokens t of min(count(S, t), count(C, t)) / token count of S
```

- Compare the **complete source part**, including shared setup, with everything the student could see. Use the complete stem (including shared context) as one view. For multiple choice use a second view with options so that new choices cannot disguise a copied stem. Strip structural metadata such as printed marks and numbering, keeping substantive givens. Include prompts, options and any subsequent hints and feedback cumulatively on the candidate side. Recheck before further disclosure. Apply the comparison to all reserved parts, including siblings, since protecting only the generator's source can miss a copy of a different reserved part.
- For the English text probes, normalize with NFKC, lowercase and split into maximal sequences of Unicode letters, marks or numbers. Keep repetitions, command words and numbers. Removing words or selecting a phrase length would introduce extra choices. Veto a literal copy and **full coverage** of either view. An intact source token sequence necessarily covers every occurrence. The converse fails for reordered words. That conservative extension is **team judgement, unverified**. Partial coverage goes to the calibration trial below. Missing, blank or unreliable text is unknown, never zero.
- The denominator prevents padding the candidate to dilute a copy. Reordering or inserting words can break the longest **contiguous** match while preserving coverage. Conversely, a short, highly distinctive phrase can disappear into a long source score. Record the longest shared token run divided by the source length as a comparator. Neither score understands word order and meaning together. Dropping punctuation loses distinctions like signs, lowercasing can conflate variables, and OCR, multilingual text and mathematical layout need separate validation.
- For source and candidate token counts n and m, the coverage probe uses n + m token visits after tokenization and a count map with at most n entries. Expected linear time with constant-time hash operations. The contiguous comparator uses nm token comparisons and n + 1 working cells. Sum those costs over source views and repeat when the displayed content changes. Both are deterministic for fixed text, extraction and runtime Unicode rules. **No model calls, network requests or API charges per isomorph** for these scores. Hardware time and the generator's own cost are unmeasured.

### Deriving a candidate bound

The decision to tolerate **no observed wording giveaways** in calibration is a conservative proposed constraint under ADR-0044. An early disclosure cannot be undone, whereas an unused practice variant can be replaced. This asymmetry motivates testing the constraint. An acceptable population risk remains open.

1. Use authorized, non-reserved examples for development. Within the target course, language, format and generator version, collect fresh variants, deliberately close copies and rewrites, unrelated parts from the same paper and same-skill parts from different years. Keep common stems, variants and repeated templates in one family. Hold out whole families and later papers before fitting. Independent subject reviewers, blind to scores, should mark whether specific wording discloses the original beyond standard terminology, cite the clue and mark other leakage routes separately. Also judge whether the practice is usable and preserves the target skill. Adjudicate disagreements and report unresolved examples as unknowns. Neither a different year nor a high embedding similarity supplies the label.
2. For each source view, consider allowing only scores **strictly below** a bound. After the direct vetoes, among confirmed wording giveaways in calibration, let b be the **minimum coverage** for that view. Any larger bound admits that example. Any smaller bound can only discard more practice. Thus b is the most permissive strict bound meeting the proposed constraint on that sample for that view alone. Require every applicable view to pass. Reject ties, comparing fractions by cross multiplication. Keep full coverage vetoed separately. With b = 0 nothing passes. With missing inputs, unresolved labels, no partial giveaways, no usable controls or no retained usable practice, abstain. Do not substitute an unrelated-pair percentile, a score from this note or another course's fit.
3. Freeze the rule and test the whole screening process, including repeated attempts, on the holdout. Report exposed families, missed giveaways among labelled giveaways, rejected usable variants, retained useful practice and unknowns with denominators. Compare the contiguous score under the same constraint. Examine short stems, copied choices and changes in generation or representation separately. A held-out leak defeats the proposed rule. A rule that withholds everything cannot demonstrate usefulness. Refit only with a fresh evaluation set.
4. Even zero held-out misses do not certify safety. For N independent families with a common miss probability p, observing no misses has probability `(1 − p)^N`. Inverting at tail probability α gives upper bound `1 − α^(1/N)`. Repeated variants do not create independent families. No acceptable risk, confidence level or sample size has been established here. Human review must justify them before deployment, together with evidence that reviewer judgements predict recognition. Absent that evidence, or after distribution changes, withhold reserved-source practice.

Only **after** the timed sitting, ask whether a specific phrase or other clue gave away the original. Keep it local to that learner ([ADR-0006](../decisions/0006-per-student-data-only.md)). Prior exposure, ordinary learning, time pressure and recall bias complicate attribution. One report can flag a failure. Silence or a good score cannot validate a threshold, and rejected practice has no observed student outcome.

## Measurements

### Geometry fixture

[PR #204](https://github.com/Mosaic-Labs-Dev/vanilla/pull/204) put [Measuring boxes](../../packages/core/test/fixtures/geometry/README.md) on `dev`. The [synthetic paper](../../packages/core/test/fixtures/geometry/course.ts) has one question with two parts. Both inherit the same cuboid dimensions. The [offline replay](../../packages/core/test/course-fixture.test.ts) tags area as primary in (a) and secondary in (b). This is a related pair. There are no unrelated parts, other years, generated isomorphs or learner judgements here.

At [3aae6e5](https://github.com/Mosaic-Labs-Dev/vanilla/tree/3aae6e5), [paper extraction](../../packages/core/src/extraction/past-papers.ts) requests a short ask. `partsFrom` retains it with a share, omitting printed marks and the shared stem in this replay. [#402](https://github.com/Mosaic-Labs-Dev/vanilla/issues/402) covers full input and reservation state. This analysis assumes authorized access during comparison and makes no decision on retaining text ([#406](https://github.com/Mosaic-Labs-Dev/vanilla/issues/406)).

Compare full Q1(b) with each constructed probe. The last column repeats the coverage check with only its short ask.

| Practice text or transformation | Coverage | Contiguous run | Ask only |
|---|---:|---:|---:|
| Padded uppercase copy | 16/16 | 16/16 | 3/3 |
| Same template with all dimensions changed | 13/16 | 5/16 | 3/3 |
| Full Q1(a) | 14/16 | 13/16 | 1/3 |
| Tank with new dimensions and same command | 4/16 | 3/16 | 3/3 |
| Paraphrase with new dimensions | 0/16 | 0/16 | 0/3 |
| Paraphrase with original dimensions and result | 0/16 | 0/16 | 0/3 |

The short ask cannot distinguish the tank from a copy. The full input separates those cases but still ties the last two. Reusing the dimensions preserves the answer of 72 cubic centimetres even though no token matches. The new example gives 70 cubic metres. These conclusions are **strong for these strings only**.

### Generated rewrites and different questions

I paired the GSM8K test questions with Yang et al.'s public rewrites by file order. All 1,319 final answer strings agreed, a useful alignment check that cannot prove semantic equivalence. Four rewrites had no question text (one-based rows 310, 670, 728, 949). Exclude them as unknowns. Compare each original to its intended rewrite and to the **next** rewrite in the remaining file, wrapping around. This deterministic shift makes a mismatch control without selecting negatives by score.

As a harder control, repeat the shift within each repeated sequence of arithmetic operators from the source solutions' annotated calculations. Keep step boundaries and exclude empty signatures and singletons. This leaves 833 items in 157 groups. The signature is a proxy. Subtraction and signed numbers can coincide, and matching operations does not establish identical skills.

| Score and comparison | Pairs | Intended rewrite higher / tied / lower | Rewrite median (range) | Shifted median (range) |
|---|---:|---:|---:|---:|
| Coverage, all | 1,315 | 1,314 / 1 / 0 | .605 (.182–.941) | .143 (0–.385) |
| Contiguous, all | 1,315 | 1,287 / 26 / 2 | .100 (.026–.440) | .029 (0–.148) |
| Coverage, operation matched | 833 | 832 / 1 / 0 | .605 (.182–.941) | .149 (0–.480) |
| Contiguous, operation matched | 833 | 798 / 23 / 12 | .103 (.031–.440) | .033 (0–.217) |

Coverage ranks more rewrites above their controls, but **both score ranges overlap**. As a stress test only, treating every nonempty rewrite as a giveaway and taking its minimum score as the bound retains just 936 of 1,315 shifted controls under coverage and 567 under the contiguous rule. With operation matching those counts are 543 and 365 of 833. These are in-sample counts on artificial controls. They cannot estimate false positives in practice or justify adopting either minimum.

**Are shared numbers driving this?** Dropping tokens containing any Unicode number leaves coverage higher for 1,313 of 1,315 intended pairs (two ties), and 831 of 833 with matching operations (one tie, one reversal). This sensitivity check leaves spelled-out quantities and scenario clues intact. Changing the setting and numbers as [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md) proposes could erase the advantage.

### Examiner-written comparisons

The UBC CLP-2 problem book supplies another check. Take the five plain function-average questions with unprefixed year and session labels in section 2.2. Compare each as source against each other year and against the first differential-equation question carrying the same label in section 2.4. The labels are 1997D, 2000D, 2012A, 2015A and 2016A. These are whole exercises in the book's TeX, without answers, wrappers or year labels. TeX commands can inflate overlap. The book identifies past assessments but exact paper membership and unedited wording remain **unverified**.

| Comparisons | Ordered pairs | Coverage median (range) | Contiguous median (range) |
|---|---:|---:|---:|
| Same target skill across years | 20 | .628 (.421–.789) | .297 (.192–.421) |
| Different skill, same session label | 5 | .353 (.308–.500) | .100 (.059–.158) |

These pairs reuse questions. Even the highest contiguous score among different-skill controls is below every same-skill score. Using that maximum as a ceiling would exclude all the same-skill examples. Conversely, the contiguous score separates these groups more clearly than coverage. The task here is to detect giveaways **within** same-skill practice. Neither group provides safety labels.

## Other ways to expose a reserved part

These are separate checks to investigate for #100. Their effectiveness is **unverified**.

- **Scenario and reasoning.** Compare distinctive entities, events, constraints, unusual intermediate results and subpart order. Require a fresh setting while preserving the intended method. Audit combinations of variants that reconstruct the source piece by piece.
- **Figures and data.** Compare the underlying diagram, labels, table, dataset and relationships even when the image is redrawn or rows reordered. A text-only check cannot clear an unexamined figure.
- **Numbers and answers.** Compare givens after unit and representation changes. Solve independently and check equivalent final answers, option sets, distractors and worked solutions. Common constants or incidental equal answers need context. Unknown or unresolved high-risk matches should withhold the variant.
- **Display path.** [QuestionSpec and questionForChat](../../packages/core/src/queue/types.ts) validate structure and project the prompt and choices. They do not check reserved wording. [ADR-0080](../decisions/0080-question-spec.md) warns hosts may display tool inputs. Never expose originals through generation arguments, explanations, previews or diagnostics. A later filter cannot undo an earlier display.

Keep [tag verification](../decisions/0027-generate-questions-from-chosen-items.md), marks and [difficulty](https://github.com/Mosaic-Labs-Dev/vanilla/issues/401) independent. [Local embeddings](../decisions/0073-local-embedding-model.md) might flag paraphrases, but similarity is expected for the same skill. A direct cosine comparison needs one vector per text not already embedded plus a dot product on normalized vectors, with no API fee locally. Pin model and preprocessing and check repeatability across runtimes. A pairwise judge adds a request per pair in an unbatched trial, with variable token cost and no guaranteed repeatability. Neither is required by the lexical probe. Any model trial must respect [ADR-0016](../decisions/0016-extraction-on-students-own-model.md) and [ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md). Do not send reserved text through a visible or unauthorized channel.

## Sources and transfer

Access on 2026-12-16. I read the ACL abstract and archived texts for Yang and Lee. The [independent review](https://github.com/Mosaic-Labs-Dev/vanilla/pull/413#pullrequestreview-6365974517) checked the linked PDFs and supplied the exam-specific figures from Ma. Direct PDF requests here returned HTTP 403. Ratings refer to the specific use below. I found no measurement in the material checked of whether a student recognized a reserved question after practice. Participant ages, competing interests beyond the affiliations and funding noted, independent replication and any review beyond the stated publication status are **unverified**.

- **Ye Ma (2026). [From Validation to Resilience: Sustaining Measurement Quality in AI-Assisted Enemy Item Identification](https://aclanthology.org/2026.aimecon-sessions.9/).** AIME-Con, Coordinated Session Papers, NCME, pp. 76–81. Recent operational certification study by an AWS author. [ACL's published abstract](https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2026.aimecon.xml#L1713-L1721) reports recall changing from .75 to .54 with a model change, then to .82 with prompt refinement. Four experts ranged from .70 to .91. The authors added complementary content tags after a method that worked on a professional-level exam struggled on a foundational exam. **Moderate for rechecking a judge after changes, weak for transfer.** Enemy pairs are excluded from the same test form. This differs from practice that intentionally targets the same skill. The [published paper](https://aclanthology.org/2026.aimecon-sessions.9.pdf) reports pre-filter recall of **96.2%** at the deployed threshold of 0.50 on the professional exam and **47.3%** at 0.60 on the foundational exam. The foundational figure of **70.1%** uses 0.50 instead. Comparing the deployed settings changes both the exam and the threshold. Neither comparison measures whether a learner recognises a question after practice. No threshold is transferred here.
- **Shuo Yang, Wei-Lin Chiang, Lianmin Zheng, Joseph E. Gonzalez & Ion Stoica (2023). [Rethinking Benchmark and Contamination for Language Models with Rephrased Samples](https://arxiv.org/abs/2311.04850).** arXiv preprint, industry gifts and a Meta fellowship acknowledged. [Paper](https://arxiv.org/pdf/2311.04850), §§3, 5.2, 6.1, [authors' Table 5](https://github.com/lm-sys/llm-decontaminator/blob/931834aa0990d9558a06c5d34daf4ad3852a72ae/assets/MMLU-f1score.png) and [scoring script](https://github.com/lm-sys/llm-decontaminator/blob/931834aa0990d9558a06c5d34daf4ad3852a72ae/f1score/mmlu/f1_llm.py#L86-L131). For MMLU English rewrites in algebra, sociology and US history, the authors report zero 10-gram F1 and judge F1 of .960, .940 and .970. Multi-QA embeddings reached .985 in algebra and sociology. This is evidence **for** testing semantic checks. But the procedure retries rewrites to avoid detection. The script uses 100 originals per subject and 100 comparison pairs drawn from only 15 originals, and counts empty rephrases as positives on the matched side. Actual empty MMLU counts are unknown. **Moderate for a stress test, weak for transfer.** Same-question detection differs from student recognition, and the authors leave number substitution open.
- **Karl Cobbe, Vineet Kosaraju, Mohammad Bavarian, Mark Chen, Heewoo Jun, Lukasz Kaiser, Matthias Plappert, Jerry Tworek, Jacob Hilton, Reiichiro Nakano, Christopher Hesse & John Schulman (2021). [Training Verifiers to Solve Math Word Problems](https://arxiv.org/abs/2110.14168).** OpenAI, arXiv preprint. Checked the [authors' dataset description](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/README.md), [GSM8K test file](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/test.jsonl) and [Yang et al.'s rewrites](https://github.com/lm-sys/llm-decontaminator/blob/931834aa0990d9558a06c5d34daf4ad3852a72ae/data/rephrase/rephrase_gsm8k.jsonl). Human-authored grade-school arithmetic with worked answers, 1,319 test rows counted directly. **Strong for the file comparison above, weak for exam transfer.** Our measurements use the released questions and answer annotations. No verifier performance claim is used.
- **Elyse Yeager, Joel Feldman & Andrew Rechnitzer (2024 repository revision). [CLP-2 Integral Calculus, Exercises](https://github.com/arechnitzer/CLP2/tree/d84ac1a86f71a7cac4946c53df9ed19e32a8c28e/latex/problembook).** Open course material, CC BY-NC-SA 4.0, [UBC quiz and exam provenance](https://github.com/arechnitzer/CLP2/blob/d84ac1a86f71a7cac4946c53df9ed19e32a8c28e/latex/problembook/howtouse.tex#L34-L36). Ten older undergraduate exercises sampled from [Averages](https://github.com/arechnitzer/CLP2/blob/d84ac1a86f71a7cac4946c53df9ed19e32a8c28e/latex/problembook/problems/prob_s2.2.tex) and [Separable Differential Equations](https://github.com/arechnitzer/CLP2/blob/d84ac1a86f71a7cac4946c53df9ed19e32a8c28e/latex/problembook/problems/prob_s2.4.tex). **Strong for the observed wording contrast, weak for generalization** beyond this selection. The repeated command pattern may reflect editing as well as exam style.
- **Yuan Zhang, Jason Baldridge & Luheng He (2019). [PAWS: Paraphrase Adversaries from Word Scrambling](https://doi.org/10.18653/v1/N19-1131).** NAACL-HLT, pp. 1298–1308, peer-reviewed conference. Checked the ACL abstract and [Google Research dataset documentation](https://github.com/google-research-datasets/paws/blob/02b29f3af1143620d1b7f352247e65c0bdd2ec18/README.md). Controlled swaps and back-translation followed by human judgements yielded 108,463 high-overlap pairs from Wikipedia and Quora, including both paraphrases and changes of meaning. **Moderate counterevidence to inferring identity from token counts, weak for exams.** This older adversarial sample cannot establish how often a conservative coverage veto would discard good practice.
- **Katherine Lee, Daphne Ippolito, Andrew Nystrom, Chiyuan Zhang, Douglas Eck, Chris Callison-Burch & Nicholas Carlini (2022). [Deduplicating Training Data Makes Language Models Better](https://doi.org/10.18653/v1/2022.acl-long.577).** ACL, pp. 8424–8445, peer-reviewed conference. Google Research and University of Pennsylvania. [Paper](https://arxiv.org/pdf/2107.06499) and [authors' implementation notes](https://github.com/google-research/deduplicate-text-datasets/tree/4e9888ac3f95dc4f6169867a04c4c19df02dafe3). Exact substring and approximate document matching across four English corpora. In LM1B, about 90% of documents were shorter than the 50-token exact-match requirement. **Moderate for the short-text failure mode, weak for transfer.** Their units and training-data objective differ. A fixed run length can miss even verbatim short questions.

The proposed constraint, unit of comparison, conservative treatment of uncertainty and validation design are **team judgement, unverified** under [#415](https://github.com/Mosaic-Labs-Dev/vanilla/issues/415). Source measurements alone do not determine these choices.

## Reproduce the comparisons

From repository root with Node 24 and project dependencies, the default run is offline. It prints the fixture table as `[matched, total]` triples. For the external comparisons prefix the `node` command with `PUBLIC_PROBE=yes`. This uses GitHub CLI to read four pinned public blobs without uploading any course content. It prints exclusions, total rows and repeated groups. For coverage, contiguous runs and then coverage without numeric tokens, it prints wins, ties and controls below the intended minimum, followed by count, minimum, median and maximum for each distribution. It repeats this within operation groups, then prints both calculus summaries.

<details>
<summary>Node reproduction</summary>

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
function coverage(source, candidate) {
  const a = words(source), b = words(candidate);
  if (!a.length || !b.length) return null;
  const left = new Map();
  for (const t of a) left.set(t, (left.get(t) ?? 0) + 1);
  let hits = 0;
  for (const t of b) if (left.get(t) > 0) {
    hits++;
    left.set(t, left.get(t) - 1);
  }
  return [hits, a.length];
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
]) console.log(coverage(src, candidate), run(src, candidate), coverage(ask(second), candidate));

if (process.env.PUBLIC_PROBE === "yes") {
  const { execFileSync } = await import("node:child_process");
  const blob = key => execFileSync("gh", [
    "api", "-H", "Accept: application/vnd.github.raw+json",
    "repos/" + key.replace("@", "/git/blobs/")
  ], { encoding: "utf8" });
  const jsonl = key => blob(key).trim().split("\n").map(JSON.parse);
  const src = jsonl("openai/grade-school-math@e4c2ff4942b9a78bd74f04141224c11e28d12dc9");
  const gen = jsonl("lm-sys/llm-decontaminator@766f1888f9476b4774c12068fb45f7eae7d79d6a");
  const answer = s => s.split("####").at(-1).trim();
  if (src.length !== gen.length) throw Error("length");
  const valid = src.flatMap(({question, answer: key}, i) => {
    const text = gen[i].text;
    if (answer(key) !== answer(text)) throw Error("alignment");
    const rewrite = text.match(/^Question: (.*?)\nAnswer:/s)[1];
    const ops = [...key.matchAll(/<<([^=>]+)=/g)]
      .map(m => m[1].replace(/[^+*\/-]/g, "")).join(";");
    if (words(rewrite).length) return [{question, rewrite, ops}];
    console.log("empty", i + 1);
    return [];
  });
  const groups = [...Map.groupBy(valid, x => x.ops)]
    .filter(([key, rows]) => /[^;]/.test(key) && rows.length > 1).map(([, rows]) => rows);
  function prompts(chapter, lines) {
    const file = blob("arechnitzer/CLP2@" + chapter).split("\n");
    return lines.map(n => file.slice(n - 1).join("\n").split(/\\end\{M?question\}/)[0]
      .replace(/^\\begin\{M?question\}\[\d{4}[AD]\]/, "").trim());
  }
  const avg = prompts("53905cef98aefbfbd314ba93f9ce71a7e3e86cd7", [400,428,320,242,272]);
  const ode = prompts("2ce9a96390c4b0d0095a82ae1f3d4ff296c2b0ab", [1432,797,1075,1158,936]);
  function report(ratios) {
    const r = ratios.sort((a,b) => a-b), h = Math.floor(r.length / 2);
    console.log(r.length, r[0], (r[h] + r.at(-h-1)) / 2, r.at(-1));
  }
  console.log(src.length, groups.length);
  const strip = text => words(text).filter(t => !/\p{N}/u.test(t)).join(" ");
  const noDigits = (s,t) => coverage(strip(s), strip(t));
  for (const measure of [coverage, run, noDigits]) {
    const score = (s,t) => { const [n,d] = measure(s,t); return n/d; };
    for (const set of [[valid], groups]) {
      const pairs = set.flatMap(g => g.map(({question:q, rewrite:r},i) =>
        [score(q,r), score(q,g[(i+1) % g.length].rewrite)]));
      const actual = pairs.map(([x]) => x), shifted = pairs.map(([,y]) => y);
      const least = Math.min(...actual);
      console.log(pairs.filter(([x,y]) => x > y).length,
        pairs.filter(([x,y]) => x === y).length, shifted.filter(x => x < least).length);
      report(actual);
      report(shifted);
    }
    report(avg.flatMap(s => avg.filter(t => t !== s).map(t => score(s,t))));
    report(avg.map((s,i) => score(s,ode[i])));
  }
}
JS
```

</details>
