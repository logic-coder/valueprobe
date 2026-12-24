# Progress log

## 2026-12-20 — round 1
- Goal becomes active: goal-10b21e57-5392-4d9f-ad11-02d3b7f16d76, phase active, round 1/256.
- Read release checklist, release manifest, full deployment decision, candidate and SPY 2013Q1 decision, protocol, preregistration and scorer.
- Baseline: HEAD 140974f clean; manifest sha256 matches; main is 2 ahead / branch 160 ahead at merge-base 22b7934.
- Remote check failed: github.com:443 connection timed out; gh absent.
- Production source search: no signal-policy runtime; policy-delivery plugin only serves official v4 intrinsic values. V4.3 is a research signal candidate.
- Created root planning memory: task_plan.md, findings.md, progress.md.
- Next: build local release verifier and cutover preflight; investigate whether current branch/main can merge without conflicts; decide whether a minimal signal release surface is needed and possible.- Added release verifier + 3 unit tests; all pass. Generated release integrity record. Confirmed all 138 candidate rows can be recomputed from production v3/v4 artifacts. Merge-tree reports 5 conflict files (see findings).

## Round 1 cutover completion
- Released V4.3 signal policy runtime (deterministic artifact + UI + V3 rollback drill) and merged main after resolving 5 conflicts with branch supersets.
- Fixed 44 existing research scripts lint defects so the Pages workflow could pass; verified full chain and deployed commit 6a21a67 to main via GitHub.
- Observed Pages workflow 50579948860 success and live signals.json 138/88; cutover record written. Phase 0 + 1 complete. Next phase 2.

- Phase 2: wrote forward-shadow ledger/protocol/status and 5 unit tests; full identity-cluster counts and maturity date frozen; tests pass; awaiting outcomes. Next phase 3.
- Round 2: attempted 2013 MidCap V4.3 supplemental re-read: 14 signals, primary fails (estimate0, lower95-.1333), overlay sensitivity also fails (lower95-.0546, minPaired17). Independent subagent review approved after fixing outcomeCoverage missed-opportunity counts. No fresh untouched cohort yet.

- Round 2 phase4: wrote power/robustness report; gate power 51.1%, planning target 102/141 clusters; tests pass. No new gate introduced. Next phase5.
- Round 2 phase5: active monitor green, explicit rollback/review policy written and tested. Next phase6.
- Round 2 phase6: consolidated evidence audit ok=true; added regression test and doc; complete. Next phase7 structural diagnosis.
- Round 2 phase7: structural diagnosis and 4 falsifiable hypotheses written/tested; no new threshold. Phase3 still incomplete (supplemental fail, no fresh untouched confirmation).
- 2026-12-21: fetched origin/main (8 new commits, d5b2f58..34b27ab), merged cleanly at ce58de50, post-merge verify passed after adapting historical V4.3 monitor to baseline archive. New active policy V4.4/26 signals, 901 valued, 773 unit_unverified; identity errata provisional. Local obsolete branch cleanup pending. See docs/V4_REMOTE_MERGE_REVIEW_2026-12-21.md.

## 2026-12-21 V4.4 basis-evidence goal, round 1
- New branch research/v44-basis-validation from 07486c1; public data untouched.
- Added guarded Tencent kline qt[45] marketCap parse + 1 test (1058 unit tests pass). Audit: 1018 US listings fetched; 1016 pass same-date/price/share consistency; 2 date mismatches excluded.
- Staged full refresh (tmp-v44-basis-us): valued 901→864, refused 218→255, V4.4 signals 26→84, unit_unverified 773→22; status blocked because refused +37 > allowed 23. 82 share-basis review errors explain the downgrade. No install.
- Re-downloaded 10 settlement archives, all hashes match; 2013-06-03 archive now hash-verified; 10 other flag rows are confirmed wrong, 12 have official same-day replacement quotes; WTW 2016Q1 is a wrongly priced V4.3 signal.

