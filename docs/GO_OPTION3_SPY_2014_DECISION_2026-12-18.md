# Option 3 V4.2 liteMargin10 — SPY 2014 one-shot decision

**Decision: retain V3; no shadow promotion.**

The pre-registered SPY 2014-03-31 cohort failed its primary estimand and two safety gates. This cohort is closed: no outcome supplementation, no denominator changes, no threshold changes.

## Candidate and cohort (frozen before outcome read)

- Candidate: `anchoredCoverageV4.2-liteMargin10` (policy version `v4.2-lite-margin-10`), frozen at 2026-12-18 from the round-22 development screen: signal only when V3 margin ≥0.10, anchored margin (V4 point if pointEstimateAllowed else V3 value) ≥0.10, and at least one of `REGIME_UNCERTAIN`, `CASH_MIDPOINT`, `STALE_DATA` appears in the v3/v4 warning set.
- Cohort: SPY N-30D semiannual report, period 2014-03-31, accession `0001193125-14-220028`, filed 2014-05-30, decision date **2014-06-02** (first trading session after acceptance, DGS10 last prior 2.48% on 2014-05-30).
- Entry chain: 500 common-stock lines (total $157,149,214,447; reconciles to filing) → 264 identity leads → 248 quote-matched → 218 V3 estimates → 163 V4 point estimates → **13 V4.2 signals** (AEP, AXP, COF, CVX, CTSH, ED, F, GME, M, MRK, PFH, VZ, WDC).
- Registered in `scripts/research/v4-option3-spy-2014-preregistration.json`; hashes of holdings, identity leads, quote evidence, pre-entry facts and entry replay recorded before outcome read. Outcome facts and score hashes recorded after.

## Outcomes

- Outcome facts: 248/248 CIKs restored, 0 errors; post-entry 10-K OCF/capex, filing window 2014-06-02..2026-12-31; share-count fallback from pre-entry facts; discount 2.48%; no SPY 2014 ticker overlapped the legacy MDY overlays (verify in preview notes).
- 218 V3 estimates → 186 resolved: **133 overturned / 6 supported / 47 continuation-dependent**; 32 unresolved (26 INPUT_MISSING, 4 NON_CONSECUTIVE_HISTORY, 2 no-facts-or-shares).
- 13 V4.2 signals → 10 resolved: **7 overturned / 1 supported / 2 continuation-dependent**; 3 insufficient-evidence → unresolvedShare 3/13 = **0.2308**.
- 76 V3 signals → 70 resolved: **48 overturned / 2 supported / 20 continuation-dependent**; 6 insufficient-evidence.

## Primary estimand

| | resolved signals | overturned | primary (overturn) rate |
|---|---:|---:|---:|
| V3 baseline | 70 | 48 | 0.6857 |
| V4.2 liteMargin10 | 10 | 7 | 0.7000 |

- Difference baseline − candidate = **−0.01429**; issuer-cluster bootstrap (seed 7795529, 2000 replicates, all valid, nearest-rank 5th percentile): **lower95 −0.23214**, upper95 +0.24127; 70 clusters.
- Pass requires estimate > 0 and lower95 > 0 → **FAIL**.
- Secondary comparator V3+5%: 67 signals, 62 resolved, 40 overturned → rate 0.6452; minus candidate rate = **−0.05484**.

## Safety gates

| gate | observed | threshold | result |
|---|---:|---:|---|
| minimumResolvedSignals | 10 | ≥7 | PASS |
| maximumUnresolvedShare | 0.2308 | ≤0.25 | PASS |
| economicMargin (baseline−candidate) | −0.0143 | ≥0.02 | **FAIL** |
| maximumRefusalRate (quote-matched denominator) | (248−218)/248 = 0.1210 | ≤0.25 | PASS |
| maximumMissedOpportunityRegression | 5/6 − 4/6 = 0.1667 | ≤0.05 | **FAIL** |
| maximumSubgroupOverturnRegression | raw stage3 false; all-underpowered → pending-neutral | ≤0.05 | deferred |
| minimumSectorSignals | all sector cells underpowered (max 4 resolved signals) | ≥5 | pending-neutral |
| minimumPaired | 70 | ≥20 | PASS |
| comparisonCoverageSizing | shortfall 0 (218 vs 218) | ≤ max(5,5% of baseline) | PASS |

- Missed opportunity on the 6 supported outcomes: candidate misses 5 (CME, LRCX, MA, TRIP, UNH), baseline misses 4 (CME, LRCX, MA, TRIP) → 0.8333 vs 0.6667.
- Stage3 subgroup: all eight SIC-division sector cells have fewer than 5 candidate resolved signals (Financials 2, Manufacturing 4, Retail 2, Services 1, Utilities 1; others 0), so the preregistered stage3 addendum treats the gate as pending-neutral (not counted as a failure; other gates decide). The raw evaluator is false. Leave-one-sector-out cells are powered and two exceed .05 (excluding Financials +.1209 on 8 resolved signals, excluding Manufacturing +.0853 on 6) — listed as sensitivity, not blocking under the all-underpowered rule.
- Refusal uses the pre-registered quote-matched denominator. Entry-roster sensitivity is (500−218)/500 = .564 (reported only).

## Binding decision

Primary estimand failed (negative estimate, lower95) → **retain V3**. The SPY 2014-03-31 cohort is closed. V4.2 liteMargin10 is not promoted to shadow. Blocking failed gates: primary, economicMargin, maximumMissedOpportunityRegression.

Artifacts: `scripts/research/v4-option3-spy-2014-score.json`, `scripts/research/v4-option3-spy-2014-decision.json`, `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2014.json`, `scripts/research/v4-evidence/spy-500-outcomefacts-2014.json.gz`, `scripts/research/v4-evidence/spy-500-sector-map-2014.json`, `scripts/research/v4-evidence/spy-500-v4-entry-replay-2014.json`. Hashes are recorded in the preregistration.
