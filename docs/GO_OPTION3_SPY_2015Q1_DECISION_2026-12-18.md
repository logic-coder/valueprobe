# Option 3 V4.3 bothMargin10 — SPY 2015-03-31 one-shot decision

**Decision: retain V3; no shadow promotion.** All safety gates passed, but the pre-registered primary estimand had point estimate +0.0530 with one-sided 95% lower bound −0.0222 (needs >0).

## Candidate and cohort (frozen before outcome read)

- Candidate: `anchoredCoverageV4.3-bothMargin10`, frozen before the SPY 2013 read: signal when both V3 margin and anchored-coverage margin are ≥10% (`v4.value` if `pointEstimateAllowed`, else `v3.value`). This is a replication of the same candidate on a new cohort.
- Cohort: SPY N-30D semiannual report, period 2015-03-31, accession `0001193125-15-211393`, accepted 2015-06-03T14:02:05Z, decision date **2015-06-04** (first trading session after acceptance; DGS10 last prior 2.38% on 2015-06-03).
- Entry chain: 502 common-stock lines ($183,471,955,527; reconciles to filing) → 279 identity leads → 208 quote-matched → 189 V3 estimates → 143 V4 point estimates → **31 V4.3 signals**.
- Registered in `scripts/research/v4-option3-spy-2015q1-preregistration.json` before the outcome read; all entry hashes recorded there.

## Outcomes

- Outcome facts: 208/208 CIKs restored, 0 errors; post-entry 10-K OCF/capex, window 2015-06-04..2026-12-31; share-count fallback; discount 2.38%.
- 189 V3 estimates → 159 resolved: **128 overturned / 3 supported / 28 continuation-dependent**; 30 unresolved (25 INPUT_MISSING, 4 NON_CONSECUTIVE_HISTORY, 1 no-facts-or-shares).
- 31 V4.3 signals → 26 resolved: **20 overturned / 0 supported / 6 continuation-dependent**; 5 insufficient-evidence → unresolvedShare 5/31 = **0.1613**.
- 51 V3 signals → 45 resolved: **37 overturned / 0 supported / 8 continuation-dependent**; 6 insufficient-evidence.

## Primary estimand

| | resolved signals | overturned | primary (overturn) rate |
|---|---:|---:|---:|
| V3 baseline | 45 | 37 | 0.8222 |
| V4.3 bothMargin10 | 26 | 20 | 0.7692 |

- Difference baseline − candidate = **+0.05299**; issuer-cluster bootstrap (seed 7795529, 2000 replicates, all valid, nearest-rank 5th percentile): **lower95 −0.02222**, upper95 +0.13333; 45 clusters.
- Pass requires estimate > 0 and lower95 > 0 → **FAIL**.
- Secondary comparator V3+5%: 47 signals, 41 resolved, 34 overturned → 0.8293; minus candidate rate = +0.06004.

## Safety gates

| gate | observed | threshold | result |
|---|---:|---:|---|
| minimumResolvedSignals | 26 | ≥7 | PASS |
| maximumUnresolvedShare | 0.1613 | ≤0.25 | PASS |
| economicMargin (baseline−candidate) | +0.0530 | ≥0.02 | PASS |
| maximumRefusalRate (quote-matched denominator) | (208−189)/208 = 0.0913 | ≤0.25 | PASS |
| maximumMissedOpportunityRegression | 0 (both 1.00 on the 3 supported outcomes: CME, LRCX, TRIP missed) | ≤0.05 | PASS |
| maximumSubgroupOverturnRegression | −0.0333 | ≤0.05 | PASS |
| minimumSectorSignals | 16 | ≥5 | PASS |
| minimumPaired | 45 | ≥20 | PASS |
| comparisonCoverageSizing | shortfall 0 (189 vs 189) | ≤ max(5,5% of baseline) | PASS |

- Stage3: Manufacturing is the only powered subgroup (16 candidate resolved signals, rate regression −0.0577); all eight leave-one-sector-out cells pass (maximum −0.0333).
- Refusal uses the pre-registered quote-matched denominator; entry-roster sensitivity is (502−189)/502 = 0.624.

## Binding decision

All nine safety gates pass; the primary lower95 is negative, so the registered strict rule requires **retain V3**. The SPY 2015-03-31 cohort is closed; V4.3 is not promoted to shadow.

Artifacts: `scripts/research/v4-option3-spy-2015q1-score.json`, `scripts/research/v4-option3-spy-2015q1-decision.json`, `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2015q1.json`, `scripts/research/v4-evidence/spy-500-outcomefacts-2015q1.json.gz`, `scripts/research/v4-evidence/spy-500-sector-map-2015q1.json`.