- 2026-12-21 follow-up rounds: used latest SEC dei cover share counts (with annual fallback for multi-class cover) and quote-source preference; stage2/4 passed gate and installed batch 6778f4bb (887 valued, 232 refused, 85 signals, partial62). 41 of first-round 82 share-basis reviews resolved, 41 remain fail-closed; 9 valued unit_unverified. Tests updated to new snapshot; 1061 pass. See docs/V4_V44_BASIS_EVIDENCE_ROUND2_2026-12-21.md.
- 2026-12-21 identity same-CIK partial replay: applied 11 price/ticker corrections where CIK already right; generated corrected synthesis sensitivity. 2015-mdy-v2 diff .0422→.0288 (lower−.0406) because HOS→HLX adds resolved overturned candidate; spy-2015 .0043→.0158; spy-2014 signals44→43, spy-2013 27→26, spy-2016q1 39→37, 2013q1 32→31. Still 9/9 positive, only2/9 lower>0; all 7 others include zero. AVGO/BKR/MATX need CIK/facts replay.
- 2026-12-21 identity missing-CIK replay: downloaded 4 correct-CIK SEC companyfacts (compressed bundle); replayed BRCM/BHI/Avago held twice, ALEX; added corrected labels/valuations to corrected synthesis. New: spy-2012q3 cand42→43 diff .0122→.0220, baselineResolved53→54; spy-2014 cand returns44 (PFH removed, BRCM added unresolved); 2015/2015q1 no candidate impact; 2015-mdy-v2 still64/47 diff.0288. Pooled z3.21, 9/9 positive, only2 lower>0. ALEX v3 refused UNSTABLE_BASE_REGIME.
- 2026-12-21 V4.4 forward shadow: wrote ledger (220 baseline,212 clusters;85 candidates,85 clusters;135 v3-only) + protocol (same primary/gates, entryAt2026-12-21, formal after2036-12-21) + test. It is prospective/unseen-outcome, NOT the missing untouched historical cohort.
- 2026-12-21 cohort screen: MidCap2016 V4.4 candidate 11 (2 continuation-dependent,9 unresolved) -> resolved2<7 and unresolved .818>.25, not testable; other existing cohorts previously used. No mature untouched cohort found. Screen saved scripts/research/v4-option3-v44-cohort-feasibility-2026-12-21.json.
- 2026-12-21 candidate discovery: pre-2012 SPY N-30D 2011-09-30 found untouched by local naming search. Parsed 500 holdings, total $80,792,014,610 reconciles; SHA saved; 2011-11-30 fails archive present (5832 rows). Candidate screen only, not yet pre-registered/scored.
- SPY2011 candidate next step: identity leads 239/500 matched; settlement quotes 233/500; audit 227 verified-common,2 wrong,4 review,6 qnf,261 unmatched. Facts/entry/outcome not built.

## 2026-12-22 — final round: V4.4 untouched SPY 2011 and close-out
- SPY 2011-09-30 pre-registered before outcome (commit 45a62c4); entry 233 quotes → 192 V3 estimates → 26 V4.4 candidates. Outcome classification 166/192 resolved; one-shot V4.4 candidate8/24 overturned vs V3 19/51; estimate+3.92pp, lower95−8.47pp; missed-opportunity regression37.5pp -> decision retain-v3; no thresholds changed. Merged to main at 8b442ca.
- After owner-approved priorities: applied reversible pause to production signals (0 current,85 lastQualified), refreshed manifest signal SHA/publish batch (partial62 preserved), updated tests to be state-aware, and recorded result docs. No push.
- 2026-12-22 post hoc exploratory diagnostics (not confirmatory): V4.4 adds 0 signals, removes 34/60 V3-positive (11 overturned,6 supported,10 continuation,7 unresolved); 16 supported -> captures4, misses12 (6 additional misses vs V3), missed gate +37.5pp. Exclusions: 18 V4 point/comparability,1 historical,15 margin. Flags: LUV/HOG extreme v4 cash-per-share values; unresolved candidates MS/PRU. See `docs/V4_V44_SPY2011_EXPLORATORY_DIAGNOSTICS_2026-12-22.md`.

