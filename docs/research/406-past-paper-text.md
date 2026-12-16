# May the store keep the verbatim text of past-paper parts?

**Proposed research for [#406](https://github.com/Mosaic-Labs-Dev/vanilla/issues/406), 2026-12-16. Not legal advice; a person decides.** [#402](https://github.com/Mosaic-Labs-Dev/vanilla/issues/402) proposes storing the full text of each past-paper part. [ADR-0028](../decisions/0028-search-for-missing-past-papers.md) leaves "whether we may store extracted questions" **unverified**, and [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md) relies on not storing them.

**Short answer.** Permission is not established for uploaded or found papers that have no licence covering this use, so the recommendation is **anchors, not text**: store where each part is (file hash, page and position) plus, optionally, a short paraphrase of what it asks (whether a paraphrase is itself safe is **unverified**, see below), and read the wording from the student's own copy of the file when a feature needs it. Keep every copy per student. Treat sending a paper to a model as its own question, because at least one exam board forbids it outright. This is the cheaper position to reverse: anchors can later be filled with text if permission is shown; text already copied into many stores cannot be recalled.

## What the law and terms say

Checked 2026-12-16 from the primary pages linked. Other jurisdictions (EU, Ireland, others) were not checked: **unverified**.

**UK.** The Copyright, Designs and Patents Act 1988 has three relevant provisions.

- **Private study and non-commercial research, [s.29](https://www.legislation.gov.uk/ukpga/1988/48/section/29).** Fair dealing for private study does not infringe; research also needs an acknowledgement. Copying by **someone other than the student** is not fair dealing if the copier has reason to believe copies of the same material will go to more than one person at about the same time for the same purpose (s.29(3)). A contract term cannot override what the section permits (s.29(4B)). The [UK IPO guidance](https://www.gov.uk/guidance/exceptions-to-copyright) adds that the exception covers limited extracts and that copying a whole work is generally not fair dealing; the financial effect on the owner matters.
- **Temporary copies, [s.28A](https://www.legislation.gov.uk/ukpga/1988/48/section/28A).** A copy that is transient or incidental, an integral part of a technological process, made only to enable a lawful use, and with no independent economic significance does not infringe. A persisted row in a database is neither transient nor incidental, so s.28A covers processing in memory, not storage.
- **Text and data mining** (described in the [IPO guidance](https://www.gov.uk/guidance/exceptions-to-copyright)): copies for computational analysis by someone with lawful access, for non-commercial research only. Whether a tutor's question tagging is "research" in that sense is **unverified**.

**US.** Fair use is decided case by case on four factors: purpose (non-profit educational use favours it but is not automatic), nature of the work, amount and substantiality, and market effect; there is no safe word or percentage ([US Copyright Office](https://www.copyright.gov/fair-use/)). Personal study copies of a lawfully obtained paper may well be fair, but no case on this pattern was checked: **unverified**.

**Exam boards and archives.** Terms differ and apply to different people:

- [AQA's copyright policy for centres](https://www.aqa.org.uk/about-us/who-we-are/our-standards/copyright-and-intellectual-property-policy/copyright-policy-for-centres) lets approved centres copy past papers for internal teaching without charge, but forbids reproducing mark schemes without permission, forbids public websites and third-party platforms, and states that **putting AQA material into an AI tool breaches copyright and its policy**. Third-party material inside papers (maps, photographs, extracts) needs the original owner's permission; acknowledgements are listed in the paper or a separate booklet. These terms address centres; how they apply to a student's own tool is **unverified**.
- Some university archives carry explicit licences (for example the [Data 8 exams repository](https://github.com/data-8/exams/blob/241af16f5244c69f43d95a723888da1a4d355a81/README.md) under a [BSD licence](https://github.com/data-8/exams/blob/241af16f5244c69f43d95a723888da1a4d355a81/LICENSE), noted on the issue). A licence covers what its owner owns; embedded third-party material and each individual PDF still need checking.
- OCR, Pearson and university archive terms were not checked: **unverified**.

## The four cases the issue asks about

| Case | Access to the original | Processing in memory | Persistent copy in the store | Sending text to a model |
|---|---|---|---|---|
| Paper the student uploaded, local install | Student's own file, already on disk ([ADR-0069](../decisions/0069-sqlite-store-portable-to-postgres.md)) | Likely covered by s.28A in the UK if the use itself is lawful (**unverified** for a tutor) | A second, structured copy of the whole paper; harder to call a "limited extract". Anchors avoid it | Separate question; AQA forbids it for its papers. The extractor already sends page text ([classification](../../packages/core/src/extraction/classify.ts), [structure and tagging](../../packages/core/src/extraction/past-papers.ts)) |
| Same, self-hosted server shared by several students | Each student's own upload | As above | s.29(3)(b) denies fair dealing to copying by someone other than the student when copies of substantially the same material go to more than one person at about the same time. Whether the operator counts as the copier when students run the software on a shared server is an inference: **unverified**. Scoping every copy to one learner ([ADR-0006](../decisions/0006-per-student-data-only.md)) satisfies ADR-0006 but does not answer s.29(3): two students uploading the same paper still yields per-learner copies of the same material. Anchors avoid the extra structured copy; the uploaded file on the server remains (see below) | As above |
| Paper found online ([#141](https://github.com/Mosaic-Labs-Dev/vanilla/issues/141)) | Link only (ADR-0028 step 5) | Only if the student downloads it to their own disk | Not without an explicit licence that covers it | As above, plus the host's terms |
| Paper with a licence permitting reuse | As the licence says | As the licence says | Allowed within the licence, excluding embedded third-party material | As the licence says |

**Stored text versus the uploaded file.** The issue's first question. [ADR-0069](../decisions/0069-sqlite-store-portable-to-postgres.md) keeps each uploaded file on disk and its path and hash in `source_files`. In copyright terms both are reproductions of the same work, so keeping extracted text does not raise a different kind of question from keeping the file; it adds a second, structured copy, made by the software rather than by the student, and one that outlives the file if the student deletes it. Keeping the file therefore raises the same question for whole-paper copies: on a local install the student made that copy for their own study; on a shared server the file sits on the operator's disk, so the s.29(3)(b) inference above applies to the file as much as to stored text. Anchors depend on the file, so they reduce the number of copies but do not remove the file question on a shared server. Whether a tutor's retention of the student's own file is within s.29 is **unverified**; no source or case on this pattern was checked.

**The paraphrase.** Recommending a short paraphrase rests on copyright protecting expression rather than ideas; no source was checked for where a paraphrase of an exam question stops reproducing a substantial part, so its safety is **unverified**. It is optional: anchors alone serve #100 and #400, which re-read the wording from the file. If a person judges the paraphrase risky, drop it and keep anchors only.

**Anchors versus text.** An anchor (content hash, page, character or box range) plus a short paraphrase is materially safer only if the wording is re-read from a copy the student lawfully holds. A link alone cannot supply an online paper later, and a short field is not by itself permission: a model can return the whole page as the "short" text. That already happens in the current code path; a [synthetic check on the issue](https://github.com/Mosaic-Labs-Dev/vanilla/issues/406#issuecomment-7762665856) stored an entire 197-character synthetic paper in both the file store and SQLite. Any change should test both stores for echoed text. No length threshold is proposed here, because none is supported.

## Recommendation

1. **Store anchors, not verbatim part text** (optionally with a paraphrase, whose safety is unverified above), for uploaded papers; read wording from the student's file at use time (comparison in [#400](https://github.com/Mosaic-Labs-Dev/vanilla/issues/400), isomorph generation in [#100](https://github.com/Mosaic-Labs-Dev/vanilla/issues/100)). #402 should be reshaped this way.
2. **Never pool** a paper or its parts across learners on a shared server (ADR-0006). This does not by itself answer s.29(3) for a shared server; that case needs a person's decision.
3. **Found papers: link only** unless a licence covering the use is recorded with the file.
4. **Model use is a separate decision.** At minimum, tell the student that the paper's text is sent to their model and that some boards forbid this; a per-file opt-out is the cheapest safeguard. Whether to refuse known-restricted boards needs its own ADR.
5. **Test for echoed text** in both stores under whatever policy is adopted.

## Proposed ADR changes (for a person to decide)

- **ADR-0028:** a superseding ADR replacing "whether we may store extracted questions … is unverified" with the four-case table above and the anchor rule.
- **ADR-0044:** its consequence that not storing questions "sidesteps" the storage question stays true only if #402 follows the anchor rule; otherwise it needs amending in the same superseding ADR.

No ADR is written in this PR because the decision turns on legal judgement that a person must make.

## Sources and access

Read 2026-12-16: CDPA ss.28A and 29 on legislation.gov.uk, UK IPO copyright exceptions guidance, US Copyright Office fair-use index, AQA centre copyright policy. Not read: case law, OCR and Pearson terms, other jurisdictions.
