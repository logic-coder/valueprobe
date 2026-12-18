# Option 3 anchoredCoverageV4 — 2014 temporal replication result

Date: 2026-12-18
Status: all ten registered gates pass on the 2014 full quote-matched partial sample; temporal replication only, not independent confirmation.

## What was tested

- Candidate: `anchoredCoverageV4` / `v4-coverage-anchor-1` (V4 point estimate when allowed; otherwise V3 anchor; threshold 5% margin of safety).
- Sample: MDY 2013-09-30 holdings, decision date 2014-01-30, 225 settlement-quote matched issuers (400-issuer roster).
- 370 of 400 issuers overlap the 2013 MidCap development sample: this is a temporal replication, not an issuer-independent sample.
- The 2014 registration is pre-outcome but carries the overlap caveat: `scripts/research/v4-confirmatory-new-sample-2014-draft.json`.

## Input restoration after the quotation repair

- The first 2014 replay returned only 117/225 estimates. 67 estimate issuers had been dropped by `filingAvailability` because the exchange key was mixed-case (`Nasdaq`) or `US`/`OTC`.
- Filing-time availability only needs the US/Eastern timezone. Exchange-key normalization to NYSE/NASDAQ for timezone lookup (US/OTC -> NYSE timezone) restored the intended estimates without changing prices, facts, models, thresholds, or labels.
- After normalization: 225 quote-matched -> 184 V3/V4 estimates -> 114 resolved outcomes; 114 paired clusters.
- This input repair was made after partial scoring and is disclosed as such. It did not choose a model or threshold; it repaired an availability-key bug in the 2014 partial replay.

## Final 2014 gate audit (full 225 quote-matched sample)

| Gate | Observed | Result |
|---|---:|---|
| minimumResolvedSignals | 27 | PASS |
| maximumUnresolvedShare | 0.0690 | PASS |
| economicMargin | +0.1057 | PASS |
| minimumPaired | 114 | PASS |
| oneSidedConfidence | lower95 +0.0064 (upper95 +0.2101) | PASS |
| maximumMissedOpportunityRegression | -0.1000 | PASS |
| comparisonCoverageSizing | 0 shortfall | PASS |
| maximumRefusalRate | 0.1822 (=41/225) | PASS |
| maximumSubgroupOverturnRegression | -0.0333 (threshold 0.05) | PASS |
| minimumSectorSignals | 5 (threshold 5) | PASS |

### Candidate signals

- anchored: 29 signals; 27 resolved (5 supported / 17 overturned / 5 continuation-dependent), 2 unresolved; primaryRate 0.6296.
- V3 baseline: 42 signals; 34 resolved (4 supported / 25 overturned / 5 continuation-dependent), 8 unresolved; primaryRate 0.7353.
- Paired bootstrap: 114 clusters, estimate +0.1057, 2000 replicates.

### Subgroup

- SEC SIC-division (current-SEC SIC snapshot, not point-in-time) with 117/117 estimate issuers mapped plus all 184 after the estimate repair (0 unmapped).
- Powered subgroups: 2. The strongest positive regression is below the 0.05 cap; 8/8 leave-one-sector-out checks pass.
- The sector labels are a proxy and not a point-in-time classification.

## Sensitivity: quote-ready subset from the 2013 quote evidence

- Restricting to the 93 rows that had `entry-quote-evidence-ready` status in the 2013 quote-evidence file gives 78 estimates and refusalRate 0.1613.
- On that subset anchored has 16 signals (all resolved: 2 supported / 10 overturned / 4 continuation), economicMargin +0.0809, paired 52, lower95 -0.0445.
- The subset lower bound is still negative. This is a sensitivity probe, not the registered 2014 gate sample; see `scripts/research/v4-evidence/midcap-400-2014-quote-ready-subset-probe.json`.

## Limitations

- 225 of 400 roster issuers have a settlement quote; this is a partial sample. Quote coverage is not the same thing as an independent sample.
- 370/400 issuers overlap the 2013 sample. This is a temporal replication, not an issuer-independent confirmation.
- Some outcome evidence uses 2013-diagnostic repairs and terminal claims; specific 2014-horizon additions include WGL, Valspar, DLX, UFS, ACI, ASNA, JLL, HFC and RGA. RGA's 2023 capex uses external cash-flow corroboration because the 10-K had no annual XBRL tag.
- No thresholds were changed and no labels were relabeled for this 2014 result.

## Reproduction

```text
npx vite-node --script scripts/research/v4-midcap-2014-entry-replay.mjs
npx vite-node --script scripts/research/v4-midcap-2014-outcome-preview.mjs
npx vite-node --script scripts/research/v4-midcap-2014-anchored-candidate-preview.mjs
npx vite-node --script scripts/research/v4-midcap-2014-stage3-precheck.mjs
npx vite-node --script scripts/research/v4-midcap-2014-anchored-gate-audit.mjs
node scripts/research/v4-midcap-2014-quote-ready-subset-probe.mjs
```

## Disposition

- Option 3 candidate completed its 2014 temporal-replication gate test: all ten registered gates pass on the full 225 quote-matched sample.
- This is not yet an independent sealed confirmation or a production gate decision; promotion should not be described as an independent GO.
