# Which draw belongs to a prepared question?

[Research #490](https://github.com/Mosaic-Labs-Dev/vanilla/issues/490) for [#487](https://github.com/Mosaic-Labs-Dev/vanilla/issues/487). [ADR-0053](../decisions/0053-pick-by-sampling-uncertainty.md) calls for logging the draw. Its meaning matters when beliefs change.

## Comparison specified before running

Compare actions under updated beliefs using a standard normal variate for each item ID with a fresh Thompson draw at the same state. Keep the draws for preparation independent of the current choice and answer. Examine both answer outcomes. Use exhaustive finite support as a deterministic coupling test and keep the continuous derivation separate. Check what happens with a stale ability, a changed guardrail and conditioning on the prepared winner. No live selector or logging changes.

## Which equality holds?

**Reserve independent noise for the next decision.** For each item ID i let Zᵢ have a standard normal distribution, independent across items in the current model. Let H contain the information used to select after feedback, including the question answered, observation, updated beliefs, clock and candidate universe before applying the draw-dependent C39 guard. Conditioning on the realized survivors of C39 can reveal part of the draw. The **joint** distribution of Z given H must still be the original product law. This is a sufficient condition, not a property of arbitrary saved draws.

Fix H. For each item use its new mean μᵢ and standard deviation σᵢ. Then θᵢ = μᵢ + σᵢZᵢ has the required Gaussian law, degenerating to its mean if σᵢ is zero. Independence gives the same joint distribution as fresh draws. The same scoring function, tie order and other randomness therefore give the same distribution over the full action, including formats. This comparison is with the implemented approximate sampler. It says nothing about whether the beliefs are calibrated. A future correlated posterior would need a joint transform of the shared noise with its updated covariance. Linked changes to means alone do not require correlated draws.

Reusing old θ keeps the old distribution. Noise used to **select the question now being answered** is already selected by that decision. Even independent next-choice noise can lose its original law if the provisional winner affects the observation, completion time, available choices or retention of the trial. Equality over all trials need not hold among cache hits or among trials with one particular provisional winner.

For example, prepare A when Z > 0 and B otherwise. After the update choose A when Z > c for fixed c > 0. Write p = P(Z > c). Misses occur for 0 < Z ≤ c, with probability 1/2 − p. Keep hits but redraw on those misses and the final probability of A becomes p + (1/2 − p)p, greater than p. Instead execute the re-scored action on every trial, generating that action if absent. Discard incompatible prepared content even when the item matches.

## Code audit and reproducible control

Run `npm test -- packages/sim/test/stored-draws.test.ts` from the root. The [test](../../packages/sim/test/stored-draws.test.ts) exercises the real [scorer](../../packages/core/src/selector/score.ts) without adding a production interface. It substitutes transformed point estimates in mean mode, then compares every candidate score with the Thompson path under matched inputs.

The fixture uses the [score test](../../packages/core/test/score.test.ts) clock over 21 days and two one-mark items at difficulty zero. Only the taught root receives a belief update. The other item is untaught. Cross all 16 four-bit seeds per ID through the simulator generator and the core Box–Muller implementation. Exhausting all 256 pairs eliminates simulation noise **on that grid**. Its frequencies are regression counts for these tunables, not estimates of continuous probabilities.

| Root answer | Stored Z and fresh root wins | Other wins | Stale θ root wins | Root wins given prepared root |
| --- | --- | --- | --- | --- |
| Incorrect | 139/256 | 117/256 | 163/256 | 127/163 |
| Correct | 203/256 | 53/256 | 163/256 | 140/163 |

Root wins use a card. Other wins use a worded question with a text-image lesson. The conditional fractions use a different denominator by design. The counts were updated when lesson candidates began scoring their question at the taught ability (#228).

**Draw order.** In `PickView`, an item's prerequisite check can request a parent's θ before the item itself. C39 filters the item and C38 can also force an early draw. Seed 199 is a deliberately selected witness. Put a taught child before the unrelated item and its root. A correct root answer changes current prerequisite chance from 0.03336 to 0.11314, crossing 0.05. Replaying the stream now assigns the second draw to the child. The unrelated item's worded chance moves from 0.41572 to 0.04058 and the root wins. By ID it stays at 0.41572 and the unrelated item wins. A replayed seed can preserve a marginal distribution while breaking this per-item pairing.

## Implication for #487

If preparation is adopted, clarify [ADR-0053](../decisions/0053-pick-by-sampling-uncertainty.md) in a reviewed decision. Distinguish a historical draw used to explain a past pick from noise reserved for exactly one future choice. Give `PickView` an injectable source keyed by decision and stable item ID. Memoize each draw, handle newly eligible items with independent noise and regenerate every transformed ability from the latest belief. Recompute all eligible candidates, dependents, costs and formats. A map of actual variates or a versioned, item-addressed generator can supply the noise. A sequential seed alone does not preserve identities. Keep evidence local and do not add new logging until that policy is decided. No change to C40 or accepted ADR-0053 here.

### What the evidence supports

Full papers read on 16 December 2026 in the official PMLR repositories. These are peer-reviewed conference papers. The evidence below comes from mathematical arguments and algorithms. None tests exam learners, prepared questions or the cost of a discarded generation. Financial conflicts are unverified.

- **Strong for pairing.** E. H. Lee, D. Eriksson, B. Cheng, M. McCourt & D. Bindel (2020), [*Efficient Rollout Strategies for Bayesian Optimization*](https://github.com/mlresearch/v124/blob/dc8bbdcb75b9fbdf6be904a21e2e1e17a58d2457/lee20a/lee20a.pdf#page=5), UAI, PMLR 124, 260–269, §3.1, PDF p. 5. Using the same random stream for alternative rollouts preserves each marginal estimate. The displayed variance formula subtracts twice the covariance. Positive covariance reduces the variance of the difference. The adjacent prose about decreasing covariance has the sign reversed. No reduction is guaranteed for discontinuous winner changes.
- **Strong for conditioning.** J. Hong, B. Kveton, M. Zaheer & M. Ghavamzadeh (2022), [*Hierarchical Bayesian Bandits*](https://github.com/mlresearch/v151/blob/9895d0e914a366d25fc7a628c06459d05b9c2e2a/hong22c/hong22c.pdf#page=5), AISTATS, PMLR 151, 7724–7741, §5.1. Their proof uses a posterior sample and unknown task parameter that are independent and identically distributed given history. Our stored Gaussian is an approximation to ability. The comparison can establish equivalence to sampling that approximation only under the stated conditioning.
- **Moderate for delayed feedback.** K. Kandasamy, A. Krishnamurthy, J. Schneider & B. Póczos (2018), [*Parallelised Bayesian Optimisation via Thompson Sampling*](https://github.com/mlresearch/v84/blob/00fa9b749ec485c3b9c1d27d8af2a117376bb047/kandasamy18a/kandasamy18a.pdf#page=4), AISTATS, PMLR 84, 133–142, Algorithm 2. When a worker finishes, incorporate its result and sample a new function from the updated Gaussian process while other jobs can remain pending.
- A. Karbasi, N. L. Kuang, Y.-A. Ma & S. Mitra (2023), [*Langevin Thompson Sampling with Logarithmic Communication: Bandits and Reinforcement Learning*](https://github.com/mlresearch/v202/blob/3c987f88bec5665cb6e1fef60e6e4d9401148d6a/karbasi23a/karbasi23a.pdf#page=6), ICML, PMLR 202, 15828–15860, Algorithm 2 and §6. The bandit algorithm samples at each decision but incorporates rewards at batch boundaries. The reinforcement learning scheme can retain a policy until a switch. **Moderate** precedent for distinguishing these decisions. Neither algorithm justifies conditioning on a successful preparation.

For option 3 of #487, assign the next choice its own independent vector before the answer arrives. If the provisional winner influences the answer, observed delay, available items or whether the new choice runs, check independence again. A cache hit may selectively retain draws. To preserve the target distribution across all trials, always execute the re-scored winner, generating it on a miss. Redrawing only after a miss generally changes that distribution.
