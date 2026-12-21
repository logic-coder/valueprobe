# Remote main merge validation — 2026-12-21

## Scope and integrated state
- Fetched `origin/main`: 8 new commits from `d5b2f58` to `34b27ab` (remote `fdc257e` → `34b27ab`).
- Merged `origin/main` into local `fix/v4-review-corrections-r2` at merge commit `ce58de50`; the earlier local phase-4–7 commits are retained. No merge conflicts occurred.
- Remote tip Pages workflow `50710158903` completed successfully. The intervening refresh commit's workflow `50709762473` failed in one cross-platform hash test and was fixed by `34b27ab`.

## What changed remotely (review summary)
- **Production rule changed to V4.4** `anchoredCoverageV4.4-comparableBothMargin10`: both v3 and v4 arms must be quote-comparable on the same security, currency, price and date, both must clear 10%, and the v4 arm no longer falls back to v3.value. The old 138-row V4.3 set is now historical only.
- **2026-12-21 data refresh** is installed as `publish.status=partial`: 1119 universe, 901 valued (was 907), 218 refused (was 212), V3-positive 224, active V4.4 signals **26** (was 52 before refresh / 138 under the old policy). 22 names retain prior fundamentals as disclosed in `publish.partial`.
- Main risk to watch: `unit_unverified` among valued names rose from 415 to **773** (of 901), and `SHARE_BASIS_UNVERIFIED` is 983. This is the stated safe downgrade when the refreshed quote source lacks market-cap/share-basis evidence; it explains most of the 52→26 signal fall. Do not read 26 as a model improvement.
- **2013Q1 identity errata**: 5 of the 149 settlement-matched rows were wrong securities (CCZ, BNY, PFH, SLMBP, BKR). The provisional corrected re-score uses same-day unadjusted WIKI closes (the 2013-06-03 settlement ZIP was unavailable); primary estimate, lower95 (+.5997pp) and `decision=shadow` stay numerically unchanged while coverage/counts change (v4.3 signals 32→31). The correction remains provisional until the settlement source is recovered.
- New shared `src/lib/comparisonEligibility.js` and tests drive list/compare/watchlist/calculator eligibility; chart basis labels and UI evidence were also updated. No production policy-hash change or model-weight change was found in this merge.

## Local verification after merge
- `npm run verify` passed: lint, full unit suite, `test:real`, `signals:check` (active V4.4 = 26, baseline archive intact), `verify:data`, production build, and all static-host smoke checks.
- `npm run research:v4:identity-audit:check` and `npm run research:v4:identity-rescore:check` returned `ok:true`.
- `npm run research:v4:v43-audit` returned `ok:true` after adapting the historical V4.3 monitor.
- The old V4.3 monitor initially went red after merge because it read live files that are now V4.4. It now reads the frozen `baseline-2026-12-20` archive via `baselineJson` / `verifyBaselineArchive` and compares a `legacySignalPolicy()` rebuild with the baseline 138-row artifact. It is now explicitly a frozen-baseline monitor; active V4.4 is checked by `verifySignalPolicy`/`signals:check`.

## Residual caveats accepted, not solved by merging
- The active V4.4 signal count and 85.8% unit-unverified share need monitoring after data refresh; the prior V4.3 power/structural analyses describe the historical 138-signal pass, not the new 26-signal list.
- Identity correction is provisional (WIKI replacement; original settlement ZIP missing).
- Unread-code human three-minute readability trial remains outstanding per the remote refresh review.
