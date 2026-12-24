# V4.3 follow-up long-term plan

## 2026-12-22 final status — successor goal complete
- Goal `goal-1c0a766a-1ebd-45c7-8ea1-910bef13b6be` is complete: V4.4 thresholds unchanged; quote/share-basis and cross-cohort identity repairs landed; the untouched SPY 2011-09-30 cohort was pre-registered pre-outcome and scored once (V4.4 not confirmed: estimate +3.92pp, lower95 −8.47pp, missed-opportunity gate +37.5pp fail; decision `retain-v3`).
- `main` fast-forwarded `34b27ab` → `8b442ca` (16 commits). After owner approval, `public/data/signals.json` is reversibly paused: 0 current, 85 lastQualified; manifest hash updated and publish batch `33d2ab64…` (previous `6778f4bb…`) remains partial with 62 kept entries. No push.
- See `docs/V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md`, `docs/V4_V44_UNTOUCHED_COHORT_SCREEN_2026-12-21.md`.

## 2026-12-21 successor goal — V4.4 evidence repair (active)
- Goal `goal-1c0a766a-1ebd-45c7-8ea1-910bef13b6be`: 不动 V4.4 阈值，先修复行情/股本科比证据和跨样本身份，再以真正未触碰的 cohort 做预注册 V4.4 检验。**Complete (round 17).**
- Branch `research/v44-basis-validation` from `07486c11`. Do not install a blocked snapshot: current public data remains the 2026-12-21 partial batch (26 signals).
- Round 1 completed: Tencent qt[45] market-cap evidence parser + tests; staged 1119 outcome run blocked only by refused +37 > allowed 23; 1018-row field audit. Recovered all 10 settlement archives (2013-06 archive hash confirmed); cross-cohort identity candidates and archive recheck JSON. See docs/V4_V44_BASIS_EVIDENCE_ROUND1_2026-12-21.md.
- Next: resolve 82 share-basis review cases (unit normalization, split/ADR evidence) → rerun and pass gate → replay identity corrections → find truly untouched cohort and pre-register V4.4.

**Objective (goal-10b21e57-5392-4d9f-ad11-02d3b7f16d76):** execute follow-up priorities 1 -> 2 -> 3, then 4-6, 7 from the completed V4.3 research goal.
**Started:** 2026-12-20 (round 1/256). **Last updated:** 2026-12-20 round 2 after 2013 MidCap supplemental re-read.
**Authoritative HEAD at start:** 140974fa6b464e0cb14628c1979c2fed8f1a0726 (branch fix/v4-review-corrections-r2).

## Non-negotiable guardrails
- Candidate anchoredCoverageV4.3-bothMargin10 is frozen; do not change thresholds, cohorts, denominators, or re-score closed cohorts.
- A gate pass is marginal (lower95 +0.0060, 30 candidate-resolved signals); never call it broad confirmation or external human sign-off.
- Do not set productionCutoverExecuted=true until a real deployment is observed. Local commits and local build/smoke checks are not a live deployment.
- Separate research observation from production state; record failures and limitations verbatim.

