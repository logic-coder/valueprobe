# Findings

## Durable state at 2026-12-20 round 1
- HEAD 140974fa6b464e0cb14628c1979c2fed8f1a0726; worktree was clean at start.
- main dfd585f; main...HEAD rev-list was 2 behind / 160 ahead (main has two commits not in this branch, branch carries research).
- Release manifest: scripts/research/v4-option3-v43-release-manifest.json, sha256 fbeb6984a15fe80d639dae3fa4983d0f70a31f0fdfbebf6a31de59d1b78861b5; manifest contains productionCutoverExecuted=false and status ready-for-operator-cutover.
- Gate: SPY 2013-03-31; estimate +.08550724637681162; lower95 +.0059970014992503096; upper95 +.17210144927536236; 46 clusters; 30 candidate-resolved; 17 overturned / 2 supported / 11 continuation-dependent; 2000/2000 valid replicates; all nine safety gates pass; decision shadow.
- Shadow snapshot 2026-12-13: universe 1119, valued 907, V3-positive 220, candidate signals 138, pointEstimateAllowed among candidate 88. Source public/research/valuation-v4-shadow.json. No forward outcome exists for these signals yet.
- main source state and this branch differ only in tests/scripts research additions for src: git diff --name-status main HEAD -- src tests scripts/lib showed only tests modifications/additions. Docs/research have many branch-only additions.

