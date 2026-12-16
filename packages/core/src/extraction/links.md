# Checking prerequisite proposals

[Steps 4 and 5](../../../../docs/decisions/0050-extraction-pipeline.md) work on an
ordered list of lectures. For each call, the target must belong to that lecture.
A prerequisite may come from that lecture or an earlier one. Both rules apply
to inferred and stated links, even when the model supplies an exact citation.
A high [C47 confidence](../../../../docs/parameters.md#c47) cannot override them.

For [#236](https://github.com/Mosaic-Labs-Dev/vanilla/issues/236),
`proposeLinks` records the request's lecture index and any scope failure in
`scope`. Core derives these fields from the request. The model cannot set them.
`checkLinks` rejects failures before duplicate, cycle and indirect-edge checks.
The [CLI](../../../web/src/cli/links.ts) keeps the proposals and rejection reasons
in the local `links.json`. Treat this as private course data.

Pass the ordered lectures to `checkLinks` when replaying a saved file. The check
uses the current item locations and the recorded request index. Regenerate
proposals if the lecture order changes. Older proposals lack a request index.
With lectures available, the check can still reject a prerequisite later than
its target, but cannot recover which call supplied an otherwise valid pair.

A flat list has no lecture boundaries. It preserves recorded scope failures and
supports graph checks only. As in [ADR-0081](../../../../docs/decisions/0081-stated-link-evidence.md),
a flat list also lacks the page checks required for a stated link. Scope and
citation checks cannot establish whether the prerequisite is actually necessary.
