# Which past papers should be saved for timed conditions?

[Research #405](https://github.com/Mosaic-Labs-Dev/vanilla/issues/405) · [C30](../parameters.md#c30) · [Decision review #431](https://github.com/Mosaic-Labs-Dev/vanilla/issues/431)

**Ask the student before publishing each paper.** Offer “Save for timed conditions” and “Allow direct practice” with neither preselected. Leave the automatic count unset. This is a proposal for [#402](https://github.com/Mosaic-Labs-Dev/vanilla/issues/402), based on team judgement. Its benefit is **unverified**.

Two students can upload the same papers on the same date with the same exam date. One has already attempted the newest paper and wants to practise its questions. The other has kept it unseen for a timed sitting. A rule based only on years, counts and time remaining must give them the same recommendation. Even a planner that knows how many sittings fit cannot infer which originals they have seen.

An accidental preview cannot be taken back. The effect on learning or timed marks is unknown. Saving too many papers can also cost practice time, especially if no suitable variants are available. Asking adds friction to the [one confirmation screen](../decisions/0050-extraction-pipeline.md#step-0-sort-the-files). Test these costs together.

## What can be inferred at upload?

| Rule | Why consider it | Failure case |
| --- | --- | --- |
| Allow all | Most originals for direct practice and style examples | Even one preview can defeat an intended first attempt. Upload alone reveals no question. |
| Save all | Protect every original until the student opts out | A student who has already done them all may lose every useful example with no gain in novelty. |
| Save the latest count | Predictable size, bounded by stock | A tie needs extra information. The newest paper may have been done yesterday. A fixed count can take the whole collection. |
| Save a span of years | No arbitrary split within a year | A span can contain no papers or several forms per year. No defensible rank for an undated paper. |
| Save as many as planned sittings | Adapts to capacity | The same capacity permits different choices of paper, or a repeat sitting. Weeks alone give neither session length nor frequency. |
| Ask on each new row | Student can use their own history and plans | Slower, especially with many papers. A hurried choice can still be wrong. |

[ADR-0008](../decisions/0008-architecture-map-loop-calendar.md) describes a calendar. I found no timed-paper planner in this revision. If one is built, it could suggest at most the smaller of the number of suitable unseen papers and the number of feasible sittings for distinct originals. Count only slots long enough for the intended paper, matched to the student's plans. That is an upper bound, not a target. Ask even then. Without a plan, make no suggestion. No session frequency or duration is assumed here.

## Proposed rules for #402

- **Before publication** show metadata and the two unselected options on the existing screen. Explain that allowing practice may reveal questions and answers. Require a choice for each paper included, even if there is only one. On cancel, exclude or defer the undecided paper and its answers. Do not show previews. With no papers, skip this question.
- **Year unknown** after asking per [ADR-0021](../decisions/0021-item-weight-sources-year-aware.md) stays null for an upload. Same choice, no ranking. Ties need no tie-break. Age, a previous attempt or an older syllabus never implies permission. Someone who has done a paper may want direct practice or a timed repeat for pacing.
- **Later uploads or edits** ask for each new paper. Preserve choices for the same paper and version. Never re-rank, automatically flip a flag or treat a new filename as permission to use a protected copy. Resolve uncertain duplicates before release. Only the student changes a confirmed choice, including after a sitting. Recheck eligibility before each use, including queued examples. Switching protection back on cannot undo an earlier disclosure or guarantee the paper was unseen elsewhere.
- **Linked material** follows the paper, including later answer keys, worked solutions, mark schemes and revealing walkthroughs. Year can suggest a link. Verify the paper and form before using a scheme to split marks. Never match two missing years. Keep unresolved material out of practice. If a file covers several papers, withhold it while any link is unresolved or protected. A missing key need not prevent a paper choice.
- **Online** keep [ADR-0028](../decisions/0028-search-for-missing-past-papers.md)'s official-source, fit, course, paper and year checks. Link rather than re-host. An unconfirmed online year still fails that check. Ask the same reservation question separately. Other courses or boards can at most supply practice, never weights. Neither upload, public availability nor choosing direct practice establishes rights to store, send, adapt or display material ([#406](https://github.com/Mosaic-Labs-Dev/vanilla/issues/406)).
- **Practice** excludes protected originals and revealing answers from questions, hints, feedback, tutor responses and [style examples #158](https://github.com/Mosaic-Labs-Dev/vanilla/issues/158). Direct practice requires an explicit off choice and independent permission. [Isomorphs #100](https://github.com/Mosaic-Labs-Dev/vanilla/issues/100) may draw privately on permitted originals, subject to [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md)'s separate checks. Those checks cannot guarantee novelty. If nothing qualifies, use other material or omit the example. Do not fall back to the original.
- **Weights** keep the same authorised tags, mark shares and weighting eligibility on either choice. [ADR-0059](../decisions/0059-topic-weights-bayesian-update.md) proposes changing ADR-0021's recency rule, counting current-format, current-syllabus papers fully, discounting older regimes and excluding removed topics. C30 decides none of these. Do not impute a syllabus regime or a date for chronological fitting from the flag. This makes no change to how strongly to update after a timed attempt (C33).

### Configuration and state

The [shipped YAML](../../packages/core/tunables.yaml) omits C30. For #402 propose this [spec](../../packages/core/src/tunables/spec.ts), demonstrated below only in memory.

```yaml
C30: {name: Automatic reservations, description: Papers to preselect, group: C, type: number, integer: true, min: 0, value: null}
```

The unit is whole papers. Zero is the mathematical lower bound of a count. No number, including zero, has been chosen. Explicit null means the count is TBD. In that state ask, without reading a number. Persist a Boolean per confirmed paper only (true for save, false for allow). A pending row is transient. Missing historical choices must also be withheld pending confirmation.

Under that future contract check the declaration and [resolve for the student](../../packages/core/src/tunables/tunables.ts) using `forStudent`. Require `spec("C30").value === null` **and** `sourceOf("C30") === "unset"`. The former alone misses manual and learned overrides. `get` throws on unset. Treat a missing declaration or unsupported value (default or override) as a configuration error. Surface it, preserve existing decisions and withhold new papers until resolved. Do not learn, offer numeric overrides or silently substitute a threshold before a reviewed policy exists. See [ADR-0047](../decisions/0047-tunables-file-and-mcp-tool.md) and [ADR-0048](../decisions/0048-tunables-guardrails.md).

## Evidence and limits

Read 2026-12-16. This is a targeted review of available retrieval and feedback research, course guidance, archive metadata, interface guidance and the local evidence. It is not a systematic review. I found **no direct estimate** here of the best number to reserve, the effect of merely seeing a paper before a timed sitting, or students' willingness to choose. None of these sources compares upload defaults. Ages and competing interests are unverified unless indicated.

### How many papers might need a decision?

- **Vanilla, [Simulator run 001, Setup](../evidence/simulator-run-001.md#setup)**, internal report. One university electronics course with 521 items, 577 links and six tagged papers. Rotating a held-out paper for scoring tests a simulator, not real sitting capacity. [ADR-0050 step 0](../decisions/0050-extraction-pipeline.md#step-0-sort-the-files) separately reports four study aids for 2022–2025 classified as other. I could not inspect private inputs or infer that those years describe the six papers. **Moderate** for local examples, **none** for student intentions.
- **UC Berkeley, Data 8, Spring 2025, [Resources](https://github.com/data-8/sp25/blob/44cf97f5ec30eeb684c39373cb5120945fb7b204/resources.md#L51-L65) and [Past exams](https://github.com/data-8/sp25/blob/44cf97f5ec30eeb684c39373cb5120945fb7b204/_includes/past-exams.md#L1-L27).** Official university course table, Fall 2016 through Fall 2024. In 25 semester rows I counted 23 final exam links labelled “Exam”, three in 2024 alone. Ten final links were in recommended rows, none of them in 2024. Staff discuss instructor alignment and changes in material and syntax. The Summer 2021 row lists solutions without corresponding exam links. **Strong** for the possibility of ties and isolated answers, **weak** for a typical upload. A public archive may be much larger than a student's folder.

To reproduce, save the linked table's raw Markdown as `past-exams.md` and run Python 3 in that directory. This counts labels in the final column alone, excluding practice labels. I did not inspect linked papers, infer eligibility or sample learner records.

```python
from pathlib import Path
lines = Path("past-exams.md").read_text(encoding="utf-8").splitlines()
rows = [line.split("|")[1:-1] for line in lines[2:]]
finals = [r for r in rows if "[Exam](" in r[2]]
print(len(rows), len(finals), sum("2024" in r[0] for r in finals),
      sum("📍" in r[0] for r in finals))  # 25 23 3 10
```

- **MIT OpenCourseWare, 18.01SC Single Variable Calculus, Fall 2010, [Syllabus, exams](https://github.com/mitocwcontent/18.01sc-fall-2010/blob/06c7796c04fe341e386a964221b6dc89c3ed8721/content/pages/syllabus.md#L92-L94).** The course advises one hour per unit exam and three for the final. **Moderate** evidence of differing time requirements even within one course. Older self-study guidance with no measured completion rates. Neither time is a scheduling assumption for Vanilla.
- **Government Digital Service, GOV.UK Design System, [Radios](https://github.com/alphagov/govuk-design-system/blob/11861b237c8220c1ec084a0334e1ec6847525589/src/components/radios/index.md#L14-L35)**, contemporary design guidance. Advises against preselection because users may miss a question or submit the wrong answer. **Weak** transfer from public-service forms. No student sample or estimate of the burden of repeated choices.

### Does earlier access hurt?

- **Butler, A. C., Karpicke, J. D. & Roediger, H. L. III (2007).** [The effect of type and timing of feedback on learning from multiple-choice tests](https://doi.org/10.1037/1076-898X.13.4.273). *Journal of Experimental Psychology: Applied*, 13(4), 273–281. Read the archived article, particularly pp. 275–279. Peer-reviewed controlled US lab experiments with Washington University undergraduates (48 and 40), supported by the James S. McDonnell Foundation and Institute of Education Sciences. Participants read 12 passages, answered 40 six-choice questions and later completed cued recall including eight initially untested items. Mean fractions correct for no prior test, test without feedback and test with feedback pooled across conditions were .31, .51 and .70 after a day, and .26, .42 and .65 after a week. The corresponding week-later fractions giving incorrect lures were .18, .26 and .13. **Moderate** for the effect of practising specific material on later responses. Reuse can teach, and errors can persist. **Weak** for C30. Format changed and there was active retrieval, unlike a preview. Better recall need not indicate inflated marks.
- **Reilly, W. B., Antony, J. W. & Ranganath, C. (2023 repository).** [The limited reach of retrieval practice: Practice of science text material enhances retention of practiced material, but unpracticed material is unaffected](https://github.com/wbreilly/selective_retrieval_practice_science_texts/tree/53b47afd70c3551f3e49d0066c1f2a941f85bf2c). Read the authors' README and archived [Experiment 1 analysis](https://github.com/wbreilly/selective_retrieval_practice_science_texts/blob/53b47afd70c3551f3e49d0066c1f2a941f85bf2c/viruses_stats_imac2.nb.pdf), labelled under review by the repository. Science-text study, 170 participant IDs (the model identifies them by `mturk_id`). Mixed models of recall favoured practice of main and peripheral ideas over no practice on the corresponding material (p = .0003 and p < .0001). For 31 unpractised idea units the overall group test reports p = .082. The peripheral-practice contrast against no practice was negative (p = .0208). Multiple unadjusted comparisons and model interactions limit that contrast. In the separate multiple-choice model, comparisons with no practice were inconclusive for inference (main p = .9104, peripheral p = .3806) and memory (p = .9879 and .8283). **Weak** for transfer. Neither the title nor the overall test establishes equivalence. Do not assume practising a related item replaces access to a particular original.
- **Karpicke, J. D. (2017).** [Retrieval-based learning: A decade of progress](https://doi.org/10.1016/B978-0-12-809324-5.21055-9). *Learning and Memory: A Comprehensive Reference*, 2nd ed., vol. 2, 487–514. Archived narrative review by a coauthor of the 2006 experiment. Figure 3 reports a passage-learning comparison favouring repeated study after five minutes and repeated recall after a week. Section 2.27.3.1 discusses transfer and limits to simple format matching. **Weak** indirect background. I did not independently verify the original Morris et al. (1977) or Roediger & Karpicke (2006) papers cited by ADR-0044. Matching encoding and retrieval processes does not establish the benefit of withholding an intact timed exam.

## Code audit and reproducible checks

Reviewed [0afa790](https://github.com/Mosaic-Labs-Dev/vanilla/tree/0afa7902daed539fc1d8b177b8b3f426bd6b0599). **Strong** for current interfaces only. No reservation policy runs here.

- [Core extraction](../../packages/core/src/extraction/extract.ts) supports initial upload. Its optional confirmation covers filename, kind, number and year. It rejects missing paper years, mark schemes and additions to a populated map. [Web review](../../packages/web/src/upload-panel.ts) also requires a year. [Paper processing](../../packages/core/src/extraction/past-papers.ts) and [stored records](../../packages/core/src/db/map-data.ts) can represent null. Supporting a genuinely unknown year needs a coordinated change to validation and [tests](../../packages/core/test/extract.test.ts). The unattended path must not silently accept direct practice.
- [Web coverage warnings](../../packages/web/src/upload.ts) use filenames and counts. [Map reads](../../packages/core/src/db/map-store.ts) distinguish the graph from the full record, which can include shortened question prompts. [The papers CLI](../../packages/web/src/cli/papers.ts) can write those prompts to a report. Keep diagnostics separate from practice and check exports. [Selector inputs](../../packages/core/src/selector/stored-items.ts) take marks separately. No need identified to show original text to allocate shares. A [question spec](../decisions/0080-question-spec.md) alone cannot identify revealing prose.

From the repo root with dependencies and Node 24, run the following. The first checks exercise the existing reader and synthetic geometry fixture. The part projection drops the question text before recalculating item shares. The last checks illustrate the proposed rule for direct access assuming other permissions hold. They test a sketch, not production protection.

```sh
node --import tsx --input-type=module <<'JS'
import assert from "node:assert/strict"
import { emptyMap, extractMap, itemSharesFrom, loadTunables, parseTunables,
  Tunables, TunableNotSetError } from "./packages/core/src/index.ts"
import { geometryCourse } from "./packages/core/test/fixtures/geometry/course.ts"

const id = "C30", base = await loadTunables()
assert.throws(() => base.spec(id), /Unknown tunable/)
const t = new Tunables(parseTunables(
  "C30: {name: Automatic reservations, description: Papers to preselect, group: C, type: number, integer: true, min: 0, value: null}"))
assert.equal(t.sourceOf(id), "unset")
assert.throws(() => t.get(id), TunableNotSetError)
for (const kind of ["manual", "learned"]) {
  const s = t.forStudent(t.withOverride({}, id, kind, 0))
  assert.equal(s.spec(id).value, null)
  assert.equal(s.sourceOf(id), kind)
}

const {documents, llm} = geometryCourse()
let p
await extractMap(llm, documents, emptyMap(), {save: async course => { p = course.papers[0] }})
const shares = itemSharesFrom(p.parts.map(({id, share}) => ({id, share})), p.tags)
assert.deepEqual({...shares}, {...p.itemShares})
assert.deepEqual({...shares}, {"l1-area": 1/3, "l2-volume": 2/3})

// Proposed behaviour only. A and B share a year, U has no year.
const saved = new Map([["A", true], ["B", false]])
const direct = ids => ids.length > 0 && ids.every(key => saved.get(key) === false)
assert.equal(direct([]), false)
assert.equal(direct(["U"]), false)
assert.equal(direct(["A", "B"]), false)
assert.equal(direct(["B"]), true)
saved.set("U", false)
assert.equal(direct(["U"]), true)
assert.equal(direct(["A"]), false)
saved.set("B", true)
assert.equal(direct(["B"]), false)
JS
```

Expected exit 0. Unknown declaration, unset read and both override cases behave as above. The area and volume shares are one third and two thirds. These are within-paper shares, not a forecast of exam marks.

## What would change the recommendation?

First test with dummy papers so an accidental display costs no real attempt. Include missing years, ties, prior attempts, later additions, abandoned reviews, option changes, stale previews and mixed answer files. Verify identical tags and weights across choices. With consent, compare an explicit choice with editable suggestions against privately recorded intentions across different collection sizes. Record confirmation time, abandonment, corrections, unintended reveals, missed direct practice and actual timed sittings. Do not treat passive acceptance as a correct guess. Test retention on independent matched forms separately from repeat scores. Reconsider suggestions only if they reduce burden without sacrificing protection or useful practice. No such comparison is available here.
