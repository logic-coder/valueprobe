# Option 3 V4.3 bothMargin10 — SPY 2012-09-30 one-shot decision

**Decision: retain V3; no shadow promotion.** The primary estimand had point estimate +0.0122 with one-sided 95% lower bound −0.0629; economicMargin (.0122) and missed-opportunity regression (.1538) also failed.

## Candidate and cohort (frozen before outcome read)

- Candidate: `anchoredCoverageV4.3-bothMargin10`: signal when both V3 margin and anchored-coverage margin are ≥10%.
- Cohort: SPY N-30D annual report, period 2012-09-30, accession `0001193125-12-485808`, accepted 2012-11-29T21:46:15Z, decision date **2012-11-30** (first trading session after acceptance; DGS10 last prior 1.62% on 2012-11-29).
- Entry chain: 499 common-stock lines ($118,116,973,886; reconciles to filing) → 250 identity leads → 177 quote-matched → 147 V3 estimates → 111 V4 point estimates → **42 V4.3 signals**.
- Registered in `scripts/research/v4-option3-spy-2012q3-preregistration.json` before the outcome read; all entry hashes recorded there.

## Outcomes

- Outcome facts: 177/177 CIKs restored, 0 errors; post-entry 10-K OCF/capex, window 2012-11-30..2026-12-31; share-count fallback; discount 1.62%.
- 147 V3 estimates → 130 resolved: **71 overturned / 13 supported / 46 continuation-dependent**; 17 unresolved (13 INPUT_MISSING, 3 NON_CONSECUTIVE_HISTORY, 1 no-facts-or-shares).
- 42 V4.3 signals → 37 resolved: **17 overturned / 5 supported / 15 continuation-dependent**; 5 insufficient-evidence → unresolvedShare 5/42 = **0.1190**.
- 59 V3 signals → 53 resolved: **25 overturned / 7 supported / 21 continuation-dependent**; 6 insufficient-evidence.

## Primary estimand

| | resolved signals | overturned | primary (overturn) rate |
|---|---:|---:|---:|
| V3 baseline | 53 | 25 | 0.4717 |
| V4.3 bothMargin10 | 37 | 17 | 0.4595 |

- Difference baseline − candidate = **+0.01224**; issuer-cluster bootstrap (seed 7795529, 2000 replicates, all valid, nearest-rank 5th percentile): **lower95 −0.06289**, upper95 +0.08913; 53 clusters.
- Pass requires estimate > 0 and lower95 > 0 → **FAIL**.
- Secondary comparator V3+5%: 54 signals, 48 resolved, 23 overturned → 0.4792; minus candidate rate = +0.01971.

## Safety gates

| gate | observed | threshold | result |
|---|---:|---:|---|
| minimumResolvedSignals | 37 | ≥7 | PASS |
| maximumUnresolvedShare | 0.1190 | ≤0.25 | PASS |
| economicMargin (baseline−candidate) | +0.01224 | ≥0.02 | **FAIL** |
| maximumRefusalRate (quote-matched denominator) | (177−147)/177 = 0.1695 | ≤0.25 | PASS |
| maximumMissedOpportunityRegression | 0.6154−0.4615 = 0.1538 | ≤0.05 | **FAIL** |
| maximumSubgroupOverturnRegression | +0.0294 | ≤0.05 | PASS |
| minimumSectorSignals | 5 | ≥5 | PASS |
| minimumPaired | 53 | ≥20 | PASS |
| comparisonCoverageSizing | shortfall 0 (147 vs 147) | ≤ max(5,5% of baseline) | PASS |

- Missed opportunity: 13 supported outcomes; candidate misses 8 (AMP, C, EOG, LRCX, MCHP, LUV, ALL, TRIP), baseline misses 6 (C, EOG, MCHP, LUV, ALL, TRIP).
- Stage3: Manufacturing (20 candidate resolved, regression −.0483) and Services (5, +.025) are powered; all leave-one-sector-out cells pass (max +.0294).

## Binding decision

The registered strict rule requires primary pass and all safety gates. Here primary and two safety gates fail → **retain V3**. The SPY 2012-09-30 cohort is closed.

Artifacts: `scripts/research/v4-option3-spy-2012q3-score.json`, `scripts/research/v4-option3-spy-2012q3-decision.json`, `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2012q3.json`, `scripts/research/v4-evidence/spy-500-outcomefacts-2012q3.json.gz`, `scripts/research/v4-evidence/spy-500-sector-map-2012q3.json`.
