# V4.3 structural diagnosis — what the +.0855 pass is made of (2026-12-20)

**Descriptive post-gate decomposition. It does not choose a new threshold or a new gate.**

## Decomposition on the confirming SPY 2013-03-31 gate sample
- V3-positive baseline: 49 signals → 46 resolved (30 overturned; rate .65217).
- V4.3 kept: 32 signals → 30 resolved (17 overturned; rate .56667).
- V4.3 excluded: 17 signals → 16 resolved (**13 overturned**, 3 continuation-dependent; excluded overturn rate **.8125**). One excluded signal was unresolved.
- The difference +.08551 is entirely selection: V4.3 changes no forecast. The kept signals remain worse than average; the filter removes even worse signals.

## Which part of the filter did the work?
- Only V3 margin below 10%: 10 excluded → 7 overturned, 3 continuation-dependent (overturn rate .70 among 10).
- V3 margin ≥10% but anchored margin below 10%: 7 excluded → 6 overturned + 1 unresolved (6/6 resolved overturned).
- All 17 excluded signals had `v4.pointEstimateAllowed === true`; point-estimate eligibility alone is not the differentiator. Kept point-allowed subset: 25 signals, 13 overturned, 10 continuation-dependent, 2 supported.

## Falsifiable follow-up hypotheses (to test on a new pre-registered cohort; not thresholds)
1. **Reliability curve:** is overturn monotonically decreasing in V3 margin and anchored margin over the observed range? Falsifier: no monotone decline or high-overturn middle bucket.
2. **Anchor-exclusion mechanism:** do anchor-margin exclusions capture V4 point-estimate optimism not seen by V3? The confirming sample has only 6 resolved anchor-only exclusions, all overturned; a fresh sample where they are mostly supported would weaken this story.
3. **Dispersion/uncertainty:** conditional on both margins, does V3–V4 dispersion or a comparability warning predict later overturns? Test prospectively; do not set a cutoff from this sample.
4. **Continuation overlap:** V3-margin-only exclusions are 7 overturned and 3 continuation-dependent; in a new sample do they remain worse than kept signals?

**Discipline:** these are hypotheses, not permission to re-threshold the frozen V4.3 candidate or re-score the closed cohorts. Any feature test needs a new pre-registered cohort and external human review.

Files: `scripts/research/v4-option3-v43-structural-diagnosis.json`; reproduction script `...-structural-diagnosis.mjs`; test `tests/unit/v43-structural-diagnosis.test.js`.
