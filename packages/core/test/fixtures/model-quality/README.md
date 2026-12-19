# Model quality fixture cases

Fixture cases for the model quality bar in [ADR-0158](../../../../../docs/decisions/0158-default-model-and-quality-gated-list.md)
([#831](https://github.com/Mosaic-Labs-Dev/vanilla/issues/831)). The evaluation runner
(`npm run eval:models`) puts a provider's model through them with the real core pipeline.

## Licence and source

Everything in this folder is **original text written for this repository** and released
under the [repository's MIT licence](../../../../../LICENSE). It is a short introductory
course on motion in a straight line (displacement, velocity, acceleration and the
constant-acceleration equations), in the style of an early physics course. It copies no
textbook, past paper, mark scheme or student work.

An openly licensed public course was the first choice. It was not used here because:

- The course host could not be reached from the build environment, so no text could be
  copied exactly and checked against its source.
- The obvious candidate, OpenStax *College Physics 2e*, is published under
  CC BY-NC-SA 4.0 and its pages say the book may not be used to train or be ingested
  into generative AI products without OpenStax's written permission
  ([page checked 2026-12-18](https://openstax.org/books/college-physics-2e/pages/2-1-displacement)).
  A non-commercial, share-alike licence does not fit an MIT repository, so it is ruled out.

Adding an external course with a licence that allows redistribution here (CC BY 4.0 or
public domain) is tracked in [#845](https://github.com/Mosaic-Labs-Dev/vanilla/issues/845). Because the team wrote both the course and the
references, the cases may favour wording the team finds natural; an external course
would reduce that.

## Files

| File | Task | Unit scored | Size |
| --- | --- | --- | --- |
| [extraction.json](extraction.json) | Extraction (C116) | One reference check | 1 course (3 files), 8 items, 6 links, 2 non-links: 16 checks |
| [question-writing.json](question-writing.json) | Question writing (C117) | One case | 6 cases (5 single-item, 1 two-item) |
| [marking.json](marking.json) | Marking (C118) | One rubric part | 4 questions, 14 answers, 25 rubric parts |

## How each reference was built

All references are **team-built and unverified**: no second, independent marker has
checked them, and no inter-rater agreement has been measured
([#846](https://github.com/Mosaic-Labs-Dev/vanilla/issues/846)). The scoring rules below
are under [decision review #848](https://github.com/Mosaic-Labs-Dev/vanilla/issues/848).

### Extraction

The course has two lectures and an outline, uploaded out of order (lecture 2 first) so
classification and ordering are tested. The reference map lists the eight ideas the
lectures define, each with one or more **anchor** sentences copied exactly from the
lecture text. Each link is one the text states (for example "Average velocity is the
displacement divided by the time taken"), with the reason recorded beside it. Each
non-link is a pair of ideas the text never connects.

Scoring rule (team judgement, unverified):

- An extracted item **matches** a reference item when its source quote, found in the
  item's source file, overlaps the position of one of that item's anchors. Positions are
  compared after lower-casing, collapsing white space and unifying quote marks and
  dashes. Matching by position, not by text, stops a short quote such as `v = u + at`
  matching every sentence that mentions it.
- An **item check** passes when at least one extracted item matches.
- A **link check** passes when the extracted links contain a path from an item matching
  the first idea to a different item matching the second. A path, not only a direct
  link, because a model may split one idea into two items.
- A **non-link check** passes when both ideas are matched and no extracted link joins a
  match of one directly to a match of the other, and no single item matches both.
- If the pipeline throws (a failed or cut-off call, invalid JSON twice, an ungrounded
  quote or a cycle), every check in the case fails.

The pass rate is the share of checks passed. Precision (extra items the reference does
not list) is not scored.

### Question writing

Each case gives one or two items as extraction would produce them, the lecture passage
they come from, and a **reference wrong answer**: a short answer that states a known
misconception about the item. A case passes when all of these hold:

1. The model's draft is valid and the core review (`generateCheckedShortAnswer`, run with
   the same model as author and reviewer, as the app does) returns it as ready.
2. A **judge** model, given only the question prompt and the source passage, says the
   question is answerable from the passage and writes an answer from it.
3. The judge marks that answer with the core free-text marker against the draft's
   rubric, and every part gets full marks.
4. The judge marks the reference wrong answer the same way, and every part gets zero.

The judge is the model under test unless `--judge-model` names another. Checks 3 and 4
test that the rubric rewards a correct answer and rejects a known wrong one; they also
depend on the judge's marking, so a weak marker can fail a good question.

### Marking

Each question has a rubric with one part per item and criteria precise enough to mark
by hand. Each answer has a reference mark per part, in whole marks, with the reason.
The answers cover full marks, partial credit (missing unit, missing direction, slip),
wrong methods, a right number from a wrong method, and the per-step follow-through
cases of [ADR-0159](../../../../../docs/decisions/0159-diagnose-the-faulty-step-only.md):
a slip in one step carried correctly into a later step (full marks for the later step,
`carriedFrom` the earlier one), and a later step that does not use the earlier value
(full marks, nothing carried).

The model marks each answer with `markFreeText`. A part agrees when the model's mark,
`score × marks` rounded to the nearest whole mark, equals the reference mark. Rounding
to whole marks follows exam practice; it is team judgement, unverified. The marking pass
rate is the share of parts that agree. A failed call fails every part of that answer.

Where the reference names a `retrieval` verdict or a `carriedFrom` step, the runner
reports agreement with them separately. They are not part of the pass rate, because C118
is defined on marks.
