# Option 3 V4.3 bothMargin10 — SPY 2013-03-31 one-shot decision: SHADOW PASS

**Decision: shadow validation. Production remains V3 until shadow validation and independent review succeed.**

For the first time a pre-registered V4.3 confirmation passed the strict primary: difference **+0.08551**, bootstrap lower95 **+0.00600** (strictly >0). All nine safety gates passed as well, so the registered rule moves the candidate to shadow.

## Candidate and cohort (frozen before outcome read)

- Candidate: `anchoredCoverageV4.3-bothMargin10`: signal when both V3 margin and anchored-coverage margin are ≥10% (`v4.value` if `pointEstimateAllowed`, else `v3.value`).
- Cohort: SPY N-30D semiannual report, period 2013-03-31, accession `0001193125-13-241016`, accepted 2013-05-30T16:47:25Z, decision date **2013-05-31** (first trading session after acceptance; DGS10 last prior 2.13% on 2013-05-30).
- Entry chain: 500 common-stock lines ($130,576,292,610; reconciles to filing) → 255 identity leads → 149 quote-matched → 124 V3 estimates → 87 V4 point estimates → **32 V4.3 signals**.
- Registered in `scripts/research/v4-option3-spy-2013q1-preregistration.json` before the outcome read; all entry hashes recorded.

## Outcomes

- Outcome facts: 149/149 CIKs restored, 0 errors; post-entry 10-K OCF/capex, window 2013-05-31..2026-12-31; share-count fallback; discount 2.13%.
- 124 V3 estimates → 113 resolved: **78 overturned / 5 supported / 30 continuation-dependent**; 11 unresolved (8 INPUT_MISSING, 2 NON_CONSECUTIVE_HISTORY, 1 no-facts-or-shares).
- 32 V4.3 signals → 30 resolved: **17 overturned / 2 supported / 11 continuation-dependent**; 2 insufficient-evidence → unresolvedShare 2/32 = **0.0625**.
- 49 V3 signals → 46 resolved: **30 overturned / 2 supported / 14 continuation-dependent**; 3 insufficient-evidence.

## Primary estimand — PASS

| | resolved signals | overturned | primary (overturn) rate |
|---|---:|---:|---:|
| V3 baseline | 46 | 30 | 0.65217 |
| V4.3 bothMargin10 | 30 | 17 | 0.56667 |

- Difference baseline − candidate = **+0.08551**; issuer-cluster bootstrap (seed 7795529, 2000 replicates, all valid, nearest-rank 5th percentile): **lower95 +0.00600**, upper95 +0.17210; 46 clusters.
- Pass requires estimate > 0 and lower95 > 0 → **PASS**.
- Secondary comparator V3+5%: 43 signals, 40 resolved, 27 overturned → 0.675; minus candidate rate = +0.10833.

## Safety gates — all pass

| gate | observed | threshold | result |
|---|---:|---:|---|
| minimumResolvedSignals | 30 | ≥7 | PASS |
| maximumUnresolvedShare | 0.0625 | ≤0.25 | PASS |
| economicMargin (baseline−candidate) | +0.08551 | ≥0.02 | PASS |
| maximumRefusalRate (quote-matched denominator) | (149−124)/149 = 0.1678 | ≤0.25 | PASS |
| maximumMissedOpportunityRegression | 0 (both .60; supported 5; both miss EOG, BNY, TRIP) | ≤0.05 | PASS |
| maximumSubgroupOverturnRegression | −0.0615 | ≤0.05 | PASS |
| minimumSectorSignals | 17 | ≥5 | PASS |
| minimumPaired | 46 | ≥20 | PASS |
| comparisonCoverageSizing | shortfall 0 (124 vs 124) | ≤ max(5,5% of baseline) | PASS |

- Stage3: Manufacturing is the only powered subgroup (17 candidate resolved signals, rate regression −0.1041); all eight leave-one-sector-out cells pass (max −0.0615).
- Refusal uses the pre-registered quote-matched denominator; entry-roster sensitivity is (500−124)/500 = 0.752.

## Consequence

Per the registered rule the decision is **shadow**. This is not yet a production replacement: shadow validation and independent review remain before a full deployment decision. Do not re-score this cohort or change thresholds. The observation-only shadow decision opened in round 27 is now formal; a 2026-12-13 snapshot ledger exists (138 shadow signals / 907 valued).

Artifacts: `scripts/research/v4-option3-spy-2013q1-score.json`, `scripts/research/v4-option3-spy-2013q1-decision.json`, `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2013q1.json`, `scripts/research/v4-evidence/spy-500-outcomefacts-2013q1.json.gz`, `scripts/research/v4-evidence/spy-500-sector-map-2013q1.json`.
