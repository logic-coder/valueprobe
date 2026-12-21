**Post-merge note (2026-12-21):** active production moved to V4.4 and the refreshed snapshot has 26 signals. This V4.3 monitor now reads the frozen 2026-12-20 baseline via `baseline-archive` and is a historical-baseline check; active V4.4 is verified by `signals:check`/`verifySignalPolicy`. See `docs/V4_REMOTE_MERGE_REVIEW_2026-12-21.md`.

# V4.3 active monitoring and escalation policy — 2026-12-20

**Snapshot status: green** on the 2026-12-15 artifact (monitor `asOf` 2026-12-20). This is operational surveillance only; it does not change the frozen candidate or its pre-registered gate.

## Baseline and current values
- universe 1119; valued 907; refused 212; refusal rate .18945; V3-positive 220; V4.3 signals 138; 88 candidate signals have point estimate allowed; signal share of valued .15215.
- warnings total 5246 across the same warning dictionary (e.g. CASH_DIVERGENCE 217, CASH_UNAVAILABLE 175, ROUTE_UNVERIFIED 45, MODEL_DISAGREEMENT 16, TINY_PRICED_BASE 49, STALE_DATA 262).
- Checks all pass: deterministic signals rebuild, candidate counts unchanged, every signal passes both 10% margins, candidate subset of V3 positives, publish not blocked, value coverage not below 90% baseline, refusal <= .25, warning distribution equals baseline, cutover record matched.

## Escalation (policy, not a new gate)
- Hard rollback: signal artifact stops reproducing the V4.3 rule, any candidate is not V3-positive, coverage falls below 90% of baseline (below 816.3 valued names) or refusal exceeds 0.25, or the mature registered outcome gate fails (primary lower95 <= 0 or any registered safety gate).
- Review alert: warning-count changes or snapshot-count drift; compare by warning code and decide if it is a normal data refresh before accepting it.
- Rollback standby: `node scripts/signal-policy.mjs --rollback-v3 --out public/data/signals.json`; prior main commit `dfd585f` is also available as a deployment rollback target.
- Outcome gates use `scripts/research/v4-option3-v43-forward-shadow-protocol.json`; interim readings at 1/3/5 years are descriptive only.

## Files
- policy: `scripts/research/v4-option3-v43-monitor-policy.json`
- current status: `scripts/research/v4-option3-v43-monitor-status-2026-12-20.json`
- check: `node scripts/research/v4-option3-v43-monitor.mjs --check`; tests: `tests/unit/v43-monitor.test.js`.