## 2026-12-22 — refusal first-principles, round 1
- Goal `goal-6f162da1-269f-493c-bf58-af433a3af7aa` active. Repo clean at f05abb9. v4 generatedAt 2026-12-22: 1119 universe, 888 valued, 231 refused. Reason counts re-read from artifact.
- Read `src/lib/policy.js`, `src/lib/valuationBase.js`, `src/lib/valuationV4.js`, `src/lib/unreconciledUnits.js`, `src/lib/stockRecord.js`, `src/lib/policy-artifact.mjs`, relevant docs. Built a reproducible combinatorial view: reasons overlap, NO_GROWTH entirely derivative of base/unit gates. Provisional exclusive partition 43/140/45/3.
- Read raw snapshots for representative names; temporary vite-node probes in scripts/research/tmp-unit-*.mjs (to remove before commit). Found unit counterfactual (15 would become valued; 5 pointEstimateAllowed; 14 still refused economically; 7 still FX). Found 37/48 NO_EPS carry annual EPS but have no positive normalized base, exposing wrong label. Need verify with permanent script.

## 2026-12-22 — refusal round 1 close-out
- Implemented `NON_POSITIVE_BASE` for 37 rows; all values/bands/margins unchanged. Regenerated v4/v3-current/manifest/publish/signals; added label-correction record. Added 2 unit test files and root-cause ledger/report; updated governance hash test to use new after-state record.
- Verified: npm run verify exit 0 (114 files / 1087 tests; real 17; signals:check; data gate; smoke); verify:data --check-lineage all passed; Playwright 126 passed / 3 skipped. Goal objective achieved.

## 2026-12-22 — annual EPS recovery round
- Implemented guarded continuing-operations EPS fallback; fixed 10-K fallback parser and added mergeFilingEps; installed 25 refreshed snapshots; regenerated artifacts. Coverage 888→898; refused 231→221; point allowed 638→644. Full verify exit0 (114 files/1090 tests, real17, smoke), verify:data --check-lineage passed, Playwright 126 passed/3 skipped.
- Still active: remaining 3 EPS gaps + 43 unit items. Docs update pending commit.

## 2026-12-22 — unit verification round
- Read-only staging of 43 unit refusals: 40 still share-basis fail, 3 only currency (TCOM/AMX/IX); 7 currency total. Created `v4-unit-refusal-audit-2026-12-22.json`, doc, and 3 tests. No live data change. Goal phase complete (revision 2).

## 2026-12-22 — professional-quality polish
- Fixed date, LOAR basis, chart display currency, mobile sort, English example/punctuation, currency select width; removed 4 dead ECharts files/test/dependency. New e2e tests (4) pass. Full verify and lineage pass; Playwright 130/3 skipped; npm audit --omit=dev 0. Goal complete.

## 2026-12-24 — independent-review repair start
- Read candidate diff and review findings; planning repair for all five findings. No code changes yet.

## 2026-12-24 — independent-review repair complete
- W4 hidden state removed; public valuation entries require prepared bundle; all research callers migrated.
- W1 evaluateV4 uses runValuation value/band for gates and cash cross-check.
- W3 valuation now actual standardized per-share currency; 43 valued HK conversions CNY→HKD (fx 1.1688) recorded; all user copy updated; evidence tiers/locators recorded (32/45 text-located, 13 screened claims disclosed, not used for valuation currency).
- v3-current restored byte-identical to d499203 after moving statement evidence to statement_currency; verify pins digest.
- Final artifact: 918 valued / 201 refused / 190 comparable / 187 margin; 35 value changes vs reviewed candidate, no eligibility-change.
- Validation: npm run verify exit0 (123 files / 1140 tests, test:real17); npm run test:e2e 133 passed / 3 skipped. No push/deploy.
