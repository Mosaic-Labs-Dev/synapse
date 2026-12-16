# Can marking confidence predict agreement with a human?

[Issue #164](https://github.com/Mosaic-Labs-Dev/vanilla/issues/164) asks how to set [C29](../parameters.md#c29) for free text. The [marking result](../../packages/core/src/marking/result.ts) already requires a score and a confidence per part. Neither a valid response shape nor an accurate total tells us which item received the right credit.

[ADR-0039](../decisions/0039-per-item-marking.md) makes the rubric part the unit of interest. For example, swapping credit between two equally weighted items leaves the total unchanged and changes both items' evidence. Check each part against the same human rubric, with separate results for partial credit and for cases sent to review.
