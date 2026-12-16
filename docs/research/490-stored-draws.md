# Which draw belongs to a prepared question?

[Research #490](https://github.com/Mosaic-Labs-Dev/vanilla/issues/490) for [#487](https://github.com/Mosaic-Labs-Dev/vanilla/issues/487). [ADR-0053](../decisions/0053-pick-by-sampling-uncertainty.md) calls for logging the draw. Its meaning matters when beliefs change.

## Comparison specified before running

Compare actions under updated beliefs using a standard normal variate for each item ID with a fresh Thompson draw at the same state. Keep the draws for preparation independent of the current choice and answer. Examine both answer outcomes. Use exhaustive finite support as a deterministic coupling test and keep the continuous derivation separate. Check what happens with a stale ability, a changed guardrail and conditioning on the prepared winner. No live selector or logging changes.
