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

For A → B, ask the model for `stated` only when B's passage explicitly says B requires A. Require it to copy B's entire extracted `sourceQuote` into `evidence`. A remark such as “building on last week's…” qualifies only if it occurs inside B's quote and identifies A as a prerequisite. This deliberately excludes remarks elsewhere in the lecture so the reviewer can follow the edge's `to` ID directly to a single quote, file and page list.

If the citation is missing or fails to match, keep the dependency as `inferred` at its original [C47 confidence](../parameters.md#c47). For duplicate pairs keep the highest confidence, preferring a supported statement on a tie. A model inference stays inferred even if it echoes the target quote. This leaves [C19](../parameters.md#c19) unset.

[Replaying saved proposals](https://github.com/Mosaic-Labs-Dev/vanilla/pull/234#issuecomment-7756139065) can leave a matching quote even when a fresh check fails. Pass the current lectures to `checkLinks` so it checks the citation again. A flat item list lacks those page checks and can support only inferred edges.

## Alternatives considered

- A free-text reason can paraphrase a passage that was never supplied.
- A fragment may leave out a qualification. Matching the entire item quote avoids choosing a minimum length.
- Dropping uncited links would discard valid inferences.

## Consequences

Exact equality applies between the two model outputs. The [page matcher](../../packages/core/src/extraction/lecture-items.ts) looks for a fragment on a cited page. It keeps Unicode mathematical symbols (`Sm`) while normalising Unicode (NFKC), case, spacing, line breaks, hyphenation and PDF ligatures. The [comparison tests](../../packages/core/test/lecture-items.test.ts) distinguish `x < 0` from `x > 0` and `x ≤ 0` ([#247](https://github.com/Mosaic-Labs-Dev/vanilla/issues/247)). The spellings `<=`, `>=` and `!=` match `≤`, `≥` and `≠`, even with whitespace between the two characters. An operator alone cannot ground an item.

A single letter can still occur on the page. Punctuation can also disappear, so even a match can obscure a decimal point or an ASCII hyphen used as a minus sign. Different mathematical symbols may also cause a missed match, even when two formulas mean the same thing. A reviewer must check the actual page, whether it states a dependency and which way that dependency runs. Copying a quote costs reply tokens, and a transcription error can lose a genuine statement. Live accuracy remains **unverified** ([#139](https://github.com/Mosaic-Labs-Dev/vanilla/issues/139)).

Previously extracted items retain their original grounding flags. To repeat the check on source files, use the [items command](../../packages/web/src/cli/items.ts) with `--fresh` in a separate output directory. This calls the configured model again.

For hand-checking, the [CLI](../../packages/web/src/cli/links.ts) keeps the original claim and any supplied string citation under `proposed[].downgrade` in the local `links.json`. Treat that file as private course data. The downgrade log uses only a proposal number and a fixed reason. See the [review](https://github.com/Mosaic-Labs-Dev/vanilla/pull/234#pullrequestreview-6363538732) and [offline CLI test](../../packages/web/test/links-cli.test.ts).

## Sources

- [Extraction steps 2–5](0050-extraction-pipeline.md) and [the reproduced failure](https://github.com/Mosaic-Labs-Dev/vanilla/issues/210#issuecomment-7755988423).
- [Offline link tests](../../packages/core/test/links.test.ts) and [merged course replay](../../packages/core/test/course-fixture.test.ts).
- Full-quote matching is a design judgement pending [#232](https://github.com/Mosaic-Labs-Dev/vanilla/issues/232).
