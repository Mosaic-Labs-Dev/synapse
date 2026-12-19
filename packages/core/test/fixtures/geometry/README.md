# Measuring boxes

This miniature course and its scripted replies are original synthetic test data,
released under the [repository's MIT licence](../../../../../LICENSE).
The filenames represent page text after PDF parsing. No student files, model
transcripts or external course materials are included.

Run `npm test -- packages/core/test/course-fixture.test.ts` from the repository root.
Call `geometryCourse()` for fresh documents and a fresh `FakeLlm` on each replay.
The fake consumes replies in order, following the [extraction steps](../../../../../docs/decisions/0050-extraction-pipeline.md).

1. Classify `documents` in upload order (second lecture, paper, syllabus, first lecture).
2. Read the uploaded syllabus, then extract items in lecture order.
3. Pass `null` as the embedder to `mergeLectureItems`. The two area labels share
   their content words, so they reach the judge without a model download.
4. Propose links for the two merged lectures in order and validate them in code.
5. Read the paper structure and its item tags. The first lecture supplies the
   surviving area item. It earns one of the paper's three marks and supports
   the volume item, which earns the other two.

This replay checks consistency across the core steps. It does not measure model
accuracy or exercise PDF parsing.

## Reusing the replay

`FakeLlm` consumes the next reply when a request starts. Classification and
item extraction each use `Promise.all`, so the order above depends on when
each call reaches the model. If a new pipeline changes that order or awaits
other work first, match replies to document content or adapt the script
before reusing it. The fixture checks the successful grounding path.
[Lecture item tests](../../lecture-items.test.ts) exercise rejected quotes.

## Checking the paper shares

The paper replay checks the [C36 allocation](../../../../../docs/parameters.md#c36).
Only primary tags get a direct share. The [paper tests](../../past-papers.test.ts)
also cover item IDs such as `constructor` and `__proto__` that an imported map
can contain. When reading `itemShares` from JSON, use `Object.entries` to list
allocations or `Object.hasOwn` to check one ID. An inherited name on a parsed
object does not indicate that the paper assigned that item a share.
