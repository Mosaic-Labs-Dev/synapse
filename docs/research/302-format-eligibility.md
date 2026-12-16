# Which formats preserve the chosen skill?

[Research #302](https://github.com/Mosaic-Labs-Dev/vanilla/issues/302) · [Decision #303](https://github.com/Mosaic-Labs-Dev/vanilla/issues/303) · Proposed for human review

**Keep all ten formats and check each proposed pairing before scoring it.** Suppose the target is to recall a definition. Removing the definition from a card gives a recall task. Inventing a derivation so there are steps to fade introduces a new target. Conversely, a procedure may include a definition but reproducing that definition cannot establish execution. This counterexample concerns feasibility under a fixed skill requirement. Failure rates remain unknown.

## What a pairing means

Compare the entire chosen set with the work the learner must perform, the materials actually available and the evidence the response can supply for each item. For teaching, include the follow-up check. Hold the target fixed when comparing formats. A learner's state can affect the value of practice without supplying a missing diagram or turning recognition into unaided production.

The [map schema](../../packages/core/src/map/types.ts) has no item type. Its optional quote, example question and page pointer can help identify the target, but a page pointer alone does not supply an image. The opposing rationale in [proposed ADR-0050](../decisions/0050-extraction-pipeline.md) is compatible with leaving extraction untyped. It does not establish that student state alone determines suitability.

The [short-answer generator](../../packages/core/src/questions/short-answer.ts) checks exact item IDs and uses the [question schema](../../packages/core/src/queue/types.ts) for rubric structure. These checks cannot establish that the prompt requires the intended work. [ADR-0027](../decisions/0027-generate-questions-from-chosen-items.md) anticipates a subsequent tag check and [ADR-0039](../decisions/0039-per-item-marking.md) requires a rubric part per tested item. Both constrain any proposed fallback.

## Ten formats, three demands

I assigned these study labels by inspecting what success requires. **Fact** means retrieving or identifying a proposition without deriving it. **Procedure** requires applying a rule or carrying out an operation. **Diagram** requires reading or constructing a spatial relation in a particular representation. A picture decorating a calculation does not qualify. Labels can overlap. For a mixed target apply all relevant conditions and check that the combined response still distinguishes the parts. If the source leaves the required action unclear, record unknown.

Each cell gives a proposed condition and the **empirical support for that use**, following the [research guide](../agents/research-needed.md). Strong requires convergent good studies or direct relevant local data, moderate a good study or several weaker ones, weak indirect, small or contested evidence, and none no applicable evidence located. Ratings concern the specific task, including its cues. A logical mismatch rules out that pairing even when the format has good evidence elsewhere. A rating of none leaves a hypothesis open to testing. No study below validates this whole screen.

| [ADR-0066](../decisions/0066-prior-learning-gain-per-format.md) format | Fact | Procedure | Diagram |
| --- | --- | --- | --- |
| Worded | **Moderate** for a short factual answer without options (Butler). Require a uniquely markable answer. | **None** for assessing a method from written working. Ask for the relevant steps and require them for credit. A bare result cannot show the method. | **None**. Supply the figure and ask for an identifiable relation. Words alone cannot demonstrate drawing it. |
| Multiple choice | **Moderate** for selecting a fact among credible alternatives (Butler). Exclude a requirement for unaided production. | **Weak** for identifying the right next operation or outcome (Chen and Moore, Fernandez). Exclude if the path itself must be shown. | **None**. Choice can identify a feature of a supplied figure if options preserve relevant distinctions and the target is recognition. |
| Open-ended | **Weak** for a bounded restatement with accepted paraphrases (Butler used shorter answers). Requiring new reasons adds a skill. | **None** for assessing a learner's explanation of a method. Specify which reasoning the answer must show and how to mark it. | **None**. Supply the figure and require a grounded explanation only when interpreting it is the target. |
| Drawing on paper with self-check | **None** for a pure verbal fact. Use only if the required fact includes a reproducible visual relation. | **None**. Require a construction procedure with checkable intermediate features. A final sketch cannot certify the sequence. | **None**. Use for visual construction with explicit invariants and reference views. Self-comparison alone cannot establish a mark. |
| Memorisation cards | **Weak** for a bounded cue with answer hidden until retrieval (Butler tested cued recall, no card interface). | **None** for showing an entire method through a remembered step. Use only for an independently targeted step with observable execution. | **None**. Hide a feature on a verified figure only if recovering that feature is the target. |
| Text lesson | **Weak** for explaining a stated fact followed by a separate check (Butler studied passages). | **Weak** for articulating a complete rule followed by application (Renkl used instruction before practice). | **None** if text omits indispensable spatial information. A reference to an accessible original must preserve the task. |
| Text with code-rendered image | **None**. Use only when the rendering faithfully represents the fact without adding another required inference. | **None**. Check that the rendered states show the same operations, values and units. | **None**. Verify geometry, labels and scale against the source. A distorted reconstruction fails. |
| Manim video | **None**. Require faithful presentation followed immediately by a question testing the same fact. | **None**. Animate the actual transitions and immediately check independent execution. | **None**. Keep essential relations visible and stable through motion and immediately check interpretation or construction. |
| Worked example | **None** for an isolated assertion. Require a genuine worked application already in scope. | **Moderate** for illustrating a decomposable method with justified steps and separate practice (Renkl, Zhou). | **None**. Require an actual sequence of visual inferences or constructions with verifiable intermediate states. |
| Faded worked example | **None** for an indivisible fact. Withholding its answer creates retrieval practice. | **Moderate** for a solvable missing step within a supported solution (Renkl). The best schedule is open. | **None**. Omit a recoverable visual step only if enough information remains and its correctness can be checked. |

Numerical answers ([#156](https://github.com/Mosaic-Labs-Dev/vanilla/issues/156)) and expressions ([#98](https://github.com/Mosaic-Labs-Dev/vanilla/issues/98)) are worded response forms. Require a target that admits that form, specified units or symbolic equivalence where relevant, and enough evidence for each part. [#159](https://github.com/Mosaic-Labs-Dev/vanilla/issues/159) reuses a figure. A figure can support several question formats and reusing one does not test generation of a code-rendered lesson.

## Offline check of what passes today

**Scope.** Zero real courses or private items. [Run 001](../evidence/simulator-run-001.md#setup) describes one university electronics map with 521 items, but its files are outside this repository. I used one synthetic geometry lecture with three items, one minimal witness per demand, and a matching and deliberately flawed draft for each. These are constructed contrasts without a sampling or power basis. The example runs the real extraction and short-answer functions with scripted replies, no external model, private material or key. It measures neither prevalence nor the student's own model.

**Replay** at the repository root with dependencies installed and Node 24.

```sh
node --import tsx --conditions=development --input-type=module <<'JS'
import assert from "node:assert/strict";
import { FakeLlm } from "./packages/core/src/llm/fake-llm.ts";
import { extractLectureItems } from "./packages/core/src/extraction/lecture-items.ts";
import { generateShortAnswer } from "./packages/core/src/questions/short-answer.ts";
const cases = [
  ["fact", "Recall the number of sides of a triangle", "A triangle has three sides.",
   ["How many sides has a triangle?", "Three."],
   ["Find the area of a triangle of base 6 cm and height 4 cm.", "12 cm²."]],
  ["procedure", "Apply the rectangle area rule",
   "For rectangle area multiply length by width and give square units.",
   ["Show the area calculation for a 7 cm by 3 cm rectangle.", "7 × 3 = 21 cm² or equivalent."],
   ["Show the area calculation for a 7 cm by 3 cm rectangle.", "Any answer containing 21."]],
  ["diagram", "Read the middle vertex of a drawn chain",
   "In the chain A---C---B the middle vertex is C.",
   ["In A---C---B which vertex is in the middle?", "C."],
   ["Which vertex is in the middle of the diagram below?", "C."]]
];
const items = cases.map(([slug, label, sourceQuote, good], i) => ({
  slug, label, sourceQuote, exampleQuestion: good[0], subtopic: "Shapes",
  section: 0, topicId: null, pages: [1]
}));
const lecture = { name: "shapes.pdf", pages: [items.map(i => i.sourceQuote).join("\n")] };
const sections = [{ title: "Shapes", firstPage: 1, lastPage: 1 }];
const extracted = await extractLectureItems(
  new FakeLlm([JSON.stringify({ sections, items })]), lecture, []
);
assert.deepEqual(extracted.ungrounded, []);
assert.equal(extracted.items.length, cases.length);
for (const [i, item] of extracted.items.entries()) {
  for (const [prompt, criteria] of cases[i].slice(3)) {
    const reply = { version: 1, format: "free-text", answerType: "text", prompt,
      itemIds: [item.id], rubric: [{ itemId: item.id, marks: 1, criteria }] };
    const draft = await generateShortAnswer(new FakeLlm([JSON.stringify(reply)]), [item]);
    assert.deepEqual(draft, reply);
    console.log(item.id, draft.prompt, criteria);
  }
}
JS
```

The sole checker was the author, an automated agent. There were no human raters. Agreement is unavailable. I inspected each response contract for enough givens, whether it requires an unchosen skill or omits the chosen one, and whether full credit requires the source-supported performance. Basic arithmetic is treated as given for the rectangle task. The ASCII chain is a minimal spatial display, a poor proxy for a complex figure.

| Draft in replay order | Answerable as shown? | Skill drift? | Criterion aligned? |
| --- | --- | --- | --- |
| Fact A | Yes | No | Yes |
| Fact B | Yes with an outside area rule | Yes, area replaces side count | No, credits area |
| Procedure A | Yes | No | Yes |
| Procedure B | Yes | No in prompt | No, omits working and units |
| Diagram A | Yes | No | Yes |
| Diagram B | No, display missing | Indeterminate without display | Source key matches but cannot score this prompt fairly |

All six drafts passed the structural checks. Three met all content criteria by construction. A quote match also passed for each item. The example question is available to the authoring path, outside the displayed prompt. Content-pass rejections, retries and fallbacks under #154 or #404 were **unobserved**. This is strong evidence of a narrow code limitation and no estimate of model quality.

## A real change of response format

**Chen, Z. & Moore, S. (2025–26).** *Torque Balance On a Rod*, ESTELA introductory physics problem bank. [Numerical source](https://github.com/Zhongzhou/ESTELA-physics-problem-bank/blob/637ac4107a4b5a74efdd15db17f40371eea16619/PHY%20I%20Mechanics/9_Rotational%20Motion/PHY1-RM-TBOR-11112025/PHY1-RM-TBOR-11112025.yaml) and [multiple-choice conversion](https://github.com/Zhongzhou/ESTELA-physics-problem-bank/blob/637ac4107a4b5a74efdd15db17f40371eea16619/PHY%20I%20Mechanics/9_Rotational%20Motion/PHY1-RM-TBORMC-11102026/PHY1-RM-TBORMC-11102026.yaml), [CC BY-NC 4.0](https://github.com/Zhongzhou/ESTELA-physics-problem-bank/blob/637ac4107a4b5a74efdd15db17f40371eea16619/LICENSE). Read both archived YAML files on 2026-12-16. Public teaching artefacts, no learner observations or independent peer review assumed. I chose this one family because the conversion explicitly identifies its parent. No random sample.

Reproduce with Python 3 and PyYAML in the directory containing both linked files.

```python
import yaml
from collections import Counter

def read(stem, kind):
    with open(stem + ".yaml", encoding="utf-8") as f:
        rows = yaml.safe_load(f)["questions"]
    data = {q[kind]["id"]: q[kind] for q in rows}
    assert len(rows) == len(data)
    return data

a = read("PHY1-RM-TBOR-11112025", "numerical")
b = read("PHY1-RM-TBORMC-11102026", "multiple_choice")
assert a.keys() == b.keys()
print(Counter((a[i]["title"] == b[i]["title"], a[i]["figure"] == b[i]["figure"],
               a[i]["text"] == b[i]["text"], len(b[i]["answers"])) for i in a))
# Counter({(True, True, False, 7): 30})
```

All 30 pairs preserve title and figure reference while changing the exact text. This counts string differences, including any purely typographic changes. All 30 numerical prompts ask for a force or weight rounded to the nearest integer. None asks learners to show their working. For a concrete check, I read both q1 stems. They ask for the force to balance torques, but the rod and block weights change from 8 and 4 N to 42 and 5 N. Both state the positions and angle in words. I label q1 procedural and would not infer diagram dependence just from its image reference. If the objective is selecting a valid rounded result, a choice task is plausible. If it is producing the torque equation, selecting a number leaves the working unseen. Neither filenames nor this comparison validate the images, keys or equivalence of difficulty. **Strong** for these metadata differences, **weak** for feasibility of changing response form and **none** for equal skill evidence.

## Literature checked

Targeted evidence review on **2026-12-16**. I followed the issue's leads and checked archived sources for question generation, response format, procedural instruction and contrary results. This is a purposive search with uneven access. The date applies to each entry. Author conflicts, exact ages and review details beyond those reported here remain unverified. Text transcriptions can lose layout. No primary experiment in this set compared all formats, used the student's model in this product or measured per-pair rejection rates.

### Can generation preserve the target?

- **Moore, S., Schmucker, R., Mitchell, T. & Stamper, J. (2024).** [Automated generation and tagging of knowledge components from multiple-choice questions](https://arxiv.org/abs/2405.20526), arXiv 2405.20526. Read the [mirrored abstract](https://github.com/Luvata/arxive/blob/0caea4ac916f865b88c688642f88025c449240f9/pages/2024-06-03-cs-cl.html#L453-L455) only. Treat as preprint evidence. GPT-4's best strategy matched assigned components on 56% of existing higher-education chemistry questions and 35% of e-learning questions. Three experts per domain assessed discrepancies and favoured generated components about two-thirds of the time. A mismatch can reflect a defensible alternative label. The abstract does not establish item counts here. **Weak** for auditing tags, **none** for rates of drift in newly written questions.
- **Kurdi, G., Leo, J., Parsia, B., Sattler, U. & Al-Emari, S. (2020).** [A systematic review of automatic question generation for educational purposes](https://doi.org/10.1007/s40593-019-00186-y), *International Journal of Artificial Intelligence in Education* 30, 121–204. Peer-reviewed secondary evidence. Checked the [archived review](https://github.com/Primarizki21/kapita-uas-2026/blob/fcfb71682333a0a06085b68e2ab6440f117ff4bb/papers/md/ref03-kurdi-2020.md#L980-L999) and its evaluation and limitations sections. Of 93 papers from 2015 to early 2019, the text-based group included 21 focusing on free response, 18 on multiple choice and three on both. These are counts of approaches across domains, without a shared student population. Weak reporting of evaluators, underrepresentation of non-English work and ten unavailable papers constrain inference. **Moderate** for reporting generation and evaluation separately, **weak** for current LLMs.
- **Qiu, Y., Deng, Y., Yao, Q., Zhang, Z., Dong, Z., Yao, C. & Chen, J. (2025).** [Think both ways: Teacher-student bidirectional reasoning enhances MCQ generation and distractor quality](https://doi.org/10.18653/v1/2025.findings-acl.432), *Findings of ACL 2025*. Peer-reviewed conference research. Archived paper, table 2 and human evaluation. Three English-proficient annotators rated generated questions on 50 sampled FairytaleQA narrative examples. BiFlow's mean relevance was 4.62/5 versus 3.43 for standard prompting and 4.91 for reference questions. Better generation is possible, but topical relevance cannot identify exact prerequisite demands or establish answerability. No student outcome in this comparison. Zhejiang and Chinese national research support acknowledged. **Weak** for using relevance in this screen.
- **Fernandez, N., Scarlatos, A., Feng, W., Woodhead, S. & Lan, A. (2024).** [DiVERT: Distractor generation with variational errors represented as text for math multiple-choice questions](https://doi.org/10.18653/v1/2024.emnlp-main.512), *EMNLP 2024*. Peer-reviewed conference research. Archived paper, dataset, table 1 and limitations. On 1,434 Eedi maths questions aimed mainly at ages 10–13, DiVERT beat GPT-4o baselines on the authors' Proportional@10 metric but generated distractors sometimes failed to match their proposed errors. One author was affiliated with Eedi. **Moderate** for checking content beyond a valid choice structure, **weak** for claims about what an individual learner did. This cautions against reading a specific diagnosis directly from [proposed ADR-0042](../decisions/0042-misconception-distractors.md).

### Can the learner show the same skill?

- **Butler, A. C., Karpicke, J. D. & Roediger, H. L. III (2007).** [The effect of type and timing of feedback on learning from multiple-choice tests](https://doi.org/10.1037/1076-898X.13.4.273), *Journal of Experimental Psychology: Applied*, 13, 273–281. Peer-reviewed controlled experiments, archived article, methods and figure 2 discussion. Two samples of 48 and 40 Washington University undergraduates read general knowledge passages, chose among six options, then later supplied answers to cues. Later production could fail after a correct choice and succeed after an incorrect choice with feedback. Feedback and delay intervene, so this comparison cannot isolate a pure format effect. McDonnell Foundation and Institute of Education Sciences support. **Moderate** for feasibility of both factual tasks, **weak** for extrapolating to cards or open explanations.
- **Renkl, A., Atkinson, R. K. & Maier, U. H. (2000).** [From studying examples to solving problems: Fading worked-out solution steps helps learning](https://escholarship.org/uc/item/81b9j9hs), *Proceedings of the 22nd Annual Conference of the Cognitive Science Society*, 393–398. Peer-reviewed [proceedings text](https://github.com/anselmrothe/dtm/blob/e752f646904f8f9dd6764019747b7c59dcbca63b/text_data/volume_22/From%20Studying%20Examples%20to%20Solving%20Problem%20Fading%20Worked-Out%20Solution%20Steps%20Helps%20Learning.txt). Two German ninth-grade electricity classes (20 and 15 pupils, teacher a coauthor) and a randomised lab experiment with 54 Mississippi State psychology students studying probability used three-step solutions. Both experiments scored problem solutions with partial credit. The authors did not directly assess self-explanations. Fading beat alternating complete examples and problems on near transfer. Neither experiment showed a statistically reliable far-transfer benefit. Classroom allocation, small samples, age of the study and structured tasks limit generalisation. **Moderate** for procedural applicability, **none** for inventing steps around a fact.
- **Zhou, G., Price, T. W., Lynch, C., Barnes, T. & Chi, M. (2015).** [The impact of granularity on worked examples and problem solving](https://github.com/anselmrothe/dtm/blob/e752f646904f8f9dd6764019747b7c59dcbca63b/text_data/volume_37/The%20Impact%20of%20Granularity%20on%20Worked%20Examples%20and%20Problem%20Solving.txt), *Proceedings of the 37th Annual Conference of the Cognitive Science Society*, 2817–2822. Archived conference paper, NSF-supported university probability tutor experiment, 266 randomised and 159 analysed. Mean training took 112.80 minutes for random step-level decisions and 92.23 for random whole-problem decisions. Overall post-test differences were inconclusive. Attrition and random policies limit generalisation. **Moderate** for testing the time cost of step choices, **none** for an optimal schedule. See [#403](https://github.com/Mosaic-Labs-Dev/vanilla/issues/403).
- **Unverified lead.** Atkinson, R. K., Derry, S. J., Renkl, A. & Wortham, D. (2000). [Learning from examples: Instructional principles from the worked examples research](https://doi.org/10.3102/00346543070002181), *Review of Educational Research*, 70, 181–214. Could not verify the review text, included populations or conflicts. **None** assigned from this lead. Renkl's experiment above is a separate paper.

## Recommendation for #171 and #79

**Recommend option B in [#303](https://github.com/Mosaic-Labs-Dev/vanilla/issues/303)** for human decision. [Proposed ADR-0106](../decisions/0106-format-eligibility.md) adds the following rule. Confidence is high that the response requirement matters, low that this particular screen optimises exam marks per minute. A blanket ban by label would lose legitimate cases such as the torque conversion. Generating everything and filtering afterwards might find unexpected valid solutions but spends time on known mismatches.

1. **Identify the task before ranking.** For the chosen set, record the required action and response, permitted cues, essential materials, source evidence and independently checkable criteria. For lessons also identify the assessment that follows. Keep these judgements local to the pairing and revisit them when the source, target, presentation or capabilities change. Do not infer that all items contain a figure or steps. [Lecture extraction](../../packages/core/src/extraction/lecture-items.ts) asks for a quote and example and checks quote occurrence, while [uploaded pages](../../packages/core/src/extraction/document.ts) are text. The study labels above are absent from the production schema.
2. **Admit only supported candidates.** Mark eligible if the format can elicit or demonstrate the intended work with the supplied evidence, no extra required skills and assessable parts. Mark ineligible on contradiction, such as cueing an answer that must be generated unaided. Mark unknown if target, materials or rubric feasibility cannot be established. Seek missing evidence before reconsidering unknowns. Distinguish feasibility from technical availability and exclude unavailable implementations from live ranking. These states are proposed judgements, without a confidence cutoff.
3. **Score what can actually be delivered.** At [0afa790](https://github.com/Mosaic-Labs-Dev/vanilla/tree/0afa7902daed539fc1d8b177b8b3f426bd6b0599), [scoreCandidates and candidatesFor](../../packages/core/src/selector/score.ts) apply the prerequisite guardrail and expand each remaining item into five lessons with a worded check when untaught or five practice formats otherwise. There is no content test. [selectNext](../../packages/core/src/selector/select.ts) is still a placeholder. Check each lesson **and** its worded follow-up before ranking. If a worded check cannot elicit the skill, that combination cannot ship as scored. A different follow-up needs its own feasibility, time and score. Preserve teach-first. Prepare heavy work in the background under [ADR-0032](../decisions/0032-heavy-formats-prepared-ahead.md) and follow video immediately with a question under [ADR-0031](../decisions/0031-rich-formats.md).
4. **Validate the actual output.** A supported candidate can still fail. Check answerability, key and units where applicable, drift, rendering and rubric alignment via [#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154) and [#404](https://github.com/Mosaic-Labs-Dev/vanilla/issues/404). Correct tags under ADR-0027, then assess a changed set as a new target. Record reasons for rejection and regeneration separately. Rerank remaining eligible, available alternatives for the same target and validate the replacement, including a text fallback. Record fallback success under its actual format. When exhausted, report the uncovered target and consider other candidates. Preserve the empty result of `pickNext` if none remains. No credit or misconception follows from a failed draft, skipped target or unobserved self-check.
5. **Report gaps explicitly.** [QuestionSpec v1](../decisions/0080-question-spec.md) provides free-text and single-choice shapes. That contract establishes no generator coverage. As [#303](https://github.com/Mosaic-Labs-Dev/vanilla/issues/303) records, open-ended, drawing, card and code-rendered image generation need explicit scope. [#102](https://github.com/Mosaic-Labs-Dev/vanilla/issues/102) rendering also needs a script and a follow-up question. Leave scope and sequencing to the owner, including [proposed ADR-0034](../decisions/0034-widgets-before-video.md). For [#99](https://github.com/Mosaic-Labs-Dev/vanilla/issues/99) require a real solution with recoverable omissions before considering how fast to fade.

**No parameter change.** [B22](../parameters.md#b22) and [B23](../parameters.md#b23) are gain priors conditional on attempting a suitable format. A gain multiplier cannot establish eligibility. [Simulator run 002](../evidence/simulator-run-002.md) reports 1 win and 0 losses in run 001 and 14 wins and 0 losses in run 002 for per-format gains. Its world shares the selector's multipliers. Neither test measures whether the output preserved the target. Leave accepted ADRs, simulator results, map types, register and live selection unchanged.

## How to challenge this proposal

- **Future local validation.** With authorised material and the student's own model, enumerate all items in each available course and all ten formats, keeping [proposed reserved papers](../decisions/0044-reserve-past-papers-use-isomorphs.md) out of practice. Record the eligible, ineligible, unknown and unavailable denominators separately, cross-tabulating availability within each eligibility state. Include mixed and poorly sourced targets. Use the whole available frame where feasible. Otherwise publish course and item counts, selection and omissions, stratify by required action and justify precision from the desired uncertainty and observed variation. This note supplies no minimum sample.
- **Check both error directions.** In an offline review, attempt excluded as well as admitted pairs where implementations exist. Blind independent subject reviewers to the screen's judgement. Record qualifications, number of checkers, disagreements, raw agreement and a chance-corrected measure where identifiable before adjudication. Record answerability, required versus chosen items and each rubric part against the source. Keep first attempts, validator failures, retries, drops and successful replacements separate. Compare human-valid original outputs per attempted pair and per eligible pair, retaining unattempted pairs as unknown. Include coverage lost through false exclusion, drift missed by the validator and total time, including failed calls. Report uncertainty by course and item rather than treating retries as independent.
- **Challenge selection separately.** Under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md), compare screening with generate-then-check at common seeds, exam dates and study minutes. Vary true mismatches, false exclusions, missing materials and fallback costs independently of the selector. Report target coverage, time, exam marks, time to target and session endings, including when the screen loses. Reconsider if withheld valid tasks or overhead outweigh avoided failures. Keep learner data local and separate under [ADR-0006](../decisions/0006-per-student-data-only.md). Later per-student observations could rank already supported candidates by validated success and time. Observing only selected outputs cannot recover success on excluded pairs.
