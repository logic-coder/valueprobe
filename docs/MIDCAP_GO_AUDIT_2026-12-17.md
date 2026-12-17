# MidCap confirmatory GO audit — swarm results (2026-12-17)

Branch: fix/v4-review-corrections-r2. These are unsealed prechecks, not the registered final score.

## Formal gate audit (from frozen preview)

- PASS: minimumResolvedSignals (10 vs 7), maximumUnresolvedShare (3/13=0.2308 vs 0.25), maximumMissedOpportunityRegression (0 vs 0.05), minimumPaired (22 vs 20).
- FAIL: economicMargin (0.50 - 0.60 = -0.10 vs 0.02); oneSidedConfidence (paired bootstrap lower95 -0.1389 vs >=0; 22 clusters, 2000 replicates, seed 7795529); comparisonCoverageSizing (candidate 51 vs baseline 100, shortfall -49; allowed 5).
- PENDING: maximumRefusalRate (all plausible denominators pass; formal denominator unregistered); subgroup gates (sector map was missing).

## Baseline outcome repair (7/7 resolved on SEC evidence)

- ACI overturned (Ch.11 old equity canceled, $0; 2013-15 + 2016 predecessor stub).
- CNL supported ($55.37 cash merger 2016-04-13).
- DLX overturned (2020-22 capex from 'Purchases of capital assets').
- ASNA overturned (FY2013-20 + FY21 Q1 + zero terminal stub to 2021-03-05).
- DST supported ($84 merger cash times 2:1 pre-split adjustment = $168 per 2013 entry share).
- XLS supported ($16.625 cash; 0.1025 HRS shares valued at zero).
- ESI overturned (2013-15 + H1-2016 + $0 Chapter 7 terminal).

Full evidence applied consistently: baseline 17 resolved (4 supported/9 overturned/4 continuation, primary 0.5294); candidate 13 resolved (3/7/3, primary 0.5385); economicMargin -0.0090 (still FAIL); paired bootstrap 25 clusters estimate -0.0385 lower95 -0.1154 (still FAIL); maximumMissedOpportunityRegression 0.20 (>0.05, FAIL; CNL is supported but not a V4 signal). Gate tally 3 pass / 4 fail / 3 pending. Ten-row-only overlay (DLX, ASNA): baseline 12 resolved, candidate 11, economicMargin -0.0530; still FAIL.

## Stage3 subgroup precheck

SEC SIC divisions (primary grouping): only Manufacturing is powered (candidate 5 resolved, rate 0.80; baseline 5, rate 0.60); regression +0.20 > 0.05 => FAIL. 7/8 leave-one-sector-out cells exceed 0.05. With 2-digit or 4-digit SIC grouping all subgroup cells are underpowered (pending-neutral) but most leave-one-out cells exceed. Sector taxonomy is not preregistered; the result is grouping-dependent. Sector map: SEC submissions for all 128 entry CIKs, 0 missing SIC; current-SEC snapshot (not 2013 point-in-time); 272 registered holdings are not in the delivered 128-row ledger (universe caveat).

## Top-3 paths to full GO

1. **Unify evidence, seal the truth, then review**: apply the 7 baseline repairs (terminal evaluator) consistently to both models and rerun the formal gate audit. Best economicMargin is still -0.0090, so this path alone does not reach GO; it produces the defensible sealed verdict. Then independent review signature is required.
2. **Candidate redesign, coverage-first**: V4 produces point-estimate comparisons on only 51 of 100 issuers vs V3 100; allowed loss is 5. Fix the candidate's comparability/point-estimate gate first. It also signals SON (overturned) while dropping V3's DECK (continuation-dependent), flipping primary rate by -0.10. A blend that preserves V3 continuation-dependent signals and widens point-estimate comparability is the only credible economic-margin repair. Validate on development samples; a new sample is required to call it confirmatory after seeing MidCap outcomes.
3. **Governance/independence**: prepare the independent-review package; full GO requires independentApproval=true with immutable artifact hashes. Owner engineering is not independent review. Until then production remains the updated main V4 (not a formal full GO).

Repro: node scripts/research/v4-midcap-gate-audit.mjs --check; npx vite-node --script scripts/research/v4-midcap-baseline-repair.mjs --check; node scripts/research/v4-midcap-stage3-precheck.mjs --check.
