# Option 3 V4.3 bothMargin10 — SPY 2016-03-31 one-shot decision

**Decision: retain V3; no shadow promotion.** All safety gates passed, but the pre-registered primary estimand had point estimate +0.0648 with one-sided 95% lower bound −0.00446 (needs >0).

## Candidate and cohort (frozen before outcome read)

- Candidate: `anchoredCoverageV4.3-bothMargin10`, unchanged: signal when both V3 margin and anchored-coverage margin are ≥10% (`v4.value` if `pointEstimateAllowed`, else `v3.value`).
- Cohort: SPY N-30D semiannual report, period 2016-03-31, accession `0001193125-16-605805`, accepted 2016-05-27T16:56:11Z, decision date **2016-05-31** (next trading session; 2016-05-30 Memorial Day; DGS10 last prior 1.85% on 2016-05-27).
- Entry chain: 506 common-stock lines ($181,760,028,556; reconciles to filing) → 285 identity leads → 176 quote-matched → 155 V3 estimates → 122 V4 point estimates → **39 V4.3 signals**.
- Registered in `scripts/research/v4-option3-spy-2016q1-preregistration.json` before the outcome read; all entry hashes recorded there.

## Outcomes

- Outcome facts: 176/176 CIKs restored, 0 errors; post-entry 10-K OCF/capex, window 2016-05-31..2026-12-31; share-count fallback; discount 1.85%.
- 155 V3 estimates → 139 resolved: **101 overturned / 9 supported / 29 continuation-dependent**; 16 unresolved (12 INPUT_MISSING, 4 NON_CONSECUTIVE_HISTORY).
- 39 V4.3 signals → 34 resolved: **20 overturned / 5 supported / 9 continuation-dependent**; 5 insufficient-evidence → unresolvedShare 5/39 = **0.1282**.
- 58 V3 signals → 49 resolved: **32 overturned / 5 supported / 12 continuation-dependent**; 9 insufficient-evidence.

## Primary estimand

| | resolved signals | overturned | primary (overturn) rate |
|---|---:|---:|---:|
| V3 baseline | 49 | 32 | 0.6531 |
| V4.3 bothMargin10 | 34 | 20 | 0.5882 |

- Difference baseline − candidate = **+0.06483**; issuer-cluster bootstrap (seed 7795529, 2000 replicates, all valid, nearest-rank 5th percentile): **lower95 −0.004464**, upper95 +0.14222; 49 clusters.
- Pass requires estimate > 0 and lower95 > 0 → **FAIL**.
- Secondary comparator V3+5%: 56 signals, 47 resolved, 31 overturned → 0.6596; minus candidate rate = +0.07134.

## Safety gates

| gate | observed | threshold | result |
|---|---:|---:|---|
| minimumResolvedSignals | 34 | ≥7 | PASS |
| maximumUnresolvedShare | 0.1282 | ≤0.25 | PASS |
| economicMargin (baseline−candidate) | +0.0648 | ≥0.02 | PASS |
| maximumRefusalRate (quote-matched denominator) | (176−155)/176 = 0.1193 | ≤0.25 | PASS |
| maximumMissedOpportunityRegression | 0 (both 4/9 supported missed: CME, LRCX, MA, THC) | ≤0.05 | PASS |
| maximumSubgroupOverturnRegression | 0 | ≤0.05 | PASS |
| minimumSectorSignals | 5 | ≥5 | PASS |
| minimumPaired | 49 | ≥20 | PASS |
| comparisonCoverageSizing | shortfall 0 (155 vs 155) | ≤ max(5,5% of baseline) | PASS |

- Stage3: Manufacturing (17 candidate resolved signals, rate regression −0.1220) and Services (5, 0) are powered; all eight leave-one-sector-out cells pass (maximum −0.0214).
- Refusal uses the pre-registered quote-matched denominator; entry-roster sensitivity is (506−155)/506 = 0.694.

## Binding decision

All nine safety gates pass; the primary lower95 is still below zero, so the registered strict rule requires **retain V3**. The SPY 2016-03-31 cohort is closed; V4.3 is not promoted to shadow.

Artifacts: `scripts/research/v4-option3-spy-2016q1-score.json`, `scripts/research/v4-option3-spy-2016q1-decision.json`, `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2016q1.json`, `scripts/research/v4-evidence/spy-500-outcomefacts-2016q1.json.gz`, `scripts/research/v4-evidence/spy-500-sector-map-2016q1.json`.
