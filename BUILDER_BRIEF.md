# Triage batch b (issue #793)

This run is a triage, not a build. Do not change any code or docs. Your only output is one new file, `triage/batch-b.json`, committed and pushed to this branch. Delete this brief with `git rm` in that same commit. Run `npm run check` once before pushing, as the workflow asks.

## Issues in this batch

180 181 186 187 188 197 198 200 202 207 209 215 219 223 224 227 229 232 233 238 242 244 253 255 256 258 259 260 263 264 265 267 271 275 276 282 283 285 288 289 294 296 298 300 303 304 305 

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

`triage/batch-b.json` holds a JSON array with one object per issue, in the order listed above:

```json
[{ "number": 123, "action": "close-done", "reason": "...", "comment": "..." }]
```

`comment` is an empty string for `keep`. Your final message: the counts per action.
