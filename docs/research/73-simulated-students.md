# What should the simulated student population look like?

**Proposed research for [#73](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73), 2026-12-16.** The hidden students in [makeStudent](../../packages/sim/src/students.ts) decide how hard the world is for every selector the simulator compares ([ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md)). This note checks each population value the issue lists against published data, and says which ones stay **unverified** and what range the simulator should sweep instead.

**Short answer.** Two of the five quantities now have a usable empirical anchor: accuracy on material not yet taught (concept-inventory pretests) and total weekly study time (time-use surveys). Neither transfers directly to one course in this tutor, so both stay **unverified** as point values. Against those anchors the simulated world is harsh on both counts: students start lower than typical pretests and have more tutor time per day than students report studying per course. Answer-time spread has an anchor already ([pace study](308-pace-updates.md)) but the simulator applies it in a way that also inflates mean time. Difficulty-estimate noise and the skip rate have no transferable data. No value in code changes in this note; [the follow-up](#follow-up) lists the simulator changes.

## What the simulator assumes now

Read from [students.ts](../../packages/sim/src/students.ts) and [simulate.ts](../../packages/sim/src/simulate.ts) at `dev` 0aa43a3. Accuracy before teaching was computed with the simulator's own code ([reproduce](#reproduce-the-starting-accuracy)): 200 matched students in the evidence world (20 difficulty draws × 10 students) on the Electronics B review map used in run 001 (521 items, 577 links), true difficulty N(0, 1), discrimination 1. Each item's chance is the ability term × recall × the prerequisite factor from `practicePrerequisiteFactor`, averaged over items.

| Quantity | Current setting | What it implies |
|---|---|---|
| Starting ability | Student N(−1, 0.5) + topic N(0, 0.5) + item N(0, 0.8) logits | Total SD √1.14 ≈ 1.07. Mean chance correct before teaching: ability term alone **0.33**; with prerequisites **0.16** (free response) and **0.23** (multiple choice, guessing 0.25) |
| Already known | Items with ability > 1 start with a memory from 30 days ago | **4.0%** of items on this map |
| Post-lesson accuracy (evidence world) | N(0.62, 0.7) logits | About 65% ([#68](https://github.com/Mosaic-Labs-Dev/vanilla/issues/68)) |
| Difficulty estimate noise | SD 1.17 (evidence world), 0.5 (run 001) | See [run 002 difficulty note](../evidence/simulator-run-002-difficulty.md) |
| Answer-time noise | exp(N(0, σ²)), σ = 1.45 (evidence), 0.3 (run 001) | Mean multiplier exp(σ²/2): **2.86** at 1.45 |
| Daily minutes | 45 × exp(N(0, 0.3²)) per student, × exp(N(0, 0.3²)) per day, × ramp ([C60](../parameters.md#c60)) | About 49 minutes **available** on a study day before the ramp |
| Skipped days | 0.2 per day, independent | About 39 minutes available per calendar day before the ramp |

## 1. Accuracy before teaching and share already known

**Hake, R. R. (1998). [Interactive-engagement versus traditional methods: a six-thousand-student survey of mechanics test data for introductory physics courses](https://doi.org/10.1119/1.18809). American Journal of Physics 66(1), 64–74.** Observational survey of 62 introductory mechanics courses (6,542 students) that gave the Force Concept Inventory or Mechanics Baseline test before and after instruction. Course-average **pretest** scores ranged from about 18% to 71%. Typical averages were about 28% (high school), 39% (college) and 48% (university, about 44% without one outlier group). Read from the [author's copy](https://web.mit.edu/jrankin/www/Active_Learning/hake_active_phys.pdf); the journal version was not checked.

How it converts. The inventories are five-option multiple choice. Correcting for blind guessing, (p − 0.2) / 0.8, turns 28%, 39% and 48% into about **0.10, 0.24 and 0.35**, and the course range into about 0 to 0.64. The simulator's free-response mean with prerequisites, **0.16**, sits between the high-school and college figures; its four-option multiple-choice mean, **0.23**, is below the raw high-school average of 28%. The ability term alone (0.33) is not comparable, because the simulator also multiplies by the prerequisite factor. So the simulated students start inside the low half of typical pretests on free response (0.16, within 0.10 to 0.35) and below the raw high-school average on multiple choice. This is the first data the starting level can be checked against.

Limits. One subject, conceptual questions designed to expose misconceptions, voluntary course reports, and course averages rather than a student spread. The guessing correction assumes guesses are uniform, which misconception distractors break. **Moderate** support that accuracy on untaught material in a first course is well below a half; **weak** for any single value in our courses. It says nothing about how many items a student already **knows well** (the 4.0% that start with a memory). That share has no source: **unverified**.

## 2. Difficulty estimate noise and bias

The [run 002 difficulty note](../evidence/simulator-run-002-difficulty.md) and the [issue red team](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73#issuecomment-7757432001) already cover the evidence: Kolesnikova et al. (2026, [arXiv 2605.18562](https://arxiv.org/abs/2605.18562)) report **Spearman** agreement of about 0.49 to 0.73, which cannot calibrate absolute logit error, and a constant shift in every estimate leaves ranks unchanged. No source found here reports LLM difficulty error on a logit scale or its bias for university exam questions. Both stay **unverified**. The simulator should treat SD and bias as separate sweep axes rather than one scenario value.

## 3. Answer-time spread

Covered by the [pace study](308-pace-updates.md#online-course-response-times): residual log-time SD of about **1.96 for first submissions and 1.45 for second submissions** (Rushkin, Chuang & Tingley 2019, [doi:10.18608/jla.2019.63.10](https://doi.org/10.18608/jla.2019.63.10)), with elapsed times that can include breaks. Two consequences for the simulator, both from the code and arithmetic rather than new data:

- The evidence world uses the retry value for every answer, including first answers.
- `answerMinutes` multiplies the expected time by exp(N(0, σ²)), whose mean is exp(σ²/2): **2.86** at σ = 1.45 and **6.83** at σ = 1.96. Raising the spread therefore also raises the average answer time, so a spread sweep confounds two things. Dividing by exp(σ²/2) holds the mean fixed while the spread varies, as the issue red team recommended.

Course elapsed times include off-task time, so 1.45 to 1.96 is an upper anchor for focused tutoring sessions. **Moderate** for the log-normal form, **weak** for the size.

## 4. Study time per day

**Babcock, P. & Marks, M. (2011). [The falling time cost of college: evidence from half a century of time use data](https://doi.org/10.1162/REST_a_00093). Review of Economics and Statistics 93(2), 468–478.** Read from the [working-paper version](https://escholarship.org/uc/item/7rc9d7vz), Table 2. Full-time students at US four-year colleges reported **13.28 hours per week** of study outside class in 2003 (NSSE, 3,195 students at 156 colleges), or 14.40 after the authors' adjustment for survey framing, down from 24.43 in 1961. Self-report, all courses together.

How it converts. Per course, divide by the course load. The load is not in the paper; at an assumed four or five courses (**unverified**) this gives about **23 to 28 minutes per calendar day per course** from 13.28 hours, or 25 to 31 from the adjusted 14.40. These are typical term weeks, not the run-up to an exam. The simulator's 39 minutes per calendar day is **above the whole range**, about 27% over its top, before the pre-exam ramp. The two are also different quantities: the simulator's figure is time **available to the tutor**, the survey's is **all study** across courses. A tutor covers only part of a student's study for one exam, so realised tutor minutes should sit below the survey figure, not above it. Report realised minutes from each run so this can be checked.

**Hsu, C.-Y., Horikoshi, I., Li, H., Majumdar, R. & Ogata, H. (2023). [Supporting "time awareness" in self-regulated learning: how do students allocate time during exam preparation?](https://doi.org/10.1186/s40561-023-00243-z) Smart Learning Environments 10, 21.** Logged reading time in a maths e-book for 116 Japanese seventh-graders over the 34 days before an exam, out of school hours only. Mean totals were about 141 minutes of textbook, 257 of exercises and 44 of answers, about **13 minutes per day** together. A different age group and one tool, so a lower anchor only.

Rise before the exam and skipped days. Mawhinney et al. (1971, [doi:10.1901/jaba.1971.4-257](https://doi.org/10.1901/jaba.1971.4-257)) show the direction (more skipped days and a rise near tests when tests are three weeks apart). Hsu et al. (2023) describe a group that did most answer reading in the last week, but report no per-day shares. No source found gives the size of the rise, its time scale or the probability of studying on a given day. **Unverified**; keep [B21](../parameters.md#b21) and [C60](../parameters.md#c60) as they are.

## Sweep ranges

Every range below is team judgement (**unverified**) anchored on the sources above. They are stress tests for the simulator, not estimates of a population.

| Quantity | Empirical anchor | Sweep | Basis for the endpoints |
|---|---|---|---|
| Mean chance correct before teaching, free response, with prerequisites | 0.10 to 0.35 typical, 0 to 0.64 across courses (Hake 1998, corrected) | Shift the student-level mean so the realised value is about 0.10, 0.16 (now) and 0.35 | Low and high typical course averages, plus the current world. #520 finds the shift for each target on the run's map |
| Share already known well | None | 0, about 4% (now) and 20% of items | 0 removes the effect; 20% is a stress test for prior coverage, judgement |
| Difficulty noise SD and bias | Rank agreement only | SD 0.5 and 1.17 crossed with bias 0 and a shift of ± one noise SD | Existing settings; the bias axis is untested |
| Answer-time log SD, mean held fixed | 1.45 (retries), 1.96 (first) | 0.3, 1.45, 1.96 | Run 001 setting and the two published medians |
| Minutes available per calendar day, before ramp | 23 to 31 per course, all study (college, assumed load); about 13 (seventh-grade maths) | About 13, 25 and 39 (now) | The two anchors and the current value |
| Skip probability per day | None | 0, 0.2 (now) and 0.4 | 0 removes skipping; 0.4 doubles it as a stress test, judgement |
| Pre-exam ramp ([C60](../parameters.md#c60)): size a and time scale τ in 1 + a × exp(−days ÷ τ) | Direction only (Mawhinney et al. 1971) | a = 0 (no-ramp control), 1 (now) and 2; τ = 3, 7 (now) and 14 days | No-ramp control; halving and doubling around the current values, judgement |

Every endpoint without an anchor above is team judgement and **unverified**; none should be reported as a population estimate.

Report realised minutes and realised first-answer accuracy alongside every verdict, so a reader can see which world a result came from.

## Follow-up

The changes to the simulator's evidence world are code, so they belong in their own PR ([#520](https://github.com/Mosaic-Labs-Dev/vanilla/issues/520)): split first and later answer-time spread, hold the time mean fixed under a spread sweep, separate the bias axis from difficulty noise, add the sweep settings above, and report realised minutes and accuracy. Until that lands, [C41](../parameters.md#c41) keeps its current settings, marked **unverified**.

## Reproduce the starting accuracy

From the repository root at 0aa43a3, with the run 001 review map saved as `map.md`, save this in the repository root as `start-acc.mts` (do not commit it) and run `node --conditions=development --import tsx start-acc.mts map.md`. It printed 0.333, 0.158, 0.230 and 0.040.

```ts
import { readFileSync } from "node:fs";
import { chanceCorrect, loadTunables, settingsFromTunables, focusSettingsFromTunables } from "./packages/core/src/index.ts";
import { parseReviewMap, courseItems } from "./packages/sim/src/course.ts";
import { makeStudent } from "./packages/sim/src/students.ts";
import { seeded, normal, mixSeed } from "./packages/sim/src/random.ts";

const map = parseReviewMap(readFileSync(process.argv[2]!, "utf8"));
const tun = await loadTunables();
const s = settingsFromTunables(tun);
const ids = map.items.map((i) => i.id);
const sums = { alone: 0, free: 0, mc: 0, known: 0 };
let n = 0;
for (let seed = 1; seed <= 20; seed++) {
  const r = seeded(mixSeed(seed, 99));
  const diff = new Map(ids.map((id) => [id, normal(r, 0, 1)]));
  const mapItems = courseItems(map.items, map.links, new Map(ids.map((id) => [id, 1])), diff);
  for (let k = 0; k < 10; k++, n++) {
    const start = new Date(Date.UTC(2027, 3, 1));
    const st = makeStudent({ model: "matched", mapItems, links: map.links, difficulty: diff,
      defaults: s, focusDefaults: focusSettingsFromTunables(tun), start,
      random: seeded(mixSeed(seed, 0, k)), world: "evidence" });
    const recall = (id: string) => { const m = st.memories.get(id); return m ? st.memory.recall(m, start) : 1; };
    const own = (id: string, g: number) => chanceCorrect(st.theta.get(id)!,
      { difficulty: diff.get(id)!, discrimination: s.discrimination, guessing: g }) * recall(id);
    for (const id of ids) {
      let f = 1;
      const groups = new Map<string, number>();
      for (const { itemId, anyOfGroup } of st.items.get(id)!.prerequisites) {
        const c = own(itemId, 0);
        if (anyOfGroup === undefined) f *= c;
        else groups.set(anyOfGroup, (groups.get(anyOfGroup) ?? 1) * (1 - c));
      }
      for (const v of groups.values()) f *= 1 - v;
      sums.alone += own(id, 0) / ids.length;
      sums.free += (own(id, 0) * f) / ids.length;
      sums.mc += (own(id, 0.25) * f) / ids.length;
    }
    sums.known += st.memories.size / ids.length;
  }
}
console.log(Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, (v / n).toFixed(3)])));
```

## Sources and access

Checked 2026-12-16. Hake (1998) and Babcock & Marks were read from the authors' copies linked above, not the journal versions. Hsu et al. (2023) is open access. Rushkin et al., Kolesnikova et al. and Mawhinney et al. were not re-read for this note; their figures come from the linked notes and the issue. No student-level records were accessed.
