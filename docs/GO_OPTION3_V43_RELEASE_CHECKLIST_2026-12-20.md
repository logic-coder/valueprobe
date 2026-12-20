# Option 3 V4.3 — post-GO release manifest and operator checklist (2026-12-20)

The research goal was marked complete on 2026-12-18. This continuation seals the approved artifact set so the remaining operator cutover is a mechanical, auditable step.

**Status: GO decision sealed; production cutover has NOT been executed by this research workspace.** The code branch contains research artifacts only, not a production-policy change; the online V3 signal policy is still live until the operator executes the cutover.

## Manifest

- `scripts/research/v4-option3-v43-release-manifest.json` — sha256 fbeb6984a15fe80d639dae3fa4983d0f70a31f0fdfbebf6a31de59d1b78861b5.
- It lists sha256 for the candidate spec, full-deployment decision, independent review, shadow validation report, gate score/decision/preregistration, evidence synthesis, shadow decision/snapshot and decision docs.
- `checksPassed: true`: independentApproval true; gate decision shadow; primary pass true; all nine safety gates pass; shadow output validation pass.

## Operator checklist (not yet executed)

1. Use the sealed artifact hashes above; do not change candidate thresholds or re-score any cohort.
2. Execute the production cutover per the normal release procedure and record the deployment commit SHA.
3. Run the post-deploy smoke check and record the result; verify V3 compares/rollbacks remain available.
4. If any regression appears, immediately roll back to V3 (the V4.3 signal is a filter on existing V3 positives; no threshold or evidence change is needed).

## Evidence still to review

- The one-shot confirming pass is marginal (lower95 +0.0060, 30 candidate-resolved signals). Eight earlier V4.3 samples were point-positive but did not cross the strict lower95. The independent review is a fresh-context subagent, not an external human signature. The shadow snapshot has no forward outcomes yet.
- See `docs/GO_OPTION3_V43_DEPLOYMENT_DECISION_2026-12-18.md` for the decision and `docs/GO_OPTION3_SPY_2013Q1_DECISION_2026-12-18.md` for the gate pass.

## Release-integrity verification (2026-12-20, follow-up zero)

- Command: `node scripts/research/v4-option3-v43-release-verify.mjs`.
- Result: manifest sha256 matches the recorded `fbeb6984…78861b5`; all 12 sealed artifact hashes match; all 17 semantic checks pass (gate `shadow`, all nine safety gates pass, independentApproval true, shadow 138/220 counts, cross-hash links).
- Record: `scripts/research/v4-option3-v43-release-integrity-2026-12-20.json`. This checks sealed evidence only; it still reports `productionCutoverExecuted: false`.
- New unit coverage: `tests/unit/v4-option3-v43-release-verify.test.js` (clean set passes; tampered artifact and wrong pinned manifest digest fail).
- Readiness finding: at verification time `src` contains no consumer for the V4.3 signal policy (only valuation/margin display), so the earlier wording "switch the user-visible signal policy" had no executable switch yet. A production signal surface/rollback path must be built before an operator cutover can be claimed. Remote reachability was also unavailable (github.com:443 timeout on 2026-12-20).


## Cutover implementation (2026-12-20, round 1)

See `docs/GO_OPTION3_V43_SIGNAL_CUTOVER_2026-12-20.md`: a deterministic `public/data/signals.json` (138 rows; 88 v4-point, 50 v3-fallback), a `#/signals` page, and a 220-row V3 rollback drill now make the sealed GO decision executable. Live deployment is still recorded separately after it is actually observed.
