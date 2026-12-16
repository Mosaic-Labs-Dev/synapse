# What supports cautious item matching?

[Source audit #474](https://github.com/Mosaic-Labs-Dev/vanilla/issues/474) · [Proposed ADR-0113](../decisions/0113-merge-evidence.md) · [Review #484](https://github.com/Mosaic-Labs-Dev/vanilla/issues/484)

Protect the meaning of stored answers. Keep [C20](../parameters.md#c20) as a precaution. The frequency and cost of wrong merges, the cost of a missed duplicate and the claim that propagation usually compensates for one are **unverified**. No threshold follows from this audit.

## Source and access

Edward Izgorodin and Olga Timoshina (2026). [Merge Without Measure: Entity Resolution and Deduplication in Six Agent-Memory Systems](https://arxiv.org/abs/2612.15556). arXiv:2612.15556v1, cs.DB, announced 11 December. Preprint. Read the [archived arXiv abstract](https://github.com/ehijano/rss_fetch/blob/669e5c453699125e24104187b5621773a42c7853/rss_data/cs.DB/2026-12-11_cs.DB.xml#L18-L28) and [authors’ companion](https://github.com/mnemoverse/merge-accountability/blob/7f575c179906fdf9f0db03f568be8c0544d14e05/README.md) on 16 December 2026. The [PR reviewer](https://github.com/Mosaic-Labs-Dev/vanilla/pull/483#pullrequestreview-6369942718) reports reading the [PDF](https://arxiv.org/pdf/2612.15556) and identifies the authors’ Mnemoverse.AI affiliation. The companion calls Mnemoverse “the author's own system”, a potential conflict. The reviewer reports that the authors argue a false merge is worse than a false split and support reversibility. This is an argument about costs, with no measured comparison for learners. The reviewer found no claim that similarity alone over-merges in the passages searched. Our attempts to retrieve both HTML and PDF still returned a proxy 403. We could not independently verify or quote the body of the paper. The companion describes submission as pending, so its exact correspondence to v1 is uncertain.

The abstract calls the thresholds “hardcoded” and says “No memory system was run”. It asks “is a merge reversible from the system's own store”. The companion’s MAC-2 requires “enough of the losing record to reconstruct it” and an undo operation. The authors reviewed pinned source code, documentation and maintainer threads. Their separate 78-question experiment concerns a benchmark reader and grader. There was no classroom sample. The [criteria](https://github.com/mnemoverse/merge-accountability/blob/7f575c179906fdf9f0db03f568be8c0544d14e05/README.md#L20-L26) distinguish publishing error rates, restoring records and deriving thresholds from an error budget.

In [mac.csv](https://github.com/mnemoverse/merge-accountability/blob/7f575c179906fdf9f0db03f568be8c0544d14e05/mac.csv#L1-L7) count the first six data records, Mem0 through LangMem. MAC-1 has six “no” entries. MAC-2 has five “no” and one “partial”. MAC-3 has four entries beginning with “constant” and two beginning with “n/a”. These are the authors’ classifications. For example, the Mem0 note distinguishes linking entities from merging memories. The authors include a self-assessment of Mnemoverse and two reference cases outside the six. Keep these separate when counting. [Corrections](https://github.com/mnemoverse/merge-accountability/blob/7f575c179906fdf9f0db03f568be8c0544d14e05/CORRECTIONS.md) listed none at the pinned revision. Other conflicts unknown.

The [paired experiment](https://github.com/mnemoverse/merge-accountability/blob/7f575c179906fdf9f0db03f568be8c0544d14e05/experiments/degenerate-baseline/README.md#L3-L15) cautions against assuming that retaining both records always helps. With the same GPT-4o version as reader and grader, showing only the newer session beat showing both newest first on current-value questions (59 versus 48 correct out of 61). The direction reversed on questions about earlier values (4 versus 13 out of 17). These are answers about updated facts with evidence supplied. Neither condition tests whether two skills are identical or measures harm to learners.

[ADR-0018](../decisions/0018-merge-cautiously.md) attributes “merging on similarity alone over-merges” to this source. That attribution is **unsupported** by the material checked. **Moderate** for what the proposed audit criteria require. **Weak** transfer to course maps. **No direct evidence** here that using similarity alone produces too many false matches. Missing error reports cannot establish high error rates. [ADR-0073](../decisions/0073-local-embedding-model.md) also uses a judge-selected reference of 53 matches. Finding those candidates cannot demonstrate correctness against independent labels.

## What the code establishes

- [Initial extraction](../../packages/core/src/extraction/merge.ts#L89-L123) takes a normalised exact label before the judge. [#41](https://github.com/Mosaic-Labs-Dev/vanilla/issues/41) and [ADR-0050](../decisions/0050-extraction-pipeline.md#L73-L79) specify that shortcut. [#140](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140) requires an explicit same judgement for appends to stored items. Reusing the helper unchanged would bypass that condition.
- The [judge](../../packages/core/src/extraction/merge.ts#L47-L65) can name a candidate or return null. The prompt describes missed duplicates as cheap. That is team judgement. Null alone cannot identify “similar” pairs for analysis. [#477](https://github.com/Mosaic-Labs-Dev/vanilla/issues/477) covers two versus three categories.
- [ADR-0019](../decisions/0019-similar-to-edges.md) rejects a dedicated similarity edge. An unrelated path could still connect the two items. [Local propagation](../decisions/0024-local-background-propagation.md) has a [proposed range](../decisions/0025-propagation-decay-by-hops.md). [Topic sharing](../decisions/0010-student-model-irt.md#L19) is a separate mechanism. No observed graph distance or learning benefit follows from these designs.
- [The record](../../packages/core/src/extraction/merge.ts#L28-L37) keeps both identifiers, the removed item, pass and reason. [undoMerge](../../packages/core/src/extraction/merge.ts#L140-L151) accepts an item array and a record. It cannot by itself reconstruct previously rewired links, assign subsequent practice to the correct item or demonstrate reversal from storage. The record alone has no model and prompt pair. Treat end-to-end recovery as unverified.

### Reproduce the counterexamples

At 0afa790 run the following from the repository root with `node --conditions=development --import tsx --input-type=module` on standard input. These are synthetic controls. The constructed edge tests the helper in isolation. In [initial extraction](../../packages/core/src/extraction/extract.ts#L142-L148) links are proposed **after** the items have been merged.

```js
import { FakeLlm, loadTunables, mergeLectureItems, rewireEdges, undoMerge, hopsFrom } from "./packages/core/src/index.ts";
const source = (id, exampleQuestion) => ({
  fileName: id, items: [{ id, label: "Mean", subtopic: "s", exampleQuestion }]
});
const llm = new FakeLlm([]);
const { merges } = await mergeLectureItems(llm, null, [
  source("a", "Compute an arithmetic mean."),
  source("b", "Compute a geometric mean.")
], await loadTunables());
const edges = rewireEdges([{from: "a", to: "b"}], merges);
const restored = undoMerge(source("a", "Compute an arithmetic mean.").items, merges[0]);
const graph = new Map([["a",["x"]],["x",["y"]],["y",["b"]],["b",[]],["c",[]]]
  .map(([id, dependents])=>[id,{prerequisites:[],dependents}]));
const hops = hopsFrom("a", graph, 3);
console.log(merges[0].pass,llm.requests.length,edges.length,restored.length,
            hops.get("b"),hops.has("c"),hops.get("c") ?? 3);
```

Output was `exact-label 0 0 2 3 false 3`. The two distinct questions collapsed without a model request. Rewiring removed the resulting self-link. Restoring the item returned two items. The link requires separate information. In the second example b is three hops away and c is unreachable. [Traversal](../../packages/core/src/selector/score.ts#L467-L496) distinguishes them but the [C58 scoring fallback](../../packages/core/src/selector/score.ts#L273-L275) assigns the cap to both. Do not use that capped cost to count nearby pairs.

**Strong** for these specific code paths. **None** for prevalence. [#473](https://github.com/Mosaic-Labs-Dev/vanilla/issues/473) covers independent error labels. To test the separate proximity claim, independently label similar pairs before filtering, include pairs missed by the judge, and report direct edges, direction, undirected shortest paths and disconnected pairs separately. Preserve the graph before and after deduplication. Compare subsequent predictions with and without propagation while holding topic sharing fixed. A path alone does not show that the learner received useful credit.
