# May a generated question be shown again word for word?

[Research #430](https://github.com/Mosaic-Labs-Dev/vanilla/issues/430) · [Content cache #150](https://github.com/Mosaic-Labs-Dev/vanilla/issues/150) · [ADR-0093](../decisions/0093-question-irt-inputs.md)

**Reuse prepared, unseen questions. Do not serve an exposed question as a new exercise.** A student can revisit a lesson or look at history without creating a scored turn. A delivery retry still belongs to its original turn. This conservative proposal is team judgement. Its effect on [exam marks per study minute](../decisions/0003-objective-exam-marks-per-minute.md) is **unverified**.

The same skill can be worth practising again even when the same question is a poor way to measure it. Practising a question can help on a different test. Remembering the particular answer can also make performance look better than it would on an unseen problem. Those effects can coexist. Neither a waiting period nor a numerical correction is justified here.

## Text proposed for #150

Pending [human review #447](https://github.com/Mosaic-Labs-Dev/vanilla/issues/447), replace the interim sentence in the goal with this rule.

> Reuse prepared but unseen content for the same learner. Serve a generated question or isomorph only if the learner has not already been shown that question. Check the displayed content across entries, versions and turns. A matching generation key finds candidates. It does not establish novelty. On a new presentation record a new question ID and exposure together, even if no answer follows. A delivery retry belongs to the same turn. A student may reread a lesson or history outside assessment without a new question, score or model update. Do not use a lesson to replay a question as new practice. Prefer another eligible unseen question on a miss. Otherwise generate and check a replacement or defer.

Replace the provisional “not served again” test with these acceptance cases.

| Given | Expect |
| --- | --- |
| Prepared and queued but undisplayed, then shown | A hit needs no model call. Record the presentation once for this learner. Keep the cache entry and key unchanged. |
| Shown, then skipped, abandoned, marked wrong or marked right | Never serve as a new exercise, including after restart. Feedback, a later date or a different question ID cannot clear exposure. |
| Same visible question in another entry, generator version, newly generated response, item set or origin | Reject it even if the key changes. Never reveal a reserved original. Do not count a change to metadata, the hidden rubric or the answer key as a variant. |
| Two concurrent requests for that content | Recheck and record exposure atomically in shared core before releasing the prompt. At most one new presentation succeeds. A failed write must not release a prompt. |
| Lost delivery, matching request ID and inputs | Use the receipt to replay the original prompt under [ADR-0092](../decisions/0092-chat-request-id.md) where supported. No second presentation or answer. Changed inputs fail. Treat stale replies as history. |
| Separate learner with the same words | Check only that learner's history. No cross-learner lookup or disclosure. Preserve #150's export and deletion rules. |
| Reread a lesson or consult history | No new attempt or learning credit. Display reads still exclude marker-only keys. Screen embedded exercises and revealed solutions before using related questions. |
| Other eligible unseen material available | Allow that candidate. If none is ready, count generation and checking costs. A rejected replacement must not trigger a fallback to an exposed question. |

### Where identity matters

- A **map item** names a skill. [ADR-0027](../decisions/0027-generate-questions-from-chosen-items.md) can produce many questions for that skill. Keep scheduling the skill. A **cache key** describes the requested material. A **presentation ID** identifies a particular delivery. Neither identifies everything the learner has already seen.
- Check exposure against the learner's displayed prompts, including unanswered and older records, across available channels. Use the visible stem and choices, independent of hidden answers. Treat the same stem with the same choices in a different order as exposed. Check the stem too when the options change. A changed surface can still cue exactly the same answer. [ADR-0026](../decisions/0026-embeddings-shortlist-then-llm-judge.md) proposes finding near duplicates. Review doubtful cases or withhold them. No similarity cutoff or proof of semantic novelty follows here.
- Save exposure when committing a presentation for delivery. Preparation alone does not count. A lost response may therefore cost an unseen candidate. Prefer that to assuming a learner did not see it. A resumed open turn keeps its identity. The [chat retry contract](../decisions/0092-chat-request-id.md) neither requires IDs on all calls nor makes an intentional repeat eligible. No guarantee extends to outside study or unrecorded chat. Use available legacy text and withhold candidates whose exposure is unresolved.
- Preserve [ADR-0080](../decisions/0080-question-spec.md) and [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md) separately. C31 compares a variant to a protected source. Passing that check cannot clear a repeat of the variant itself. Do not store marker secrets in a display fingerprint. [#432](https://github.com/Mosaic-Labs-Dev/vanilla/issues/432) assigns rendered media to #102. This decision concerns content, with no change to media storage.

## Why not allow scored repeats?

**A measurement ambiguity.** Suppose the chance of solving an unseen matched problem after practice is `p`. In a simplified scenario a learner remembers the exact right answer with probability `r` and otherwise solves as usual. Repeat success is `q = r + (1 − r)p`. The excess over unseen performance is `r(1 − p)`. Even knowing `q` exactly leaves both `(p = q, r = 0)` and `(p = 0, r = q)` possible. Wrong-answer memory can move results in the opposite direction. This is a counterexample to identification, not a fitted model.

Comparing the same student's first and later scores cannot recover the two effects by itself. The student may have learned, seen the answer, had a different delay, or been selected to retry *because* the first attempt was wrong. Repeating only past errors creates room for improvement even with unchanged underlying skill. Recording exposure alone cannot resolve these confounds. A fresh ID helps attribution but supplies no new evidence of independence.

**Costs and alternatives.** Exact retrieval can be appropriate when the goal really is recall of that exact fact. A new wording can add reading time, ambiguity or difficulty without changing the target. A ban can exhaust a small bank. Unscored repeat practice could help, but would need explicit separation from assessment, feedback history and a way to test transfer. Lessons can be reread without collecting a new score. A repeat correction or minimum gap assumes more than the evidence supplies. [B6](../parameters.md#b6) models forgetting of a map item. It does not say when wording memory expires.

[ADR-0016](../decisions/0016-extraction-on-students-own-model.md) places model costs on the student's plan or key. A suitable unseen hit needs no model call. Check new content before caching and recheck eligibility locally on a hit. Otherwise a replacement can cost calls, validation, waiting and study time. A plan need not charge per call. Making every presentation from scratch would also discard the value of prepared work and could still generate the same text.

## Evidence for learning and against overinterpreting a repeat

Targeted review on 2026-12-16. I read the following archived texts and analysis outputs, not private learner data. Ratings concern the stated comparison. Direct evidence for a Vanilla reuse rule, a safe gap or a correction is **none**. Ages and competing interests are unverified unless given.

- **Identical practice can transfer.** Karpicke, J. D. (2017), [Retrieval-based learning: A decade of progress](https://doi.org/10.1016/B978-0-12-809324-5.21055-9), *Learning and Memory: A Comprehensive Reference*, 2nd ed., vol. 2, 487–514, §2.27.5.3, pp. 503–504 and Figure 6. This narrative review summarises Butler, A. C. (2010), [Repeated testing produces superior transfer of learning relative to repeated studying](https://doi.org/10.1037/a0019902), *Journal of Experimental Psychology: Learning, Memory, and Cognition*, 36, 1118–1133. Students read educational texts and then reread or took repeated short-answer tests with feedback. After a week both testing conditions helped on new inferences relative to rereading. Rephrasing the questions showed no clear advantage over repeating them. **Weak** for our choice. Secondary account, sample size unverified here. A failure to find an advantage cannot establish equal effects.
- **Some repeated cues are the target.** Lindsey, R. V., Shroyer, J. D., Pashler, H. & Mozer, M. C. (2014), [Improving students' long-term knowledge retention through personalized review](https://doi.org/10.1177/0956797613504302), *Psychological Science*, 25, 639–647, Figure 2 and supplement, Participants and COLT procedure. Peer-reviewed classroom study. Of 179 Denver-area eighth graders (median age 13), 176 took the follow-up. Students translated English cues into Spanish with corrective feedback. At follow-up the authors report 16.5% higher retention under personalised review than massed and 10.0% higher than generic review. The authors declared no conflicts. **Moderate** for scheduling review of trained translations. All schedules used flashcards. The comparison cannot isolate wording reuse or transfer to new applications.
- **Feedback changes later responses.** Butler, A. C., Karpicke, J. D. & Roediger, H. L. III (2007), [The effect of type and timing of feedback on learning from multiple-choice tests](https://doi.org/10.1037/1076-898X.13.4.273), *Journal of Experimental Psychology: Applied*, 13, 273–281, pp. 275–279. Peer-reviewed controlled labs with Washington University undergraduates (48 after a day, 40 after a week). After reading 12 passages, students answered 40 six-choice questions. The final test included those 40 questions and eight initially untested questions, now requiring typed answers. Week-later cued recall was .26 for initially untested facts, .42 after testing without feedback and .65 averaging feedback conditions. Corresponding proportions producing wrong alternatives were .18, .26 and .13. Supported by the James S. McDonnell Foundation and Institute of Education Sciences. **Moderate** for response changes after testing and feedback. The final format changed. This cannot separate transferable knowledge from answer memory or quantify effects of a worked solution.
- **Benefit may be local.** Reilly, W. B., Antony, J. W. & Ranganath, C. (2023 repository), [The limited reach of retrieval practice: Practice of science text material enhances retention of practiced material, but unpracticed material is unaffected](https://github.com/wbreilly/selective_retrieval_practice_science_texts/tree/53b47afd70c3551f3e49d0066c1f2a941f85bf2c), [Experiment 1, science texts](https://github.com/wbreilly/selective_retrieval_practice_science_texts/blob/53b47afd70c3551f3e49d0066c1f2a941f85bf2c/viruses_stats_imac2.nb.pdf). Author analysis output, listed as under review, 170 participant IDs. Mixed models favoured main and peripheral practice over no practice on corresponding recall units (p = .0003 and p < .0001). For unpractised units the overall group test reported p = .082. The peripheral comparison with no practice was negative (p = .0208). Unadjusted comparisons and interactions caution against a general claim of harm or no effect. **Weak** for unseen exam questions. Practice of selected ideas is different from varying a problem's examples.

**Access limits.** I could not independently read Butler (2010), [Pan & Rickard (2018), Transfer of test-enhanced learning: Meta-analytic review and synthesis, Psychological Bulletin](https://doi.org/10.1037/bul0000151), or [Butler et al. (2017), PMID 29265856](https://pubmed.ncbi.nlm.nih.gov/29265856/). The [issue reviewer](https://github.com/Mosaic-Labs-Dev/vanilla/issues/430#issuecomment-7762300587) reports an advantage from varying geology examples on new applications two days later. That potential counterexample concerns different examples, unlike rephrasing a cue. It remains **unverified** here. I assign no quantitative result to the meta-analysis. I found no directly checked adaptive-testing exposure study establishing how to grade a repeated tutor prompt.

## What the current model can see

[Baseline 0afa790](https://github.com/Mosaic-Labs-Dev/vanilla/tree/0afa7902daed539fc1d8b177b8b3f426bd6b0599), checked 2026-12-16. **Strong** evidence about these interfaces only.

- [AttemptStore](../../packages/core/src/db/attempt-store.ts) records a question separately from an answer. [Projected history](../../packages/core/src/db/generated-questions.md) is attempt-based. It omits unanswered presentations, previous feedback and free-text prompts. The store itself does not update ability.
- [IRT](../../packages/core/src/model/irt.ts) uses difficulty, discrimination, guessing and the score. The [ability update](../decisions/0071-ability-update-moment-matching.md) changes belief separately from learning. [FSRS](../../packages/core/src/model/fsrs.ts) takes memory state, grade, time and retention setting, with no prompt identity. [Selection](../../packages/core/src/selector/score.ts) uses ability and memory to score candidates. A repeat that changes a grade can affect those scores if passed through as ordinary evidence.
- [Simulated students](../../packages/sim/src/students.ts) have ability and memory indexed by map item. I found no independent state for remembering an answer to a specific question. Testing a different forgetting curve alone cannot supply that missing comparison.

### Reproduce

Run from the repository root with Node 24 and dependencies. The first part adapts the [storage fixture](../../packages/core/test/question-storage.test.ts) and [#447 probe](https://github.com/Mosaic-Labs-Dev/vanilla/issues/447). It manually feeds full marks to the update. The paraphrase also cues the ohm. It is a control for wording, not a validated transfer question.

The second part varies the grade alone after the same initial “good” review. It holds ability fixed, uses the [selector test](../../packages/core/test/score.test.ts)'s synthetic unit marks, neutral focus, zero difficulty and exam horizon, and compares the next day with no additional review. Dates are examples only. Mean sampling and projection v0 isolate this calculation. The model reads the shipped tunables, including the B7 placeholder. The remaining selector options use the code defaults. No grade is inferred from a response.

```sh
node --import tsx --input-type=module <<'JS'
import assert from "node:assert/strict"
import {AttemptStore, TutorLog, openDatabase, startingAbility, updateAbility,
  loadTunables, reviewFsrs, recallOn, scoreCandidates, settingsFromTunables,
  DEFAULT_OPTIONS} from "./packages/core/src/index.ts"

const t = await loadTunables()
const first = "What is the SI unit of resistance?"
const edited = "Identify the SI derived unit for electrical resistance."
function read(next, skipFirst) {
  const db = openDatabase(":memory:")
  const who = new TutorLog(db).localLearner()
  const store = new AttemptStore(db), sessionId = store.startSession(who)
  for (const [i, prompt] of [first, next].entries()) {
    const spec = {version: 1, format: "free-text", answerType: "text", prompt,
      itemIds: ["r"], rubric: [{itemId: "r", marks: 1, criteria: "Name the ohm"}]}
    const questionId = store.addGeneratedQuestion(who, {spec, difficulty: 0})
    if (!i && skipFirst) continue
    const [part] = store.rubricParts(who, questionId)
    store.addAttempt(who, {sessionId, questionId, response: "ohm", guessing: false,
      partMarks: [{rubricPartId: part.id, score: 1}]})
  }
  assert.equal(db.prepare("SELECT COUNT(DISTINCT id) n FROM questions").get().n, 2)
  const history = store.attemptsWithQuestions(who)
  assert.equal(history.length, skipFirst ? 1 : 2)
  let a = startingAbility(t)
  for (const h of history) {
    const [part] = store.partMarks(who, h.id)
    a = updateAbility(a, h.question, part.score, t)
  }
  db.close()
  return a
}
for (const skip of [false, true]) {
  const a = read(first, skip)
  assert.deepEqual(a, read(edited, skip))
  console.log(skip, a)
}

const day = n => new Date(Date.UTC(2026, 11, 1 + n))
const prev = reviewFsrs(undefined, "good", day(0), t)
const choices = ["skip", "good", "again"]
for (const grade of choices) {
  const memory = grade === "skip" ? prev : reviewFsrs(prev, grade, day(1), t)
  const top = scoreCandidates({now: day(1), examDate: day(21),
    items: new Map([["r", {id: "r", marks: 1, difficulty: 0, prerequisites: [], dependents: []}]]),
    beliefs: new Map([["r", {ability: read(first, true), taught: true, memory}]]),
    speedFactor: 1, focus: {gain: 1, accuracy: 1}, settings: settingsFromTunables(t),
    options: {...DEFAULT_OPTIONS, sampling: "mean", projection: "v0"}, random: Math.random})[0]
  console.log(grade, recallOn(memory, day(21), t), top.score)
}
JS
```

| Two presentations with distinct IDs | Attempt count | Mean ability | Uncertainty |
| --- | ---: | ---: | ---: |
| Both correct, same or reworded | 2 | 1.234348 | 1.134023 |
| First unanswered, second correct, same or reworded | 1 | 0.795275 | 1.271825 |

| Synthetic second event | Predicted recall on day 21 | Highest candidate score in expected marks per minute |
| --- | ---: | ---: |
| No review | 0.701938 | 0.083911 |
| Good | 0.817978 | 0 |
| Again | 0.577159 | 0.006374 |

The histories give identical estimates conditional on identical marks. Feeding a further success raises the mean and reduces uncertainty here. A different review grade changes forecast recall and the value of practising the item. With just one item this does not demonstrate a ranking reversal. No evidence here establishes how often grades change because of exposure, whether the selected policy would improve actual exam marks or whether a learner remembered an answer.

## How to learn more

With consent, compare conditions within a learner over matched sets of skills and counterbalance which problems repeat. Randomise eligibility before the response, keep delays, feedback, practice opportunities and time budgets comparable, and distinguish skips from wrong answers. Include identical prompts, rephrased prompts and different applications. Record actual exposure, worked-answer access, duration, cost and assignment. Keep repeat practice outside live model updates. Compare delayed marks per minute on independent, previously unseen matched problems alongside same-question recall. Check prediction calibration on held-out forms. A small history or poor matching may still leave the effects inseparable.

For a selector change, extend the simulator with a separate prompt-memory state, including scenarios with no such memory, correct or wrong answer recall and transfer. Hold exam forms unseen and vary generation cost and scarcity. Follow [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) before shipping. A simulation can test sensitivity to assumptions. It cannot estimate a learner's exposure effect without observations.
