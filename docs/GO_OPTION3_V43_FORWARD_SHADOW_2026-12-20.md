# V4.3 forward-shadow registration — 2026-12-15 protocol

**Status: pre-registered; awaiting outcomes.** No post-entry outcomes exist yet. This is a prospective follow-up to the marginal 2013-03-31 gate pass, not a new historic confirmation and not external human sign-off.

## Frozen cohort
- Signal snapshot: `public/data/signals.json` (artifact date 2026-12-15), the production V4.3 both-margin-10 screen: 138 signals / 88 point-estimate allowed / 50 v3-fallback.
- Baseline union: every V3-positive signal on the same snapshot, 220 securities (`scripts/research/v4-option3-v43-rollback-snapshot.json`); 138 are candidate signals and 82 are V3-only. No outcome-based filtering.
- Issuer clusters: 212 baseline and 131 candidate; 7 candidate issuer pairs are dual-listed A/H positions. The ledger's `issuerKey` joins the 9 v4 `crossListing` pairs (`ISSUER:<id>`) and leaves other symbols as singletons. Each security remains a signal row; all rows of a sampled issuer travel together.
- The 138 symbols and all rounded margins equal the sealed 2026-12-13 shadow snapshot `v4-option3-v43-shadow-snapshot-2026-12-13.json`. Hash links are in the ledger.

## Frozen primary and gates
- Primary: baselinePrimaryRate(V3) − candidatePrimaryRate(V4.3) among signal-bearing outcome-resolved issuers (union of V3 and candidate signals). Rate = overturned / (supported + overturned + continuation-dependent).
- Pass iff point estimate > 0 and one-sided 95% issuer-cluster bootstrap lower95 > 0 (seed 7795529, 2000 replicates, nearest-rank percentile).
- Same nine safety gates and thresholds as the 2013-03-31 gate: minimum 7 resolved candidate signals, unresolved share ≤ 0.25, economic margin ≥ 0.02, refusal ≤ 0.25, missed-opportunity regression ≤ 0.05, subgroup regression ≤ 0.05 with the Stage-3 powered-cell procedure (size 5), minimum sector signals 5, minimum paired clusters 20, comparison-coverage sizing as before.
- Pre-read refusal rate is (1119 − 907)/1119 = 0.1894548704 (pass). Other gates await outcomes; the sector labels and CIK linkage remain open items to freeze before any outcome read.

## Maturity and stopping
- Entry/clock date 2026-12-15; tenth anniversary 2036-12-15.
- Formal read: one-shot at the shortest qualifying ten-consecutive-post-entry-FY window ending after 2036-12-15, using the existing `buildTenYearOutcome` / `classifyTenYearCash` definitions. No optional stopping and no threshold/cohort changes after seeing outcomes.
- Interim checkpoints at 1, 3 and 5 years (2027-12-15, 2029-12-15, 2031-12-15) are descriptive only and cannot pass/fail the gate.
- Missing outcomes are retained as unresolved; no replacements, no imputation and no outcome-based cohort edits. If the mature one-shot fails, restore V3 per the cutover record and keep the registration closed.

## Present status (2026-12-20)
- `public/data/publish.json.latestPeriod` = 2026-11-01, before entry; the latest annual data in the candidate snapshots end 2026-09. Outcomes resolved: 0 of 220; all await maturity.
- Protocol: `scripts/research/v4-option3-v43-forward-shadow-protocol.json`.
- Ledger: `scripts/research/v4-option3-v43-forward-shadow-ledger-2026-12-15.json` (220 rows, candidate flag and issuer key; `outcomeStatus: awaiting-maturity`).
- Status: `scripts/research/v4-option3-v43-forward-shadow-status-2026-12-20.json`.
- Rebuild/check: `node scripts/research/v4-option3-v43-forward-shadow-ledger.mjs --check`; `node scripts/research/v4-option3-v43-forward-shadow-status.mjs --check`; `npx vitest run tests/unit/forward-shadow-ledger.test.js`.
