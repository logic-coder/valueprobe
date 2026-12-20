# V4.3 signal policy — operator cutover implementation (2026-12-20, round 1)

**Status: LIVE CUTOVER VERIFIED on 2026-12-20.** Main moved `dfd585f → 6a21a67`; GitHub Actions `pages` run 50579948860 succeeded (build + deploy), and the live site serves the new 138-signal artifact and the matching build. See `scripts/research/v4-option3-v43-cutover-record.json`. The initial preflight had found that the sealed GO decision had no user-visible signal runtime to switch; this record covers the missing production surface, its verification, and its rollback drill.

## What was added
- `scripts/signal-policy.mjs` — deterministic generator from the committed `public/data/intrinsic/v3.json` and `v4.json`. It checks the frozen candidate spec sha (`548c6af8…921c4`), uses `v4.value` only when `v4.inputs.pointEstimateAllowed === true` and otherwise falls back to `v3.value`, and requires both margins >= 0.10.
- `public/data/signals.json` — active V4.3 output: universe 1119, valued 907, V3-positive 220, candidate signals 138, candidate point-estimate allowed 88. The 138 symbols and rounded margins exactly match the sealed `v4-option3-v43-shadow-snapshot-2026-12-13.json`.
- `src/api/signals.js` + `src/pages/SignalsPage.vue` + route `#/signals` and footer link — a user-visible screen that shows the 138 rows, the rule, source margins, point-estimate/fallback source, and the borderline first gate-pass caveat.
- `scripts/research/v4-option3-v43-rollback-snapshot.json` — V3 fallback built from the same snapshot: 220 signals; all candidate 138 are a subset; 82 V3 positives are removed by the V4.3 filter. The recorded drill is `scripts/research/v4-option3-v43-rollback-drill-2026-12-20.json` (`drill-pass-not-deployed`).
- `tests/unit/signal-policy.test.js`, `tests/unit/v4-option3-v43-release-verify.test.js`, `tests/e2e/signals.spec.js` — generator/rollback/validator, sealed-integrity, and browser checks.
- `npm run signals:check` verifies a byte-identical rebuild; it is also in `npm run verify`.

## Live cutover result (2026-12-20)
- Cutover commit: `6a21a676c5080dfdb71f93bda27423f4952a9325` (merged main plus V4.3 signal release; preceding main `dfd585f7...`).
- GitHub Actions run [50579948860](https://github.com/logic-coder/valueprobe/actions/runs/50579948860): `pages` completed/success; build and deploy both success; `VALUEPROBE_V4_EXCEPTION_SHA` moved to the exact cutover SHA as the owner-exception gate requires.
- Live `data/signals.json`: HTTP 200, policy version `v4.3-both-margin-10`, 138 rows, 88 point-estimate allowed, 50 v3-fallback; response character count 50806 equals the local artifact text length. Live index HTML sha256 `e2bf661a…d30a90` equals local verified `dist/index.html`.
- Live record: `scripts/research/v4-option3-v43-cutover-record.json` (`productionCutoverExecuted: true`). Rollback drill passed before cutover; live rollback was not needed/exercised.

## Verification actually run
- `npm run lint` — pass after isolating a mechanical cleanup of 44 pre-existing research scripts (unused imports/bindings, duplicate same-value `cik` keys, empty catch comments; no candidate thresholds or artifact values changed).
- `npm run verify` on the merged cutover tree — passed: lint, 978 unit tests, test:real, `signals:check`, `verify:data`, and all static-host smoke checks. `npm run research:check`, `research:kernel`, `research:cash-path -- --check`, `verify:data -- --check-lineage`, and `test:e2e:upload` (7 passed) also passed before deployment.
- `npx playwright test tests/e2e/signals.spec.js` — passed: page renders 138 rows, 88 v4-point and 50 v3-fallback rows, title correct.
- `node scripts/research/v4-option3-v43-rollback-drill.mjs` — all seven drill checks true; V3 rollback restores 220 signals.

## Operator sequence (cutover executed; rollback standby)
1. Done: merged main and verified the cutover tree; pushed `6a21a67` to main and GitHub Actions run 50579948860 succeeded. The exact-SHA owner-exception variable was moved to this commit.
2. Done: live `data/signals.json` reports `policy.version === 'v4.3-both-margin-10'`, `summary.signals === 138`, `summary.pointEstimateAllowedSignals === 88`, 138 rows; live index equals the local build.
3. Done: recorded deployment commit/workflow/live checks in `scripts/research/v4-option3-v43-cutover-record.json`; the sealed candidate and gate were not changed.
4. Rollback standby (not triggered): `node scripts/signal-policy.mjs --rollback-v3 --out public/data/signals.json`, commit/push (with the current exact SHA in the owner-exception variable), then confirm 220 rows and `policy.version === 'v3'`; or redeploy the previous main commit if a fast rollback is needed.

## Limits
- The gate is the same marginal pass: lower95 +0.0060, 30 candidate-resolved signals, 46 clusters. UI copy states this.
- The current 138-row snapshot has no forward outcome; this is not a new validation claim.
- The independent review remains a fresh-context subagent, not external human sign-off.


## 后续（2026-12-20，工作区候选）

生产信号已升级为 V4.4 可比双边际规则（52 条，无 v3 回退），旧 V4.3 138 条清单、220 条 V3 回退和本文件所记 cutover/rollback 路径冻结在 `scripts/research/baseline-2026-12-20/`，可用 `node scripts/signal-policy.mjs --legacy-v43` / `--rollback-v3` 逐字节复演。历史 138/88/50、220 与 run 50579948860 保持为历史记录；当前生产列表见 `docs/V4_COMPARISON_ELIGIBILITY_ROUND1_2026-12-20.md`。
