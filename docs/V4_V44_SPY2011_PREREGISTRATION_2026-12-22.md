# SPY 2011-09-30 — pre-registered V4.4 test before any outcome read

Status: **pre-registered; outcome not yet fetched or read for this cohort**. The registration is `scripts/research/v4-option3-spy-2011q3-preregistration.json` (SHA-256 `93236f11…a829b`), registered 2026-12-22T01:50:36.944Z.

- The earlier N-30D accession was compared with the same-day N-30D/A. The amendment changes only the form/document header and one tax-note amount (USD 15,653,865,935 vs 934); all 500 common-stock holdings, shares, values and the USD 80,792,014,610 total are identical.
- Six settlement quote identities were corrected from same-day archive ordinary rows: PFH→PRU 46.86, BNY→BK 18.08, BKR→BHI 51.02 (CIK 808362), AVGO→BRCM 29.33 (CIK 1054374); CEG and FIS were confirmed as benign truncated descriptions. All 233 quote rows then passed common-stock identity audit. The 261 identity-unresolved and six quote-not-found holding rows remain in the roster, not imputed.
- Entry facts are filed < 2011-11-29 for 233 corrected CIKs; 192 have V3 estimates, 128 have V4 point-estimate permission, and 26 are V4.4 comparable-both-margin≥10 candidates. V3 has 60 positive-price signals; the outcome-resolved union is the 60-row union. Refusal pre-outcome is 41/233 = 17.60%, below the 25% gate.
- The V4.4 rule is unchanged: both arms quote-comparable, same price/date/currency, V4 point-estimate allowed and both margins ≥10% (exact integer decimal comparison), V4 arm never falls back to V3. The registration freezes the same primary estimand, seed 7795529/2000 bootstrap, ten-year cash outcome definition and all nine gates as the V4.4 forward protocol; the 26 candidate tickers are listed in the registration.
- This is the first outcome-unseen, date-specific SPY 2011 sample; no V4.3 sample, 2013 MidCap retry, DIA panel or 2016 MidCap screen is used as the test cohort. The local-use search is not proof of global non-use.
- Inputs: `spy-500-2011q3-identity-corrections.json`, `spy-500-2011q3-quote-evidence-corrected.json`, `spy-500-companyfacts-asof-2011q3.json.gz`, `spy-500-v4-entry-replay-2011q3.json`; the amendment audit is `spy-2011-09-30-amendment-audit-2026-12-22.json`.

Next: fetch the post-entry outcome facts only after the registration commit, build the sector map outcome-blind, classify the 192 V3 estimates, then run the one-shot pre-registered V4.4 score with its nine gates.
