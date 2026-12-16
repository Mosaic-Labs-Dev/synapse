# ADR-0081: Cite the target passage for stated prerequisites

- **Status:** proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending [#232](https://github.com/Mosaic-Labs-Dev/vanilla/issues/232)
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0017](0017-inferred-links-default-stated-links-boosted.md) makes inference the default. In [#210](https://github.com/Mosaic-Labs-Dev/vanilla/issues/210), changing a lecture statement left the request for links unchanged. [Step 2](../../packages/core/src/extraction/lecture-items.ts) checks item quotes against the cited pages and flags failures in `ungrounded`. A quote alone therefore cannot show that it passed the check.

## Decision

[Merge](../../packages/core/src/extraction/merge.ts) will retain the grounding results for surviving items. The [link proposer](../../packages/core/src/extraction/links.ts) will send a target's passage as data only when the check is available, the item passed and its source points to pages of that lecture. Earlier items remain possible prerequisites without repeating their passages.

Ask the model for `stated` only when the passage explicitly describes that dependency. Require it to copy the target's full quote into `evidence`. If the citation is missing or fails to match, keep the link as `inferred` with its original [C47 confidence](../parameters.md#c47). The proposal retains a matched citation. Follow a kept edge's `to` ID to the item for its quote, file and pages. This leaves [C19](../parameters.md#c19) unset.

[Replaying saved proposals](https://github.com/Mosaic-Labs-Dev/vanilla/pull/234#issuecomment-7756139065) can leave a matching quote even when a fresh check fails. Pass the current lectures to `checkLinks` so it checks the citation again. A flat item list lacks those page checks and can support only inferred edges.

## Alternatives considered

- A free-text reason can paraphrase a passage that was never supplied.
- A fragment may leave out a qualification. Matching the entire item quote avoids choosing a minimum length.
- Dropping uncited links would discard valid inferences.

## Consequences

This rule checks where the words came from. A reviewer still needs to judge whether those words establish a dependency. Copying a passage costs reply tokens and even a small transcription error can turn a stated link into an inference. The same applies to statements outside the selected quote and older inputs with no grounding results. The effect on live accuracy is **unverified**. See [#139](https://github.com/Mosaic-Labs-Dev/vanilla/issues/139).

## Sources

- [Extraction steps 2–5](0050-extraction-pipeline.md) and [the reproduced failure](https://github.com/Mosaic-Labs-Dev/vanilla/issues/210#issuecomment-7755988423).
- [Offline link tests](../../packages/core/test/links.test.ts) and [merged course replay](../../packages/core/test/course-fixture.test.ts).
- Full-quote matching is a design judgement pending [#232](https://github.com/Mosaic-Labs-Dev/vanilla/issues/232).
