# Option 3 round 22 — post-SPY candidate screen (development only)

After the SPY 2015 confirmation failed (retain V3), the SPY 2015 outcome is now development evidence. No new confirmation has been registered or read in this round.

## New diagnostic inputs

Rebuilt frozen-input V4 feature records for the three mature samples (2014 MidCap, 2015 MDY v2 outcome, SPY 2015) using the same `v3Forecast`/`publishedValue` calls as the frozen entry replays:

- `scripts/research/v4-entry-feature-enrichment.mjs`; outputs `scripts/research/v4-evidence/*-v4-entry-features.json`.
- Fields: v4 value, comparability, pointEstimateAllowed, band.low/mid/high, marginOfSafety, terminalShare, and numeric V4 inputs (growth, payoutRatio, capexToOcf, crossModelGapPct, cashImpact, …). This does not change any frozen entry replay; it only records extra fields already computed by the frozen model.

## Screens (all development; no p-values are confirmation)

- Threshold grid on anchored coverage and point-strict: no threshold has bootstrap lower95 > 0 on more than one sample. 2014 anchored-5% passes primary (lower95 +.0093); 2015 MDY v2 point-strict-10% passes (lower95 +.005); SPY anchored-5% diff +.0169, lower95 −.0437; point-strict-10% diff −.0517, lower95 −.1526.
- Band-low (`price <= band.low`) looks cleaner but tiny: 2014 7 signals / 5 resolved / 2 overturned (.40), 2015 MDY 21/14/4 (.286), SPY 20/18/13 (.722). Band quantiles 0.1–0.75 do not give a significant SPY effect.
- Univariate V4-feature correlations with overturn are weak and sign-unstable across samples (|r| mostly <.15). Terminal share and cross-model gap do not give a stable filter.
- Warning include/exclude screens over the 18 observed V4/V3 warnings did not find a single-label filter that is good on all samples. Requiring any of `REGIME_UNCERTAIN`, `CASH_MIDPOINT`, `STALE_DATA` on V3 signals gives 2014 36/29, rate .724; 2015 MDY 42/30, .367 (unresolved .286); SPY 33/28, .607. Its bootstrap lower is −.039 / −.070 / +.030.

## Leading composite lead (not passed)

Screen of 63 combinations of seven predicates (`lite`, `pointAllowed`, `v4<v3`, `v41`, anchored margin≥10%, v3 margin≥10%, v3 margin≥5%). The most balanced point-estimate lead is:

`anchoredCoverageV4.2-liteMargin10` (working name): signal only when (a) V3 is undervalued by at least 10%, (b) the anchored coverage value (`v4.value` if pointEstimateAllowed else `v3.value`) is also undervalued by at least 10%, and (c) at least one of `REGIME_UNCERTAIN`, `CASH_MIDPOINT`, `STALE_DATA` is present on the V3/V4 output.

| sample | signals | resolved | overturned | rate | baseline | diff | bootstrap lower95 | unresolved |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2014 MidCap | 19 | 17 | 11 | .647 | .735 | .088 | −.034 | .105 |
| 2015 MDY v2 | 25 | 19 | 6 | .316 | .412 | .096 | −.068 | .240 |
| SPY 2015 | 23 | 19 | 12 | .632 | .742 | .111 | −.045 | .174 |

All three point estimates improve, unresolvedShare and minimumResolvedSignals pass on all three, but the one-sided bootstrap lower95 is negative on all three. This is a candidate lead, not confirmation. Other combos with one positive lower: `lite&v3m05` on SPY (lower +.022; 2014 −.015; MDY −.099, MDY unresolved .28); `v3m05` on 2014 (+.004, elsewhere negative). No simple candidate passes primary on more than one sample.

## Consequence

Do not freeze or pre-register a new confirmation from this round without a fresh cohort. The next step is to either (a) find a genuinely new mature cohort for the `liteMargin10` lead, or (b) seek a larger structural gain (the present effects are close to the sampling noise of a 66–70 cluster bootstrap). Any future read must be pre-registered before outcomes are opened.

Files: `scripts/research/v4-entry-feature-enrichment.mjs`, `scripts/research/v4-evidence/{midcap-400-2014,midcap-400-2015,spy-500-2015}-v4-entry-features.json`. Related: `docs/GO_OPTION3_SPY_2015_DECISION_2026-12-18.md`.

## Round 23 follow-up

The lead was frozen as `anchoredCoverageV4.2-liteMargin10` and tested once on the new SPY 2014-03-31 cohort (decision 2014-06-02): 13 signals, 10 resolved, 7 overturned → rate .7000 vs V3 .6857; difference −.0143, bootstrap lower95 −.2321; decision retain V3. See `docs/GO_OPTION3_SPY_2014_DECISION_2026-12-18.md`.