## Unresolved / risks
- GitHub remote (origin https://github.com/logic-coder/valueprobe.git) could not be reached from this machine on 2026-12-20 (git ls-remote: failed to connect to github.com port 443 after 21066 ms). gh is not installed. No deployment happened yet.
- Application has no user-visible 'signal' feature found by rg in src: only margin-of-safety display. V4.3 exists as research candidate/shadow snapshot, not as a production policy object consumed by the app. Need either locate an external operator channel or implement a minimal production policy surface before claiming a cutover.
- Earlier stated 'online V3 signal policy' is not present as a signal runtime in src. Production policy artifact currently uses POLICY_VERSION='v4' (valuation policy v4, not V4.3 signal threshold). Don't conflate the two.

## Read-only checks done
- `Get-Date` 2026-12-20T11:17:25+08:00; manifest sha256 verified equals recorded.
## Round 1 verification results
- Added scripts/research/v4-option3-v43-release-verify.mjs: verifies manifest digest, 12 artifact hashes, 17 semantic checks; baseline report ok=true, artifactHashesMatched=12, productionCutoverExecuted=false.
- Added tests/unit/v4-option3-v43-release-verify.test.js: 3 tests pass (baseline; tampered artifact; wrong fixed digest).
- Generated scripts/research/v4-option3-v43-release-integrity-2026-12-20.json.
- Current production v3.json (generatedAt 2026-12-13, 1119 entries, 907 valued) + v4.json (2026-12-15, 1119, 907 valued) yield exactly the sealed shadow set: weighed 907, v3-positive 220, candidate 138, candidate point-estimate allowed 88, all 138 overlap with the frozen shadow snapshot. This is a useful recomputation path for a production signal artifact.
- git merge-tree main HEAD reports conflicts in 5 files: docs/GO_ROADMAP_V4.md, docs/INDEPENDENT_REVIEW_PACKAGE.md, package.json, scripts/research/v4-go-readiness.mjs, tests/unit/v4-go-readiness.test.js. Not merged yet.

## Round 1 live cutover outcome (later)
- Local missing production surface was implemented: scripts/signal-policy.mjs, public/data/signals.json, src/api/signals.js, src/pages/SignalsPage.vue, route #/signals, footer link, tests.
- Main moved dfd585f -> 6a21a676c5080dfdb71f93bda27423f4952a9325; remote audit branch release/v4-option3-v43-2026-12-20 at same commit. GitHub Actions pages run 50579948860 success (build+deploy); live signals JSON 200 with policy version v4.3-both-margin-10, 138 rows, 88 point-estimate allowed; live index sha256 equals local verified dist.
- VALUEPROBE_V4_EXCEPTION_SHA updated dfd585f -> 6a21a67 (owner-exact-SHA exception path) before push.
- npm run lint (after mechanical cleanup of 44 existing research scripts), npm run verify, research:check/kernel/cash-path, verify:data --check-lineage, test:e2e:upload passed. Worktree clean after merge before cutover record writes.
- Local gates docs: release integrity verifier still detects productionCutoverExecuted=false in sealed manifest (expected; manifest immutable); new cutover record says true and is authoritative for live state.

## Round 1 phase-2 forward shadow registration
- Ledger: 220 V3-positive baseline rows (138 V4.3 candidate, 82 V3-only), 212 baseline issuer clusters / 131 candidate clusters (7 duplicate A/H candidate pairs, 9 linked candidate groups), 88 candidate point-estimate allowed.
- Ledger hash 93c1ca9afbb3d6e53b50f65386ecc81184a1cacc12f03c43725af358d184cc29; registeredAt 2026-12-20T04:54:29.232Z; registration v4.3-forward-shadow-2026-12-15-v1.
- Protocol freezes the same gate thresholds and bootstrap as the 2013Q1 gate; formal read only after 2036-12-15 and ten consecutive post-entry fiscal years; 2027/2029/2031 interim descriptive only. Current publish latestPeriod 2026-11-01 < entry 2026-12-15, candidate annual data end 2026-09; 220 awaiting, 0 resolved.
- Open before first outcome read: SEC SIC sector labels (not in production artifact; existing maps cover only 40/138 candidates), CIK linkage (no CIK in production artifacts). Do not choose labels from outcomes.
## Round 2 supplemental 2013 MidCap re-read (non-blind)
- New to the V4.3 9-sample synthesis; 0/128 CIK overlap with 2013Q1 gate-pass SPY; 117/128 CIK overlap with other prior samples. Honest label: retrospective supplemental-fail, not pre-registered untouched confirmation.
- Counts: 128 entry rows, 100 v3 estimates, 17 v3 positives, 14 v4.3 candidate signals (10 point estimate allowed). Primary frozen classifications: candidate resolved8 (over4 sup1 cont3 insuff6), baseline resolved10 (over5 sup1 cont4 insuff7); estimate0, lower95 -.133333, upper95 .133333, 10 clusters, 2000 valid; failed gates unresolvedShare .428571, economicMargin0, subgroup .0556, minSector, minPaired10.
- Diagnostic overlay applied to both arms (sensitivity): 14/14 and17/17 resolved; estimate .0294118, lower95 -.0546218, upper95 .126697, 17 clusters; only minPaired17<20 and primary CI fail.
- Reviewer approved independently; caught undercounted supported/missed opportunity from using only preview signal rows; fixed by full 100-row outcomeCoverage: primary supported2 (MDP,THG) both miss THG; sensitivity supported5 (MDP,THG,CNL,DST,XLS), both miss THG; observed0 stays pass. Recheck confirmed.
- Tests: tests/unit/midcap-2013-v43-supplemental.test.js 3 pass; lint targeted pass.
## Round 2 power/robustness (phase4)
- Gate bootstrap SD .0511 at 46 clusters; normal-approx power at the observed effect .085507 = 51.1%. Need ~102 independent signal-bearing clusters for 80% power and ~141 for 90%; effect .127 needed at 46 for 80%. Scenarios: pooled .0513 ->26.1% power; MidCap-repaired .0294 ->14.2%.
- Leave-one-sample-out naive inverse-variance z range 2.66-3.38; 9/9 point positive but only 2/9 lower95>0. Naive pooled z3.15 is optimistic; descriptive only.
## Round 2 monitoring (phase5)
- v4-option3-v43-monitor.mjs checks rule integrity, 138 counts, all margins, V3-subset, publish status, coverage>=90% baseline (907 -> >=816.3), refusal<=.25, warning baseline exactly equal, cutover match. Current status green, no failed checks.
- Policy defines hard rollback triggers (rule failure, coverage below 90%, refusal >.25, mature outcome gate fail) and review alerts for warning/count drift. Does not alter thresholds. Status/policy JSON and 2 tests pass.
## Round 2 data/repro hardening (phase6)
- Consolidated v4-option3-v43-evidence-audit.mjs runs all validators: sealed manifest (12 hashes, semantic), signal rebuild, forward ledger, forward status file, monitor status file green, live cutover record true. ok=true.
- Distinct sealed manifest pre-cutover false vs live cutover record true. Added npm script research:v4:v43-audit and test. Source/report reproducibility chain is now one command plus npm test; verified by new 1-test audit.
## Round 2 structural diagnosis (phase7)
- Gate sample: kept32 (resolved30,17 over .5667), excluded17 (resolved16,13 over .8125), baseline49 (resolved46,30 over .6522). Difference +.08551 entirely selection (V4.3 changes no forecast). Excluded: 10 v3-margin-only (7 over,3 cont), 7 anchor-margin-only (6 over,1 unresolved). All17 excluded were pointEstimateAllowed true. Follow-up hypotheses only: reliability curve, anchor exclusion mechanism, dispersion, continuation overlap.

## 2026-12-21 V4.4 basis/identity round 1
- Tencent kline response data[symbol].qt[symbol] length 73: qt[45]=cap in 1e8 USD, qt[62]=shares, qt[3]=price, qt[30]=quote time. For all 1018 US, cap/price matches shares within 3.4e-5 rel; price matches candle 1018, date matches only 1016 (TECH 12-01, AES 12-02 vs qt 12-18). Guard returns NaN unless all match.
- Stage produced 84 V4.4 signals vs 26 but gate blocked. 82 share basis needs verification: 30 near forward known split factor, 7 near reciprocal, 45 neither; several huge ratios (CYTK 1159.9, NTNX 932.9, TEM 1147.5, WMG 492064, LOAR 977.0) suggest EDGAR shares reported in thousands not normalized. Do not loosen V4.4.
- Recovered cnsfails201306a.zip SHA bced5f9c… verified. Official archive gives CMCSA 40.15 (WIKI 40.165), BK 30.06, PRU 68.97; SLM/BHI no same-day ordinary row.
- Cross-cohort flagged 34 rows (outside already corrected 2013Q1): 17 wrong-security candidates, 17 alias candidates. 12 wrong have same-day right-security archive quote. Exposure: 8 wrong rows are v3-positive; 5 also V4.3 candidate signals (PFH 2012Q3/2013/2014, PRH 2016Q1, WTW 2016Q1), all currently insufficient-evidence. WTW uses Weight Watchers 15.16 with Willis lead (cik1140536); correct ticker WLTW (WIKI 128.02). Five missing archive prices resolved by WIKI: BK 43.91, BRCM 55.08, PRU 79.25, WLTW 128.02, HLX 3.28.

- 2026-12-21 cover-share evidence: latest dei:EntityCommonStockSharesOutstanding with filed within450d fills share-basis gap; prefer it only when quote/marketcap ratio 0.8–1.25, else fall back to annual share count (e.g. multi-class NYSE:EDU). `shareBasisShares(pack,day,price,marketCap)` implements this. Final installed batch 6778f4bb: 887 valued, 232 refused (+14 vs prior), 85 signals (+59/−0), unit_unverified 9 (was773), SHARE_BASIS_UNVERIFIED 57 (was983), UNIT_UNRECONCILED 44, partial62. 41 of 82 first-round reviews remain. Do not equate 26→85 with model improvement; 101 quote dates refreshed to12-21 too. `publish.blocked=[]`; tests1061 pass.

- Identity-corrected V4.3 sensitivity (same-CIK only): 11 price/ticker fixes. After correction only 2015-mdy-v2 diff .0288 (lower-.0406), spy-2015 .0158(lower-.0511); positive 9/9 but lower>0 only spy2014 .0143 & spy2013q1 .0060. Pooled naive z3.14. HOS→HLX is newly resolved overturned. Not a new gate. AVGO→BRCM / BKR→BHI / MATX→ALEX still require right-CIK facts/replay.

- Correct-CIK replay: CIKs 1054374 (BRCM),1441634(Avago),808362(BHI),1545654(ALEX). BRCM 2012Q3 v3 51.96/v4 44.86 price32.38 -> candidate, unresolved (partial obs). BHI 46.39/27.73 price43.15 -> v3-positive baseline outcome overturned. 2014 BRCM 49.92/48.53 price34.84 candidate unresolved. 2015 and2015Q1 Avago25.91/18.21 and BRCM28.75/21.78 below price, no candidate. ALEX refused UNSTABLE_BASE_REGIME. Final corrected synthesis z3.21, 9/9 positive only2 lower>0.

- V4.4 forward ledger binds current snapshot 6778f4bb; candidate85 all pointEstimateAllowed/comparable; 6 linked issuer groups, no duplicate candidates. registeredAt id v4.4-forward-shadow-2026-12-21-v1. Status pre-registered-awaiting-outcomes; no outcomes before2026-12-03 latestPeriod vs entry2026-12-21. Prospective, not untouched historical.

- Cohort screen: MidCap2016 (not in nine) has only11 V4.4 candidates:2 continuation-dependent,9 unresolved; resolved2<7, unresolved.818>.25 -> cannot serve as mature V4.4 check yet. Not truly untouched, previously V4.1 prereg preview.

## 2026-12-22 final findings
- SPY 2011-09-30 pre-registered V4.4 one-shot: candidate26/resolved24, V3 rate19/51=37.25%, candidate8/24=33.33%, estimate+3.92pp, lower95−8.47pp; missed-opportunity gate +37.5pp; only failed safety gate. `decision=retain-v3`, not a confirmation. See `docs/V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md`.
- main fast-forward to8b442ca. Production signals paused via documented fallback after owner approval: 0 current/85 lastQualified; manifest hash and publish batch33d2ab64 updated while generatedAt2026-12-21 and partial62 kept; v4 values unchanged. No push.
- SPY2011 exploratory post-hoc (not confirmatory): V4.4 adds no signals; removes34/60 V3-pos (11O,6S,10C,7U), captures4/16 supported, misses12 and extra misses6 => missed gate+37.5pp. Candidate exclusions34:18 point/comparability+1 historical+15 margin. Flags LUV/HOG extreme v4 per-share cash values; unresolved candidates MS/PRU. See `docs/V4_V44_SPY2011_EXPLORATORY_DIAGNOSTICS_2026-12-22.md`.

## 2026-12-22 refusal first-principles findings (round 1, provisional)
- The 231 refusal reasons are not mutually exclusive: `NO_GROWTH` (125) never appears alone. It accompanies 65 NON_POSITIVE_EPS, 42 NO_EPS, 14 UNIT_UNRECONCILED, 4 BASE_QUALITY_INSUFFICIENT. A mutually exclusive partition is unit 43 / no usable positive base 140 / CASH_UNRECONCILED 45 / INDUSTRY_MODEL_PENDING 3.
- `NO_EPS` 48 is two different states: 11 snapshots have no annual EPS at all; 37 have annual EPS but the recency-weighted normalized base is not positive, so policyValue falls into its `earningsSide === null` branch and labels it NO_EPS. The label/meaning of those 37 needs first-principles correction; no extraction gap for them.
- Unit group 43 = 40 `unit_unreconciled` source flags + 3 per-share/quote currency mismatches. Counterfactual (clear flag, do not alter values) yields 15 would be valued and 14 become other refusals, 7 stay unit-refused (need FX conversion). Of the 15 only 5 would be comparable / pointEstimateAllowed; 10 would be scenario or non-comparable.
- `CASH_UNRECONCILED` 45 have a positive earnings base but earnings value vs cash value differ more than ~3x. This is model disagreement, not missing business earnings. CASH group: TTM positive 38/45; normalized EPS positive 42/45; 3-year positive FCF 44/45. It is the actionable model-evidence class.
- Among 140 no-base: 68 NON_POSITIVE_EPS (60/68 have 0 positive annual EPS in last five), 13 UNSTABLE_BASE_REGIME (normalized positive but latest TTM negative and regime uncertain), 11 BASE_QUALITY_INSUFFICIENT (10/11 TTM positive), 48 NO_EPS (as above). Many have positive FCF.
- Need produce reproducible ledger and explanation; no policy threshold change yet.

### Final refusal round result
- Root-cause ledger `scripts/research/v4-refused-root-cause-2026-12-22.json` reproducible via `npx vite-node ... --check`; report `docs/V4_REFUSAL_FIRST_PRINCIPLES_2026-12-22.md`.
- Final v4: 888 valued / 231 refused, reasons NO_EPS 11, NON_POSITIVE_EPS 68, NON_POSITIVE_BASE 37, NO_GROWTH 125, CASH_UNRECONCILED 45, UNIT_UNRECONCILED 43, UNSTABLE_BASE_REGIME 13, BASE_QUALITY_INSUFFICIENT 11, INDUSTRY_MODEL_PENDING 3. v4 sha 26fc525d…; batch d75a8092…; publish status rebuilt; signals paused 0 current / 85 retained.
- Do not install SBC-adjusted cash now: high benefit but broad (390/687 values >10% change; 3 reversals). Next best data repairs: 11 missing annual EPS + 43 unit/share-basis. Do not loosen thresholds.

## EPS recovery round findings
- `src/data/providers/edgar-xbrl.js` alternate continuing-operations EPS tags (guarded) and `scripts/lib/sec-filing-fallback.mjs` statement parser fixes (`operations`, common-stock member, Basic/Diluted labels, mergeFilingEps) recover 8 of 11 NO_EPS names. 7 missing? counts: recovered ABNB,HSY,KKR,MGY,PJT,RYAN,TS,UHAL; 6 become valued, PJT/RYAN cash-conflict; remaining WMG BEPC MPLX.
- 10 newly valued: ABNB,HAL,HSY,HXL,KKR,MGY,OSK,STAG,TS,UHAL. New point estimates: HAL,HSY,HXL,OSK,STAG; FCX scenario→comparable. Eight values changed: CHDN 69.7→66, EXC 23.18→32.01, MNST 22.53→14.79, REG 4.27→3.99, VRSN 136.53→179.4, FCX 8.83→12.15, KIM 4.27→6.33, WPC 11.52→21.55.
- Reasons now: NO_EPS 3, NON_POSITIVE_EPS 67, NON_POSITIVE_BASE 37, NO_GROWTH 116, CASH_UNRECONCILED 44, UNIT_UNRECONCILED 43, UNSTABLE 13, BASE_QUALITY 11, INDUSTRY 3. Signals paused 0/85; retained rows unchanged; v3Positive 224; v4 sha dac0d421…; batch 6a307cda….

## Unit verification result (2026-12-22)
- 43 UNIT_UNRECONCILED: 40 share-basis failures (26 annual-weighted-average, 14 latest-DEI-cover; 10 ratios <0.8, 30 >1.25), 7 perShare/quote currency mismatches (TCOM AMX BCH IX PKX SBS WF); only TCOM/AMX/IX pass the share basis and still need an explicit FX conversion. BCH/PKX/SBS/WF overlap both.
- Clearly flagged flag-clear counterfactual: 15 would value, 5 point; 21 other refusals; 7 currency would remain unit. Ratio hints for BCH(.005~1/200), PKX4, SBS5.04, WF.333 consistent with ADR factors but not installed absent 20-F source. No thresholds changed; no unit flags cleared.

## Quality pass findings
- Professional reference: Morningstar uncertainty/scenario, CFA sensitivity, Damodaran uncertainty-based margin. Product already models comparability; highest-value fixes were contradictions: dates, LOAR common-unit vs common-share EPS, display currency, English leaks, mobile missing sort. Evidence in docs/evidence/v4-quality-2026-12-22.
- LOAR is not a unit error: 2023 net loss per common unit $22,620.18 with 204 common units, not comparable with 2024/25 common-share EPS $0.24/$0.75. Remove only 2023 from EPS/history; base 0.24→0.495, value 3.03→6.26, remains non-comparable.

## 2026-12-24 independent-review repair findings
- `v3-current` changed in 45 entries: 33 values due to candidate snapshot `reporting_currency` writes; historical comparator must be restored by isolating these new fields from v3 rather than rewriting baseline.
- HK snapshot amounts are provider-normalized CNY then converted by snapshot to HKD (fundamentals_currency=CNY, fx_to_quote=1.1688). Candidate set valuation=reporting but left amounts HKD; currency consistency requires valuation in the actual standardized amount currency.
- Candidate `_standardizedAnnual` is non-enumerable and lost by structuredClone; `publishedValue` still accepts legacy pair. Repair: remove hidden fields, require explicit bundle, migrate all call sites.

### Final independent-review repair findings
- `_standardizedAnnual`/`_unitContext` hidden fields and legacy pair shape were the root of W4 recurrence; strict bundle + source removal closes it.
- Reporting currency is not valuation currency unless the amounts are converted; final v4 uses `valuationCurrency` = unitBasis.perShareCurrency; report differs from valuation on 40 valued entries.
- Candidate evidence fields (reporting_currency) collided with v3 historical input; using separate statement_currency keeps v3 byte-identical to d499203.
- Evidence quality remains partial for disclosure only: 32/45 HK entries have excerpt+locator, 13 are screened-claim; 875 non-HK are metadata-only. Do not call all 45 audit-grade.
