# anchoredCoverageV4 — 2015 select-sector diagnostic preview

Date: 2026-12-18
Status: diagnostic preview, not a sealed score; not independent confirmation.

The pre-registered select-sector 2015-03-03 sample was previously previewed for the symmetricBlend V4 candidate. This run applies the anchoredCoverageV4 rule (V4 point estimate when allowed, otherwise V3 anchor, 5% hurdle) to the existing 93-entry / 74-estimate entry replay using the same ownership-cash preview evidence and discount policyDiscountRate(2).

- Estimates with positive price: 63
- Anchored signals: 20
- Anchored classification: 8 overturned, 2 continuation-dependent, 10 insufficient-evidence, 0 supported.
- Anchored unresolvedShare: 10/20 = 0.5000 (above 0.25).
- V3 baseline: 24 signals, 10 overturned, 2 continuation-dependent, 12 insufficient-evidence.
- The selector V4 preview (old symmetricBlend) had 13 signals, 10 resolved (0 supported / 9 overturned / 1 continuation-dependent).

This 2015 check does not pass the unresolved-share gate. It identifies the next blocker: the 10 anchored-only concern tickers HES, SWN, MRO, MUR, TSS, FCX, DNR, DO, FTI, COP need outcome evidence. The 2015 sample was already previewed for the old candidate, so this result is diagnostic only, not a fresh sealed confirmation.

Artifact: `scripts/research/v4-evidence/select-sector-2015-anchored-coverage-preview.json`
Script: `scripts/research/v4-select-sector-2015-anchored-preview.mjs`

## Companyfacts supplement (diagnostic)

Current SEC companyfacts for the ten unresolved anchored tickers resolves MUR, FCX and DO (all overturned): anchored resolved rises 10→13, unresolved 10→7, unresolvedShare 0.50→0.35 (still >0.25). Baseline also gains the same three resolved signals. Anchored primary 0.8462 vs baseline 0.8667 (economicMargin +0.0205). Remaining unresolved: HES, SWN, MRO, TSS, DNR, FTI, COP. This supplement is a diagnostic extraction, not a sealed score.

COP was added from the 2024 10-K capital program table (2023 $11,248M; 2024 $12,118M), resolving as overturned. Post-COP anchored: 14 resolved (12 overturned, 2 continuation-dependent), 6 unresolved, unresolvedShare 0.30; baseline 14/16 overturned → anchored primary 0.8571 vs baseline 0.8750 (economicMargin 0.0179, below 0.02). Remaining unresolved: HES, SWN, MRO, TSS, DNR, FTI.

HES: using PaymentsToAcquireOilAndGasPropertyAndEquipment plus PaymentsToAcquireMachineryAndEquipment for 2015–2024 resolves all ten years and gives overturned. After HES the anchored sample has 15/20 resolved, unresolvedShare 0.25 (passes); anchored primary 0.8667 vs baseline 0.8824 → economicMargin 0.0157 (fails 0.02). Remaining unresolved: SWN, MRO, TSS, DNR, FTI.

TSS: 2019-09-18 Global Payments all-stock merger, 0.8101 GPN shares per TSS share at $163.74 = $132.6458 terminal value; 2015-2018 observations plus terminal PV 98.03 vs price 38.17 → supported. After TSS: anchored 16 resolved (13 overturned, 2 continuation, 1 supported), 4 unresolved, unresolvedShare 0.20; anchored primary 0.8125 vs baseline 0.8333 → economicMargin 0.0208 (passes). Remaining unresolved: SWN, MRO, DNR, FTI.

After TSS, all 31 resolved estimates are paired. 2000-replicate bootstrap (seed 7795529): estimate +0.0208, lower95 0, upper95 +0.0568 — the one-sided boundary just passes (a stricter >0 reading would not).

## Post-supplement diagnostic gate audit

After the six supplements, all ten anchored gates pass on this diagnostic ledger: minimumResolvedSignals 16; unresolvedShare 0.20; economicMargin 0.0208; paired clusters 31 (`lower95=0`, boundary); missed opportunity 0; comparison shortfall 0; refusal 19/93=0.2043; stage3 passed (manufacturing powered, regression -0.0222; 4 LOO cells). This is still an already-previewed sample, not an untouched independent confirmation. See `scripts/research/v4-evidence/select-sector-2015-anchored-gate-audit.json`.

Independence check: the 93 2015 select-sector entry CIKs have zero overlap with both the 2014 entry sample (225) and the 2013 MidCap entry sample (128). The sample was previously previewed for symmetricBlend, but is issuer-independent relative to the MidCap samples for the anchored candidate.