## Phases and exit evidence
| Phase | Objective / exit condition | Status |
| --- | --- | --- |
| 0 | Baseline audit: verify release manifest hashes, branch/remote state, actual production surface | complete |
| 1 | Production cutover + rollback drill: deployment commit, post-deploy smoke, verified V3 rollback path. If no deploy channel/signal runtime exists, record the blocking fact, build the missing release surface, and do not mislabel it as deployed | complete — main 6a21a67; Pages run 50579948860 success; live signals.json 138; V3 rollback drill pass |
| 2 | Forward shadow validation: versioned ledger of the 138 snapshot signals, pre-registered outcome maturity/evaluation route, repeatable status report; no tuning after outcomes | complete — ledger 220 union (138 candidate), 212/131 issuer clusters, protocol frozen; status awaiting 220, 0 resolved |
| 3 | Second independent confirmation: pre-register a genuinely untouched issuer-disjoint cohort before outcome read, one-shot score against frozen gates, independent-read-only review; external human sign-off remains separate | in_progress — 2013 MidCap supplemental re-read fails; not untouched/pre-registered; fresh cohort still needed |
| 4 | Statistical power and robustness: preregistered sensitivity/power analysis, overlap-aware evidence summary, honest power statement | complete — gate power ~51%; ~102 clusters for 80% / 141 for 90% planning; LOO naive z 2.66–3.38; no new gate |
| 5 | Monitoring and drift: versioned monitors for coverage/refusal/unresolved/sector/outcome and explicit escalation/rollback triggers | complete — green on cutover snapshot; hard rollback + review alert rules in monitor policy |
| 6 | Data and reproducibility hardening: release verifier, fixture tests, immutable manifest checks, re-runnable outcome/evidence checks | complete — consolidated V4.3 evidence audit ok:true; 12 sealed hashes, rebuild, forward-ledger, monitor and cutover all pass |
| 7 | Structural model improvement: diagnostic decomposition of the +.0855 effect and falsifiable follow-up proposals, without mining a new threshold | complete — all gain is margin selection; 13/16 excluded resolved overturned; 4 falsifiable hypotheses, no new threshold |
| 8 | Consolidation: full evidence pack, rerun gates, update goal completion only when defensible | pending |

## Round log pointer
- progress.md: chronological work, commands, test results.
- findings.md: durable facts, constraints, dead ends.
- Current round target: phase 0-2 complete; phase 3 returned only a supplemental fail; phase 7 complete; phase 3 remains open pending a genuinely untouched cohort + external human sign-off.
- Phase 1 evidence: scripts/research/v4-option3-v43-cutover-record.json (productionCutoverExecuted true), docs/GO_OPTION3_V43_SIGNAL_CUTOVER_2026-12-20.md.
- Phase 2 evidence: docs/GO_OPTION3_V43_FORWARD_SHADOW_2026-12-20.md, scripts/research/v4-option3-v43-forward-shadow-{ledger-2026-12-15,protocol,status-2026-12-20}.json; npm run research:v4:v43-forward-check.
- Phase 3 supplemental evidence: docs/GO_OPTION3_MIDCAP_2013_V43_SUPPLEMENTAL_2026-12-20.md, scripts/research/v4-option3-midcap-2013-v43-{preregistration,score,decision,independent-review}.json. NOT a fresh pre-registered confirmation; reviewer approved corrected fail. Need truly untouched cohort + external human.
- Phase 4 evidence: docs/GO_OPTION3_V43_POWER_ROBUSTNESS_2026-12-20.md; scripts/research/v4-option3-v43-power-robustness.{mjs,json}; tests/unit/v43-power-robustness.test.js.

- Round 2–9 (2026-12-21): installed basis repair batch6778f4bb, 887 valued / 232 refused / 85 V4.4 signals. 41 remaining share-basis reviews. Next: identity archive replay (WTW etc.) and untouched cohort pre-registration; do not mark goal complete.
- Rounds 10–17 (2026-12-21/22): identity-corrected synthesis, V4.4 forward-shadow registration, SPY 2011 untouched candidate→pre-registration→single negative read, merge to main, reversible pause of production signals. Goal complete.
- Post-result exploratory diagnostics complete (not confirmatory): see `docs/V4_V44_SPY2011_EXPLORATORY_DIAGNOSTICS_2026-12-22.md`; no thresholds/primary changed.

## 2026-12-22 new goal — 231 refused 的第一性原理研究
- Goal `goal-6f162da1-269f-493c-bf58-af433a3af7aa`; round 1/256. Objective: research the most fundamental cause of the 231 refused and choose the best solution. Production state at start: `main` f05abb9, v4 1119 / 888 valued / 231 refused.
- Work in phases: (1) audit the real decision tree and mutually exclusive root causes; (2) distinguish evidence defects, economic losses, and model disagreement; (3) compare remedies and implement only the defensible correction; (4) recreate artifacts/lineage and run gates; (5) report and close the goal only when the whole answer is verified.
- Guardrail: do not lower policy thresholds just to raise coverage; signal screening stays paused after the failed SPY 2011 confirmation.

