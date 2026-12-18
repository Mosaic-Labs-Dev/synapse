# Triage batch d (issue #793)

This run is a triage, not a build. Do not change any code or docs. Your only output is one new file, `triage/batch-d.json`, committed and pushed to this branch. Delete this brief with `git rm` in that same commit. Run `npm run check` once before pushing, as the workflow asks.

## Issues in this batch

381 382 383 384 385 386 390 391 392 397 399 400 403 406 407 408 415 416 418 420 423 424 427 431 432 436 437 438 441 442 443 445 447 449 451 452 453 454 456 457 458 459 462 463 464 465 468 

## For each issue

1. Read it with `gh issue view <n> --comments`.
2. Check it against the code and docs on this branch, which is current `dev`. Use git log, grep and the files under docs/decisions/ and docs/parameters.md.
3. Choose one action:
   - `close-done`: `dev` already does what the issue asks. Name the file, ADR or merged PR that shows it.
   - `close-superseded`: a later decision or issue replaced it, or the feature it concerns was removed or dropped. Name what replaced it.
   - `close-stale`: it only made sense in the earlier review process, for example a red-team rebuttal, a review of a PR that is now closed or merged, or a process issue about the overnight runner. Say why.
   - `keep`: anything still open, or whenever you are unsure.

## Rules

- When unsure, choose `keep`. A wrong close is worse than a kept issue.
- Keep every `research-needed` issue that a `TBD` row in docs/parameters.md links to.
- Keep a `type:decision-review` issue unless an ADR on this branch now records the decision. If one does, name the ADR.
- Write `reason` as one plain, neutral sentence. Write `comment` (only for closes) in at most three sentences, suitable for posting publicly on the issue. Leave out people's names and internal process talk.

## Output format

`triage/batch-d.json` holds a JSON array with one object per issue, in the order listed above:

```json
[{ "number": 123, "action": "close-done", "reason": "...", "comment": "..." }]
```

`comment` is an empty string for `keep`. Your final message: the counts per action.
