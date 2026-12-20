# V4.3 signal policy — operator cutover implementation (2026-12-20, round 1)

**Status at this record: implemented and locally verified; live push/deploy not yet observed.**
The initial preflight found that the sealed GO decision had no user-visible signal runtime to switch. This record covers the missing production surface and its rollback drill. Read `docs/GO_OPTION3_V43_RELEASE_CHECKLIST_2026-12-20.md` together with it.

## What was added
- `scripts/signal-policy.mjs` — deterministic generator from the committed `public/data/intrinsic/v3.json` and `v4.json`. It checks the frozen candidate spec sha (`548c6af8…921c4`), uses `v4.value` only when `v4.inputs.pointEstimateAllowed === true` and otherwise falls back to `v3.value`, and requires both margins >= 0.10.
- `public/data/signals.json` — active V4.3 output: universe 1119, valued 907, V3-positive 220, candidate signals 138, candidate point-estimate allowed 88. The 138 symbols and rounded margins exactly match the sealed `v4-option3-v43-shadow-snapshot-2026-12-13.json`.
- `src/api/signals.js` + `src/pages/SignalsPage.vue` + route `#/signals` and footer link — a user-visible screen that shows the 138 rows, the rule, source margins, point-estimate/fallback source, and the borderline first gate-pass caveat.
- `scripts/research/v4-option3-v43-rollback-snapshot.json` — V3 fallback built from the same snapshot: 220 signals; all candidate 138 are a subset; 82 V3 positives are removed by the V4.3 filter. The recorded drill is `scripts/research/v4-option3-v43-rollback-drill-2026-12-20.json` (`drill-pass-not-deployed`).
- `tests/unit/signal-policy.test.js`, `tests/unit/v4-option3-v43-release-verify.test.js`, `tests/e2e/signals.spec.js` — generator/rollback/validator, sealed-integrity, and browser checks.
- `npm run signals:check` verifies a byte-identical rebuild; it is also in `npm run verify`.

## Verification actually run
- `npm run lint` — pass after isolating a mechanical cleanup of 44 pre-existing research scripts (unused imports/bindings, duplicate same-value `cik` keys, empty catch comments; no candidate thresholds or artifact values changed).
- `npm run test` — 978 tests passed before the lint cleanup; rerun the final tree before live cutover.
- `npx playwright test tests/e2e/signals.spec.js` — passed: page renders 138 rows, 88 v4-point and 50 v3-fallback rows, title correct.
- `VITE_BASE=/valueprobe/ VITE_SITE_URL=https://logic-coder.github.io/valueprobe/ VITE_TRANSPORT=direct npm run build` then `npm run smoke:pages -- --built` — all static-host checks passed.
- `node scripts/research/v4-option3-v43-rollback-drill.mjs` — all seven drill checks true; V3 rollback restores 220 signals.

## Operator sequence (remaining)
1. Commit, merge main without losing the two reviewed main-only release commits, let the Pages workflow verify and deploy.
2. Observe the live `data/signals.json`: `policy.version === 'v4.3-both-margin-10'`, `summary.signals === 138`, `summary.pointEstimateAllowedSignals === 88`; observe `#/signals` shows 138 rows.
3. Record deployment commit / workflow / live artifact sha in a new cutover record; do not change the sealed candidate or its gate.
4. If regression, roll back: `node scripts/signal-policy.mjs --rollback-v3 --out public/data/signals.json`, commit/push, then confirm 220 rows and `policy.version === 'v3'`. A direct deployment rollback to the previous commit is the quicker option; this generated fallback is the auditable alternative.

## Limits
- The gate is the same marginal pass: lower95 +0.0060, 30 candidate-resolved signals, 46 clusters. UI copy states this.
- The current 138-row snapshot has no forward outcome; this is not a new validation claim.
- The independent review remains a fresh-context subagent, not external human sign-off.
