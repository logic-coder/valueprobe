# Option 3 V4.1 point-strict — SPY 2015 one-shot decision

**Decision: retain V3; no shadow promotion.**

The pre-registered one-shot confirmation on the SPY S&P 500 2015-09-30 roster failed its primary estimand and three safety gates. This cohort is now closed: no outcome supplementation, no denominator changes, no threshold changes.

## Preregistered candidate and cohort

- Candidate: `anchoredCoverageV4.1-pointStrict` — signal only when `v4.pointEstimateAllowed === true` and `(v4.value − price) / v4.value ≥ 0.10`; comparison values use the anchored value (V4 point estimate, else V3 anchor); no V3 fallback signal.
- Cohort: SPY (S&P 500 ETF Trust) N-30D 2015-09-30 schedule of investments, accession `0001193125-15-390230`, decision date 2015-12-01 (first trading session after acceptance).
- Entry panel frozen before outcome read: 505 holding lines → 229 quote-matched rows → 201 V3 estimates → 149 V4 point estimates → 38 V4.1 point-strict signals.
- Discount rate 2.21% (DGS10 last prior close 2015-11-30); entry replay SHA-256 `44280001…110a3`.
- Registration: `scripts/research/v4-option3-spy-2015-preregistration.json`. Candidate spec: `scripts/research/v4-option3-pointstrict-candidate-draft.json` (frozen).

## Outcome classification (read after entry freeze)

- Outcome facts: post-entry 10-K OCF and capex, filing window 2015-12-01..2026-12-31; 228/228 CIKs restored, 0 errors. Outcome classifier uses the same pre-entry share-count fallback chain as the development v2 classification (dei EntityCommonStockSharesOutstanding → CommonStockSharesOutstanding → WeightedAverageNumberOfSharesOutstandingBasic) and the 2.21% discount rate.
- 201 V3 estimates → 171 resolved (85.1%): **131 overturned / 10 supported / 30 continuation-dependent**; 30 unresolved (25 INPUT_MISSING, 3 NON_CONSECUTIVE_HISTORY, 2 no-facts-or-shares).
- 38 V4.1 signals → 34 resolved: **27 overturned / 1 supported / 6 continuation-dependent**; 4 insufficient-evidence → unresolvedShare 4/38 = **0.1053**.
- 73 V3 signals → 66 resolved: **49 overturned / 5 supported / 12 continuation-dependent**; 7 insufficient-evidence.
- No SPY ticker overlapped the earlier MDY repair or terminal-claim overlays; no overlay row was applied.

## Primary estimand (pre-registered, one shot)

Signal-bearing outcome-resolved union (V3 or V4.1): 70 issuer clusters.

| | resolved signals | overturned | primary (overturn) rate |
|---|---:|---:|---:|
| V3 baseline | 66 | 49 | 0.7424 |
| V4.1 point-strict | 34 | 27 | 0.7941 |

- Difference baseline − candidate = **−0.05169**; issuer-cluster bootstrap (seed 7795529, 2000 replicates, all valid, nearest-rank 5th percentile as in the MDY 2015 decision): **lower95 −0.15257**, upper95 +0.04842.
- Pass requires estimate > 0 and lower95 > 0 → **FAIL**.
- Secondary comparator V3+5%: 60 signals, 56 resolved, 40 overturned → rate 0.7143; minus V4.1 rate = **−0.07983** (also negative).

## Safety gates

| gate | observed | threshold | result |
|---|---:|---:|---|
| minimumResolvedSignals | 34 | ≥7 | PASS |
| maximumUnresolvedShare | 0.1053 | ≤0.25 | PASS |
| economicMargin (baseline−candidate) | −0.0517 | ≥0.02 | **FAIL** |
| maximumRefusalRate (quote-matched denominator) | 28/229 = 0.1223 | ≤0.25 | PASS |
| maximumMissedOpportunityRegression | 0.90−0.50 = 0.40 | ≤0.05 | **FAIL** |
| maximumSubgroupOverturnRegression | +0.0881 | ≤0.05 | **FAIL** |
| minimumSectorSignals | 6 (count criterion 6≥5) | ≥5 | stage3 FAIL (regression) |
| minimumPaired | 70 | ≥20 | PASS |
| comparisonCoverageSizing | shortfall 0 (201 vs 201) | ≤ max(5,5% of baseline) | PASS |

- Refusal uses the pre-registered quote-matched denominator: (229−201)/229 = 0.1223. The entry-roster sensitivity is (505−201)/505 = 0.6020 (reported only; not the registered denominator).
- Missed opportunity on the 10 supported outcomes: candidate misses 9 (MGR, ALL, BNY, CME, F, FCX, LRCX, MA, NUE), baseline misses 5 (ALL, CME, LRCX, MA, NUE) → 0.90 vs 0.50 → regression 0.40.
- Stage3 subgroup (current SEC submissions SIC-division label, not point-in-time GICS): powered subgroup cells are Manufacturing (18 candidate-resolved signals, rate regression +0.0881) and Retail (6, 0); leave-one-sector-out cells with regression above .05: excluding Construction .0517, Retail .0591, Utilities .0665, Wholesale .0795. `minimumSectorSignals` count criterion is satisfied (minimum powered subgroup 6 ≥5) but the combined stage3 evaluator is false because of the regression fail. The sector map covers all 228 quote-matched CIKs (N=228), labels: Manufacturing 88, Financials 43, Wholesale 27, Retail 24, Services 21, Utilities 14, Mining 9, Construction 2.

## Binding decision

Primary estimand failed (negative point estimate and lower95) → **retain V3**. The SPY 2015 cohort is closed. V4.1 point-strict is not promoted to shadow. No further evidence, reclassification, or threshold search on this cohort.

Artifacts: `scripts/research/v4-option3-spy-2015-score.json` (all gate evidence), `scripts/research/v4-option3-spy-2015-decision.json` (decision), `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2015.json` (outcome classification), `scripts/research/v4-evidence/spy-500-outcomefacts-2015.json.gz` (outcome facts, OCF/CAPEX tags only), `scripts/research/v4-evidence/spy-500-sector-map-2015.json` (SEC SIC sector labels). Hashes are recorded in the preregistration.
