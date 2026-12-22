# SPY 2011-09-30 — candidate untouched V4.4 cohort

## Why this is promising

- Local docs/filenames did not name SPY 2011-09-30 or spy-2011. It is outside the nine V4.3 synthesis samples, the 2013 MidCap retry, the DIA panels and the 2016 MidCap screen. This is a local-use check, not proof of global non-use.
- SEC N-30D accession 0000950123-11-100622 (filed 2011-11-28, period 2011-09-30) has been fetched and its Schedule of Investments parsed.
- 500 common-stock rows; total $80,792,014,610 exactly equals the filing total. Source HTML stored at `scripts/research/v4-evidence/spy-2011-09-30-n30d.htm` (sha256 `5f735925…d71a8`). Holdings at `scripts/research/v4-evidence/spy-2011-09-30-holdings.json`.
- The same-day N-30D/A amendment 0000950123-11-100681 also exists; compare before freezing.
- Candidate decision date 2011-11-29 (first full US session after acceptance); confirm against prior cohort rule. November 2011 fails-to-deliver archive cnsfails201111b.zip is available (SHA-256 `1e8203b6…49f237`), covers 20111130 with 5,832 rows.

## What is not done yet

- Identity leads/CIK mapping, quote evidence, as-of facts, historical V3/V4.4 entry replay, outcome classification and the actual V4.4 candidate count are not built.
- No V4.4 pre-registration or score exists for this cohort; do not call it confirmed or aligned.
- Before outcome look: freeze the roster, quote source, eligibility, primary estimand, gates and handling of missing/linked identities. Then one-shot.

## Update — identity leads and quote evidence built

- `spy-500-2011q3-identity-leads.json`: normalized-name leads matched 239/500 (238 current-SEC unique name, 1 prior-year name); 261 unmatched.
- `spy-500-2011q3-quote-evidence.json`: settlement-date 2011-11-30 archive matched 233 quote rows, 267 leads unmatched.
- `auditCohort` classes: 227 verified-common, 2 wrong-security (PFH, BNY), 4 needs-review (BKR, AVGO, CEG, FIS), 6 quote not found, 261 identity unresolved. These flags are inherited from the same matcher limitations seen in later SPY cohorts and must be fixed before using the cohort.
- Not yet built: as-of facts, full V3/V4.4 entry replay, outcomes, V4.4 candidate count. No outcome has been read; no pre-registration yet.

## Update — pre-registered 2026-12-22 (before outcome read)

- N-30D/A amendment audit: same 500-line schedule; only a tax-note amount differs.
- Six flagged settlement identities resolved (PFH→PRU, BNY→BK, BKR→BHI, AVGO→BRCM, CEG/FIS benign alias); all 233 quote rows verified common. 233 as-of facts, 192 V3 estimates, 128 V4 points, **26 V4.4 candidates**, 60 V3-positive rows. See `docs/V4_V44_SPY2011_PREREGISTRATION_2026-12-22.md` and the frozen registration `scripts/research/v4-option3-spy-2011q3-preregistration.json`.

## Result — one pre-registered read

- `decision=retain-v3`: V3 19/51=37.25% vs V4.4 8/24=33.33% (difference +3.92pp, one-sided lower95 −8.47pp → primary fails); only safety failure is maximumMissedOpportunityRegression 37.5pp>5pp. See `docs/V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md` and `scripts/research/v4-option3-spy-2011q3-score.json`.
