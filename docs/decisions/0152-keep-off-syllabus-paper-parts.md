# ADR-0152: Keep exam parts that match no topic and flag them as likely off syllabus

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** vishnu72-dev
- **Supersedes:** None. Settles [#429](https://github.com/Mosaic-Labs-Dev/vanilla/issues/429) and builds on [ADR-0151](0151-guess-missing-paper-tags.md).
- **Superseded by:** None
- **Parameters:** [A6](../parameters.md#a6) (unchanged), [C36](../parameters.md#c36) (unchanged)

## Context

[#429](https://github.com/Mosaic-Labs-Dev/vanilla/issues/429) asked whether the map store keeps past-paper parts that match no topic. [ADR-0151](0151-guess-missing-paper-tags.md) already lets a course save with such a part as a gap, with no share of the paper. What it did not say is what the part means or how the student sees it. A part can match no topic because the course map missed something, or because the question goes beyond the syllabus. Even an off-syllabus question can often be answered by using syllabus knowledge, so it is still worth keeping.

## Decision

Keep and flag (decided by V on 2026-12-18 in #429).

1. A part with no primary topic stays in the stored paper, as ADR-0151 already does. It is never dropped.
2. Where a course is reviewed, such a part is listed as **likely off syllabus**: the upload's warnings in the web app and `review_course` in the chat app. The review lists the part's text so the student can see it, and needs no answer.
3. These parts are treated as stretch questions, not as gaps to fix. They keep no share of the paper's marks under [C36](../parameters.md#c36), so they don't change any topic's weight.

Offering these parts in practice as stretch questions is not part of this decision. How often to offer one has no evidence yet, so it is tracked in a separate issue.

## Alternatives

- **Keep the store strict (#429 option A):** a single gap would keep a whole course out of the store.
- **Drop the parts (option C):** loses the question and hides the gap.
- **Store them in a new table (option B as written):** not needed, because the parts already read back as gaps from `paper_parts`.

## Consequences

- No migration. The flag is derived from parts that have no primary topic.
- A part that the map should have covered is also shown as off syllabus. The student can still give it a topic in the review when the topic was guessed (ADR-0151).

## Rollback

Revert this ADR's PR. Stored data is unchanged.
