# Option 3 V4.3 bothMargin10 — SPY 2013 one-shot decision

**Decision: retain V3; no shadow promotion.** All safety gates passed, but the pre-registered primary estimand failed strictly: the point estimate was +0.0899 with one-sided 95% lower bound −0.0048 (needs >0).

## Candidate and cohort (frozen before outcome read)

- Candidate: `anchoredCoverageV4.3-bothMargin10` (policy version `v4.3-both-margin-10`). Signal only when both the V3 margin and the anchored coverage margin are ≥10% (`v4.value` if `pointEstimateAllowed`, else `v3.value`). No warning condition.
- Cohort: SPY N-30D annual report, period 2013-09-30, accession `0001193125-13-457894`, filed 2013-11-29, decision date **2013-12-02** (first trading session after acceptance; DGS10 last prior 2.75% on 2013-11-29).
- Entry chain: 500 common-stock lines ($144,553,504,942; reconciles to the filing) → 260 identity leads → 170 quote-matched → 143 V3 estimates → 108 V4 point estimates → **27 V4.3 signals**.
- Registered in `scripts/research/v4-option3-spy-2013-preregistration.json`; candidate spec, holdings, identity, quote, pre-entry facts and entry replay hashes recorded before outcome read.
- This cohort has the lowest quote coverage of the SPY series (170/260 lead CIKs; the 2013-12-03 fails-deliver file is smaller). It was still pre-registered and scored one shot.

## Outcomes

- Outcome facts: 170/170 CIKs restored, 0 errors; post-entry 10-K OCF/capex, filing window 2013-12-02..2026-12-31; share-count fallback from pre-entry facts; discount 2.75%.
- 143 V3 estimates → 124 resolved: **89 overturned / 4 supported / 31 continuation-dependent**; 19 unresolved (13 INPUT_MISSING, 3 NON_CONSECUTIVE_HISTORY, 3 no-facts-or-shares).
- 27 V4.3 signals → 24 resolved: **13 overturned / 1 supported / 10 continuation-dependent**; 3 insufficient-evidence → unresolvedShare 3/27 = **0.1111**.
- 43 V3 signals → 38 resolved: **24 overturned / 1 supported / 13 continuation-dependent**; 5 insufficient-evidence.

## Primary estimand

| | resolved signals | overturned | primary (overturn) rate |
|---|---:|---:|---:|
| V3 baseline | 38 | 24 | 0.6316 |
| V4.3 bothMargin10 | 24 | 13 | 0.5417 |

- Difference baseline − candidate = **+0.08991**; issuer-cluster bootstrap (seed 7795529, 2000 replicates, all valid, nearest-rank 5th percentile): **lower95 −0.00478**, upper95 +0.19433; 38 clusters.
- Pass requires estimate > 0 and lower95 > 0 → **FAIL by −0.0048**. A linear-interpolated 5th percentile gives −0.0044, so the result is not a quantile-convention artefact.
- 1,879 of 2,000 bootstrap replicates are positive (93.95%).
- Secondary comparator V3+5%: 36 signals, 33 resolved, 20 overturned → 0.6061; minus candidate rate = +0.06439.

## Safety gates

| gate | observed | threshold | result |
|---|---:|---:|---|
| minimumResolvedSignals | 24 | ≥7 | PASS |
| maximumUnresolvedShare | 0.1111 | ≤0.25 | PASS |
| economicMargin (baseline−candidate) | +0.0899 | ≥0.02 | PASS |
| maximumRefusalRate (quote-matched denominator) | (170−143)/170 = 0.1588 | ≤0.25 | PASS |
| maximumMissedOpportunityRegression | 0 (both .75 on 4 supported outcomes: CME, LRCX, TRIP missed) | ≤0.05 | PASS |
| maximumSubgroupOverturnRegression | −0.0662 | ≤0.05 | PASS |
| minimumSectorSignals | 12 | ≥5 | PASS |
| minimumPaired | 38 | ≥20 | PASS |
| comparisonCoverageSizing | shortfall 0 (143 vs 143) | ≤ max(5,5% of baseline) | PASS |

- Stage3: only Manufacturing is a powered subgroup (12 candidate resolved signals, rate regression −0.0667); all eight leave-one-sector-out cells pass (maximum −0.0662). Full subgroup and leave-one-out arrays are in the score JSON.
- Refusal uses the pre-registered quote-matched denominator. Entry-roster sensitivity is (500−143)/500 = 0.714 (reported only).

## Binding decision

The registered rule requires both primary confidence and all safety gates. Safety passes 9/9 but the primary lower95 is below zero, so **retain V3**. The SPY 2013-09-30 cohort is now closed; V4.3 is not promoted to shadow.

Artifacts: `scripts/research/v4-option3-spy-2013-score.json`, `scripts/research/v4-option3-spy-2013-decision.json`, `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2013.json`, `scripts/research/v4-evidence/spy-500-outcomefacts-2013.json.gz`, `scripts/research/v4-evidence/spy-500-sector-map-2013.json`. Hashes are recorded in the preregistration.
