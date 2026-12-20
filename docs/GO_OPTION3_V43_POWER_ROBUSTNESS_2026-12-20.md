# V4.3 statistical power and overlap-aware robustness — 2026-12-20

**Purpose.** Interpret the marginal 2013-03-31 pass and plan a confirmation with adequate power without reintroducing threshold search.

## Read-only findings
- Nine cohorts have a positive point estimate (9/9); only **2/9** have bootstrap lower95 > 0. The formally confirming sample is 2013-03-31: 46 union clusters, 30 candidate-resolved signals, estimate +.08551, lower95 +.00600, upper95 +.17210, 2000 valid bootstrap draws.
- Naive inverse-variance pooling gives +.0513 (SE .0163, z 3.15). The cohorts overlap by issuer, so this z is optimistic/descriptive; leave-one-sample-out z stays between 2.66 and 3.38, which shows the positive signal is not driven by a single sample, not that the samples are independent.

## Approximate power (planning only, not a new gate)
- Treat the passing bootstrap SD .0511 as the sampling SE and the gate estimate .08551 as the true effect. With a one-sided alpha .05 normal approximation, power at 46 clusters is **51.1%** — a virtual coin flip.
- Approximate independent clusters for 80% power: **102**; for 90%: **141**. At 46 clusters, an effect of about **.127** would be needed for 80% power.
- If the true effect were the pooled .0513 or the MidCap-repaired sensitivity .0294, power at 46 clusters would be about 26% or 14% respectively.
- Assumptions: same design/signal mix, independent future clusters, no extra safety-gate losses, no bootstrap skew; the sample-size target is provisional and should be part of a new pre-registration, not added to the old gate.

## Practical implication
1. Do not rerun the existing cohorts or lower thresholds.
2. A credible next confirmation should be a new untouched cohort of roughly >=100 baseline signal-bearing clusters (planning target, not a post-hoc gate), with the same primary and safety gates fixed in advance.
3. Until then, keep the original pass labelled marginal; a fresh independent attempt should be expected to fail about half the time even if the observed effect is real.

Reproduce: `node scripts/research/v4-option3-v43-power-robustness.mjs`; service report: `scripts/research/v4-option3-v43-power-robustness.json`.
