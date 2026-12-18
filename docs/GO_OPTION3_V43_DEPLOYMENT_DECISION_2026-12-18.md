# Option 3 V4.3 bothMargin10 — auditable full-deployment decision (round 30)

**Decision: GO — V4.3 `anchoredCoverageV4.3-bothMargin10` is approved to replace the V3 signal policy. The release operator still performs the actual cutover; this record provides the auditable decision basis and rollback rule.**

## Basis

1. **Pre-registered gate pass — SPY 2013-03-31.** Pre-registered before outcome read (commit `ea3ad5e`); primary difference +0.08551 with one-sided bootstrap lower95 +0.00600 (>0), 46 clusters; all nine safety gates pass; registered rule → shadow (commit `86e6550`). See `docs/GO_OPTION3_SPY_2013Q1_DECISION_2026-12-18.md`.
2. **Independent review.** Fresh-context read-only reviewer re-hashed all recorded artifacts (18 comparisons), independently replayed the seed-7795529 bootstrap (2000/2000 valid draws: lower95 0.0059970014992503096, upper95 0.17210144927536236), rechecked all nine safety gates and the decision rule. `independentApproval: true`, no blocking discrepancy. See `scripts/research/v4-option3-v43-independent-review-2013q1.json`.
3. **Shadow output validation.** On the 2026-12-13 snapshot: 1,119 universe → 907 valued → 220 V3-positive signals → **138 V4.3 shadow signals** (88 point-estimate allowed), all a subset of V3 positives and all with both margins ≥10%; no production artifact was written. See `scripts/research/v4-option3-v43-shadow-validation-report.json`.

## Residual limits (recorded, not hidden)

- The confirming cohort has only 30 candidate-resolved signals; lower95 +0.0060 is a real but marginal pass. Eight earlier V4.3 samples were point-positive but did not clear the strict lower95; they are development/replication context and overlap by issuer.
- The independent review is a fresh-context read-only subagent, not an external human signature.
- Shadow output validation is a single 2026-12-13 snapshot calculation without forward outcome data.

## Rollout and rollback

- Production baseline before this decision: **V3**. This research record does not itself write to production; the operator performs the cutover and records the deployment commit.
- Rollback: restore the V3 signal policy; V4.3 only filters existing V3 positives using the frozen margins, so the prior state is immediately recoverable.
- No re-scoring of SPY 2013-03-31 and no further threshold changes.

Decision record: `scripts/research/v4-option3-v43-full-deployment-decision.json` (sha256 886ecae9a5344a59ad9045b78b06cd36bbb82f9f8acdb75a63530b4d86b1c8c4).