### Round 1 conclusion — done
- Root-cause ledger + report committed in the same round; `NO_EPS` semantic split to `NON_POSITIVE_BASE` (37 rows) applied without value changes.
- Evidence: 231 = 140 no usable positive base / 45 cash conflict / 43 unit / 3 industry. NO_GROWTH never standalone (0/125). Counterfactual unit: 15 would value (5 point). SBC cash probe: 16 cleared among 43 same-period matched, 27 still refused, 2 untested; full probe changes 390 values by >10%, loses 3, so not installed.
- Verification: verify chain passes (114 unit files / 1087 tests; real 17; signals:check; data gate all passed; smoke), `verify:data --check-lineage` passed, Playwright 126 passed / 3 skipped. Goal can be marked complete.

### 2026-12-22 — EPS evidence round progress
- Installed annual EPS recovery: coverage 888/231 -> 898/221, pointEstimateAllowed 638->644; 25 snapshots changed; 10 new valued; 8 headline values changed; 2 skipped (ORKA,EDU); 3 still NO_EPS (WMG,BEPC,MPLX). Full verify and lineage passed; Playwright 126/3 skipped.
- Next: verify 43 unit candidates; do not relax thresholds; SBC shadow probe still not installed.

### Node: EPS recovery + unit audit complete
- EPS recovery committed bd5f29a: 898 valued / 221 refused.
- Unit audit (43 = 40 share-basis failures + 7 currency, 3 currency-only) recorded in `scripts/research/v4-unit-refusal-audit-2026-12-22.json` and `docs/V4_UNIT_REFUSAL_AUDIT_2026-12-22.md`; no flag cleared. Goal `goal-66153486-1768-4302-95c2-441940db2582` phase complete.

### 2026-12-22 quality pass
- Goal `goal-0145d1f2-beb2-423b-823c-188d43369983`: professional-quality review with real references, rendered after screenshots, e2e. Fixed stale signal date, LOAR pre-IPO EPS comparability (value 3.03→6.26, non-comparable), display-currency chart labels/values, mobile signals sort, English examples/punctuation/labels, mobile currency width, removed dead ECharts path + dependency.
- Verified: npm run verify pass (114 unit files/1089 tests; real 17; signals check; data gate; smoke); verify:data --check-lineage pass; Playwright 130 passed/3 skipped; npm audit --omit=dev 0.

## 2026-12-24 — independent-review repair (W4/W1/W3/v3 gate)

Goal: fix all five findings from the read-only candidate review, without push or deployment.
- Reviewed candidate: `08de3d5`; baseline: `d499203`. Worktree was clean at start.
- Blocking findings: W4 hidden state bypass; W3 valuation currency not the currency of discounted amounts; v3 comparator changed in 33 values; W1 still two computations; missing reverse e2e.
- Exit condition: bundle-only public valuation entry, one V4 pricing path, cash-flow-currency basis with real conversion chain, v3-current bytes restored, full verify/e2e and rebuilt artifacts.
- Guardrails: no threshold tuning; no push/deploy; keep signals paused, rows 0, retained 39; keep public claim research-preview.

### 2026-12-24 independent-review repair — complete
- Final candidate: policyHash 201cefad…; v4 SHA 904e91a5…; v3 SHA bea6d5d8… (exact baseline); publish batch a46bd142….
- Closed W4 strict bundle boundary, W1 single V4 pricing path, W3 valuation currency = standardized per-share currency with CNY→HKD chain, G2 v3 freeze, W5 reverse funding UI e2e.
- Evidence: docs/V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md and docs/evidence/v4-independent-review-repair-2026-12-24/.
- Validation: npm run verify exit 0 (123 unit files / 1140 tests; test:real 17); npm run test:e2e 133 passed / 3 skipped (136 total). No push/deploy.
