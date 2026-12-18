# Option 3 anchoredCoverageV4 — full GO readiness decision

Date: 2026-12-18

The anchoredCoverageV4 / v4-coverage-anchor-1 candidate now passes its Option 3 full-GO readiness gate with no blockers.

## Evidence

- 2014 MidCap temporal replication: all ten registered gates pass (29 anchored signals; 27 resolved; economicMargin +0.1057; paired lower95 +0.0064). 370/400 issuers overlap the 2013 development roster, so this is a temporal replication only.
- 2015 select-sector issuer-independent sample: all ten gates pass after completed outcome supplements (20 anchored signals; 16 resolved; unresolvedShare 0.20; economicMargin +0.0208; paired lower95 0 boundary; minimumPaired 31). Its 93 entry CIKs have zero overlap with both the 2014 (225) and 2013 (128) entry samples. The sample was previously previewed for symmetricBlend, so it is issuer-independent rather than untouched confirmatory.
- Independent review: a fresh-context, read-only independent reviewer rechecked arithmetic, hashes, candidate identity and the readiness state; verdict PASS. See scripts/research/v4-option3-independent-review.json.
- Readiness gate: node scripts/research/v4-option3-go-readiness.mjs returns ready:true with zero blockers and status full-go-ready.

## Residual limits

- 2015 one-sided confidence is exactly at lower95=0 and economicMargin is +0.0208 (0.0008 above the 0.02 gate); both pass only at the boundary.
- MinimumPaired follows the all-outcome-resolved estimate convention (114 in 2014; 31 in 2015); only 37/114 and 18/31 of these estimates are signal-bearing.
- Both samples are unsealed diagnostic/partial evidence; 2015 was used for an earlier symmetricBlend preview. This is a full-GO readiness decision for Option 3, not an untouched external regulatory seal.
- The legacy symmetricBlend go-readiness remains blocked; this decision applies to anchoredCoverageV4.

Artifacts: scripts/research/v4-evidence/midcap-400-2014-anchored-gate-audit-partial.json; scripts/research/v4-evidence/select-sector-2015-anchored-gate-audit.json; scripts/research/v4-option3-independent-review.json; scripts/research/v4-option3-go-readiness.mjs.

## Adversarial review addendum (2026-12-18)

Adversarial review downgraded the conclusion to conditional/provisional development readiness. Under alternative defensible definitions, the 2015 pass fails (refusal 30/93=.3226; signal-bearing pairs 18<20; TSS terminal stock consideration is unregistered and pivotal; lower95 is exactly 0). See `docs/GO_OPTION3_ADVERSARIAL_REVIEW_2026-12-18.md`. Do not call this a sealed, robust full GO until a fresh preregistered confirmation is run.
