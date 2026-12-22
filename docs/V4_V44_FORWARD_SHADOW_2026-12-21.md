# V4.4 prospective forward-shadow registration — 2026-12-21

This round registers the **post-repair** V4.4 production snapshot as a new prospective, outcome-unseen cohort. It does not replace the missing untouched historical confirmation; it prevents the current policy from going unregistered while that cohort is sought.

## Artifacts

- `scripts/research/v4-option3-v44-forward-shadow-ledger-2026-12-21.json` (sha256 `29b0c6a4…8332b0`): 220 baseline V3-positive rows, 212 baseline issuer clusters; 85 V4.4 candidate rows, 85 candidate issuer clusters; 135 V3-only rows; all 85 candidates have v4 point-estimate permission and quote comparability. 0 outcomes resolved. The candidate set equals the current installed signals (batch `6778f4bb…`, 887 valued).
- `scripts/research/v4-option3-v44-forward-shadow-protocol-2026-12-21.json`, pre-registered 2026-12-21, status `pre-registered-awaiting-outcomes`. It fixes the same primary estimand, issuer-cluster bootstrap seed/2000 draws, ten-year cash outcome and nine safety gates. Candidate is both arms comparable and >=10% margin, v4 point required, no v3 fallback. Formal read after 2036-12-21 and ten consecutive post-entry fiscal years; 2027/2029/2031 checkpoints are descriptive only.
- `tests/unit/v44-forward-shadow.test.js` verifies the ledger against current artifacts and the ledger/protocol SHA binding.

## Honest status

- This is a **prospective** cohort, not a truly untouched historical independent sample. Its 85 signals were already known at registration (they are the production list). Its outcomes are future/unseen, so it can test forward calibration but cannot be called out-of-sample historical confirmation.
- Existing nine samples have all been used; the earlier 2013 MidCap supplemental is explicitly non-blind and failed; 2018 DIA was previously used for symmetricBlend; the 2026-12-21 snapshot is the repair output. No genuinely untouched, adequately powered mature cohort has been identified in the repository yet.
- Still open before first read: sector labels (SEC SIC) and CIK-to-symbol linkage in production artifacts; use the same sector policy as the prior gate and freeze before read.
- The old V4.3 forward ledger remains frozen and historical; this is the current V4.4 policy registration.

Post-result status (2026-12-22): after the negative SPY 2011 one-shot read, `public/data/signals.json` was reversibly paused (0 current, 85 `lastQualified`). This ledger/protocol stays frozen and remains a separate prospective registration; the pause does not alter its entry rows or clock. Two same-day unit refresh waves changed the release to batch `8b3f1d7b…` / 888 valued; after the second wave the retained rows still number 85 (NVR only updated its quote to 2026-12-21) and this prospective registration is unchanged.
