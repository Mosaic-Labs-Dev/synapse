# Design decisions

This folder records **why Synapse is designed the way it is**. Each decision is a short Architecture Decision Record (ADR): the problem, what we chose, what we rejected and why, what it costs us, and the sources behind it.

Every number the design depends on is listed separately in the [parameter register](../parameters.md), with a note on whether it is learned from data or is still a guess.

## The story so far

Read these in order to see how the design got to where it is.

**Where we started.** The first idea was a session loop with a mandatory Feynman explain-back gate on every concept ([ADR-0002](0002-feynman-gate-core-loop.md)). We decided to write every decision down from here on ([ADR-0001](0001-record-decisions-and-parameters.md)).

**What are we optimising?** Students come to pass a specific exam on a specific date with limited time. So the one objective is *expected exam-day marks per minute of study* ([ADR-0003](0003-objective-exam-marks-per-minute.md)). "Understand deeply" versus "cram" falls out of that objective rather than being two modes.

**Which methods?** With that objective, a gate on every concept no longer fit. We restarted from the evidence: retrieval practice, spacing, immediate feedback, worked examples that fade, interleaving, and self-explanation as one tool among them ([ADR-0004](0004-evidence-based-methods.md), superseding ADR-0002). Spacing only works if students return, so we optimise for return, not session length ([ADR-0005](0005-engagement-return-not-length.md)).

**Whose data, and where?** Each student's map is built from their own uploads, so we learn from each student's own data only, with no pooling ([ADR-0006](0006-per-student-data-only.md)). Data lives on a remote MCP server that syncs across devices, with a local option ([ADR-0007](0007-remote-mcp-server-with-local-option.md)).

**How does it work?** A map of examinable items built from uploads, a loop that picks an item and a way to present it, evaluates the answer and updates, and a calendar planned to the exam date ([ADR-0008](0008-architecture-map-loop-calendar.md)). The map is a web of prerequisites between small, testable items, built by an LLM and checked by code ([ADR-0009](0009-map-prerequisite-web.md)).

**How do we know what the student knows?** Item response theory gives a continuous ability per item and a difficulty per question, with FSRS for forgetting ([ADR-0010](0010-student-model-irt.md)). We propose storing an uncertainty alongside each estimate ([ADR-0011](0011-uncertainty-tracking.md), Proposed).

**How do we start, with no answers yet?** A short adaptive placement test aimed at the most uncertain and most connected items ([ADR-0012](0012-placement-diagnostic.md)), shortened by imported chat history used as a weak hint ([ADR-0013](0013-imported-context-weak-prior.md)).

**How do we read each answer?** Correctness plus response time against the student's own pace, with no "how confident were you?" question, and always an attempt before the answer is shown ([ADR-0014](0014-confidence-signals.md)). An optional "I'm guessing" toggle is proposed ([ADR-0015](0015-optional-guessing-toggle.md), Proposed).

## Index

| ADR | Title | Status |
|---|---|---|
| [0001](0001-record-decisions-and-parameters.md) | Record decisions as ADRs and values in a parameter register | Accepted |
| [0002](0002-feynman-gate-core-loop.md) | Core loop with a mandatory Feynman explain-back gate | Superseded by 0004 |
| [0003](0003-objective-exam-marks-per-minute.md) | Objective is expected exam-day marks per minute of study | Accepted |
| [0004](0004-evidence-based-methods.md) | Clean slate: build only on robust learning-science methods | Accepted |
| [0005](0005-engagement-return-not-length.md) | Optimise for students coming back, not session length | Accepted |
| [0006](0006-per-student-data-only.md) | Learn from each student's own data only, with no pooling | Accepted |
| [0007](0007-remote-mcp-server-with-local-option.md) | Remote MCP server with sync by default, local server as an option | Accepted |
| [0008](0008-architecture-map-loop-calendar.md) | Architecture: a living map, a select-evaluate-update loop, and an auto-planned calendar | Accepted |
| [0009](0009-map-prerequisite-web.md) | The Map is a prerequisite web of testable items | Accepted |
| [0010](0010-student-model-irt.md) | Student model: item response theory per item, with FSRS for forgetting | Accepted |
| [0011](0011-uncertainty-tracking.md) | Track uncertainty: store a mean and an uncertainty per ability | Proposed |
| [0012](0012-placement-diagnostic.md) | Start with a short adaptive placement diagnostic | Accepted |
| [0013](0013-imported-context-weak-prior.md) | Imported chat history is a weak prior, not evidence of mastery | Accepted |
| [0014](0014-confidence-signals.md) | Read confidence from correctness and response time, not a self-report question | Accepted |
| [0015](0015-optional-guessing-toggle.md) | Optional one-tap "I'm guessing" toggle | Proposed |

## Statuses

- **Proposed:** suggested, not yet agreed. Fine to discuss; don't build on it as settled.
- **Accepted:** agreed. Build on it.
- **Superseded:** replaced by a later ADR, which is linked. Kept so the history stays readable.
- **Rejected:** considered and turned down.

## Adding or changing a decision

1. Copy [0000-template.md](0000-template.md) to the next number, for example `0016-short-title.md`.
2. Fill it in. Keep it to about one screen. Cite sources with a DOI or link, and mark anything you couldn't check as **unverified**.
3. If it sets or changes a value, add or update the row in the [parameter register](../parameters.md).
4. If it replaces an earlier ADR, set the old ADR's status to "Superseded by" with a link. Don't edit the old decision itself.
5. Add a row to the index above and, if it changes the story, a sentence to "The story so far".
6. Do all of this **in the same PR** as the change it describes.

## Challenging a decision

Anyone can question an accepted decision. Open an issue with the **Decision review** form, link the ADR, and say what's changed or what we may have got wrong. If the review is accepted, the outcome is a new ADR that supersedes the old one.
