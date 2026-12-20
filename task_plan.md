# V4.3 follow-up long-term plan

**Objective (goal-10b21e57-5392-4d9f-ad11-02d3b7f16d76):** execute follow-up priorities 1 -> 2 -> 3, then 4-6, 7 from the completed V4.3 research goal.
**Started:** 2026-12-20 (round 1/256). **Last updated:** 2026-12-20 round 1 after forward-shadow registration.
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
| 3 | Second independent confirmation: pre-register a genuinely untouched issuer-disjoint cohort before outcome read, one-shot score against frozen gates, independent-read-only review; external human sign-off remains separate | pending |
| 4 | Statistical power and robustness: preregistered sensitivity/power analysis, overlap-aware evidence summary, honest power statement | pending |
| 5 | Monitoring and drift: versioned monitors for coverage/refusal/unresolved/sector/outcome and explicit escalation/rollback triggers | pending |
| 6 | Data and reproducibility hardening: release verifier, fixture tests, immutable manifest checks, re-runnable outcome/evidence checks | pending |
| 7 | Structural model improvement: diagnostic decomposition of the +.0855 effect and falsifiable follow-up proposals, without mining a new threshold | pending |
| 8 | Consolidation: full evidence pack, rerun gates, update goal completion only when defensible | pending |

## Round log pointer
- progress.md: chronological work, commands, test results.
- findings.md: durable facts, constraints, dead ends.
- Current round target: phase 0, 1 and 2 complete; next start phase 3 (new untouched cohort / independent confirmation).
- Phase 1 evidence: scripts/research/v4-option3-v43-cutover-record.json (productionCutoverExecuted true), docs/GO_OPTION3_V43_SIGNAL_CUTOVER_2026-12-20.md.
- Phase 2 evidence: docs/GO_OPTION3_V43_FORWARD_SHADOW_2026-12-20.md, scripts/research/v4-option3-v43-forward-shadow-{ledger-2026-12-15,protocol,status-2026-12-20}.json; npm run research:v4:v43-forward-check.
