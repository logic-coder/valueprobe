# MidCap 2013 V3 baseline outcome repair — findings (diagnostic)

**Task:** resolve the seven insufficient-evidence V3 baseline positive signals in
`midcap-400-v4-outcome-preview-2013.json` (ACI, ASNA, CNL, DLX, DST, XLS, ESI) with SEC evidence and
the same first-filed ten-year / 10% discount rules. No existing artifact, gate, threshold, or sample
was changed. New files only:

- `midcap-400-baseline-claim-paths-2013.json` — repairs + terminal claim paths, with accessions, URLs, quotes, and source SHA-256s.
- `../v4-midcap-baseline-repair.mjs` — reference evaluator and `--check` reproduction.

Run: `npx vite-node --script scripts/research/v4-midcap-baseline-repair.mjs --check`.

## Results (USD per 2013-01-30 entry share; discount 10%)

| Ticker | Classification | Price | Explicit PV | Continuation | Total | Claim basis | Existing 10-row preview? |
|---|---:|---:|---:|---:|---:|---|---|
| ACI | overturned | 7.03 | -3.2806 | 0 | -3.2806 | 2013-15 10-Ks + 2016 predecessor stub + $0 on 2016-10-05 (old stock canceled, no distribution) | no: needs terminal branch |
| CNL | supported | 42.55 | 48.2899 | 0 | 48.2899 | 2013-15 10-Ks + 2016 predecessor stub + $55.37 cash on 2016-04-13 | no: needs terminal branch |
| DLX | overturned | 36.68 | 27.1027 | 6.6369 | 33.7396 | 10 annual 10-Ks; 2020-22 capex filled | yes |
| ASNA | overturned | 16.72 | 0.9303 | 0 | 0.9303 | FY13-FY20 10-Ks + FY21 Q1 10-Q + zero terminal stub; no distribution 2021-03-05 | yes (10 rows) |
| DST | supported | 64.53 | 116.1516 | 0 | 116.1516 | 2013-17 10-Ks + $168.00 per pre-split entry share ($84 post-2:1 split) on 2018-04-16 | no: needs terminal branch |
| XLS | supported | 11.17 | 14.8366 | 0 | 14.8366 | 2013-14 10-Ks + $16.625 cash on 2015-05-29 (HRS shares uncredited) | no: needs terminal branch |
| ESI | overturned | 15.95 | 9.6760 | 0 | 9.6760 | 2013-15 10-Ks + H1-2016 10-Q + $0 Chapter 7 terminal on 2016-09-16 | no: needs terminal branch |

For terminal claims, explicit PV = discounted reported FCF per entry share through the event + the
discounted settlement per entry share; continuation is zero. Classification is supported if
price <= explicit PV, otherwise overturned (the MDP terminal rule).
All 7 are **resolved on this evidence**. Only DLX and ASNA pass the unmodified preview's
ten-observation `buildTenYearOutcome`; the five terminal claims have fewer than ten observations and
need a terminal-claim branch or the helper's terminal-claim evaluator.

## Evidence and remaining blockers by ticker

**ACI — overturned (Chapter 11 old equity canceled; no distribution).** The 2016 10-K
(0001628280-17-001690, filed 2017-02-24) says: "On October 5, 2016, Arch Coal emerged from Chapter 11
and the Plan became effective"; "all shares of our old common stock were canceled and 24,589,834
shares of Class A Common Stock and 410,166 shares of Class B Common Stock ... were distributed to
the secured lenders and to certain holders of general unsecured claims"; and "On August 4, 2015, the
Company effected a 1-for-10 reverse stock split." The confirmed Plan (Exhibit 2.1 to 8-K
0001104659-16-144709, filed 2016-09-15) says "1G Interests in Arch Coal No distribution. Impaired
Deemed to Reject." Claim = 2013-15 annual FCF (OCF 55,742 / -33,582 / -44,367; capex 296,984 /
147,286 / 119,024) + 2016 predecessor Jan 1-Oct 1 (OCF -228,218; capex 82,434), settlement $0.
Explicit PV is negative (-3.2806) vs price 7.03 => overturned. The 2016 successor period belongs to
the new equity. If one wrongly summed 2016 and 2017-22 FCF as a continuing company, it would look
continuation-dependent (0.5869 / 18.9839); that is not the old-share claim. Blocker: terminal branch.

**CNL — supported (cash merger at $55.37).** The 2016 10-K (0001089819-17-000007, filed 2017-02-22)
says that at the effective time of the merger "each outstanding share of Cleco Corporation common
stock ... were cancelled and converted into the right to receive $55.37 per share in cash, without
interest"; the merger was completed April 13, 2016. Claim = 2013-15 annual FCF (OCF 341,690 /
335,169 / 361,022; capex 188,614 / 207,636 / 156,819) + 2016 predecessor Jan 1-Apr 12 (OCF 129,780;
capex 42,392) + $55.37 at 2016-04-13: annual PV 7.4772 + settlement PV 40.8127 = 48.2899 > 42.55.
Omitting the 2016 predecessor stub gives 47.2289, still supported. The post-merger successor
periods (OCF 51,322, capex 144,444, and their later restatement) belong to Cleco Partners, not the
old public shareholder. Blocker: terminal branch.

**DLX — overturned (ten annual 10-Ks; no corporate action).** Ownership had OCF but null capex for
2020-22 because the reported line is "Purchases of capital assets", not a PaymentsToAcquire*
companyfacts tag. First-filed 10-Ks: 2020 = 62,638 (0000027996-21-000033), 2021 = 109,140
(0000027996-22-000078), 2022 = 104,598 (0000027996-23-000060). Explicit 27.1027, continuation
6.6369, total 33.7396 < 36.68 => overturned. Caveat: "Payments for cloud computing arrangements"
(19,426 / 41,547 / 18,649) stays inside reported OCF and is not added to capex; including it as
capex would only lower PV. No split or corporate action between 2013 and 2022.

**ASNA — overturned (Chapter 11; common canceled without distribution).** FY2013-FY2020 10-Ks
(accessions in the evidence JSON), FY2021 Q1 10-Q (0001498301-21-000008, filed 2021-03-03; OCF
-137.0m, capex 2.9m), then a zero-cash terminal stub 2020-11-01..2021-03-05 ending on the Plan
Effective Date. The 2021-03-03 8-K (0001104659-21-031505) says common stock "will be canceled,
released and extinguished without any distribution"; the 2021-03-08 8-K (0001104659-21-032859)
confirms March 5, 2021. The stub makes ten periods, so the existing builder returns resolved;
explicit 0.9303, continuation 0 => overturned. Caveat: no FY2021 Q2/Q3 10-Q or FY2021 10-K was
filed; zero cash to common after Q1 is assumed. The 2019 1-for-20 reverse split is handled by
dividing total FCF by the same 157,491,731 pre-split entry shares used by the preview.

**DST — supported (cash merger at $84; 2-for-1 split before the deal).** Five first-filed 10-Ks
(2013-2017) give OCF 395.2 / 312.5 / 220.2 / 189.1 / 151.9 and capex 102.8 / 113.4 / 111.2 / 60.4 /
78.8 (millions). The 2018-04-16 8-K (0001144204-18-020618) says each share was converted into
"$84.00 per share in cash ... without interest." **The 2017 10-K discloses a two-for-one stock split
paid 2017-06-08**; the $84 is per post-split share, so each pre-split entry share (45,297,344 at
2013-01-30) received the equivalent of **$168.00**. Explicit PV = annual PV 13.8785 + settlement PV
102.2731 = 116.1516 > 64.53 => supported. The split does not change FCF per original entry share.
Without the split adjustment (crediting only $84) the PV would be 65.0151, still > 64.53 but
understated. The 2016 10-K re-presents 2015/2014 capex as 88.9/82.6 after discontinued-operations
reclassification; first-filed 111.2/113.4 is used, and restated 2015 alone would raise PV to about
116.52. The 2018 stub OCF is omitted. Blocker: terminal branch.

**XLS — supported (cash + HRS stock merger; cash-only lower bound).** 2013 and 2014 10-Ks give OCF
310 / 160 and capex 78 / 53 (millions). The 2015-05-29 merger 8-K (0001193125-15-212166) gives
$16.625 cash plus 0.1025 Harris (HRS) shares per Exelis share. Explicit PV 14.8366 credits only the
cash: annual PV 1.5153 + settlement PV 13.3213; the HRS share leg is valued at zero. Because
14.8366 > 11.17, the claim is supported even on this conservative cash-only lower bound. Using the
2014 10-K continuing-operations 2013 figures (OCF 194, capex 76) gives 14.3255, still supported.
The HRS shares are unvalued additional value. Blocker: terminal branch only.

**ESI — overturned (Chapter 7; $0 to common).** 2013 10-K OCF 77.725 / capex 5.147 (4.468 + 0.679
facility line), 2014 10-K OCF 136.777 / capex 6.092, 2015 10-K OCF 76.710 / capex 7.405, and H1-2016
Q2 10-Q OCF 5.587 / capex 1.022 (all millions). The 2016-09-16 Chapter 7 filing is in the 8-K of
2016-09-19 (0000922475-16-000088); settlement $0. Explicit PV 9.6760 vs price 15.95 => overturned.
Caveats: no FY2016 Q3 10-Q or 10-K was filed; $0 to common is assumed and no trustee distribution
report was found in SEC submissions. The 2015 selected-data table shows 6,586 while the cash-flow
statement and MD&A say 7,405; using 6,586 gives 9.7027, still overturned. Blocker: terminal branch
plus the $0 stub.

## Reconciliation and gate advisory

The helper's `--check` output:

- Baseline before: 17 positive, 10 resolved, 7 unresolved; supported 1 / overturned 5 / continuation 4.
- Baseline after these 7: 17 resolved, 0 unresolved; supported 4 (MDP, CNL, DST, XLS) / overturned 9
  (UFS, ENDP, KBR, OSK, UVV, ACI, DLX, ASNA, ESI) / continuation 4 (DECK, FICO, JNS, STRA);
  primary (overturn) rate 9/17 = **0.5294**.
- If the same ticker outcomes are also applied to candidate rows (ASNA, DST, XLS are candidate signals):
  candidate goes from 13 signals (1/6/3/3, 0.6000) to 13 resolved (3 supported / 7 overturned /
  3 continuation, 0.5385). `economicMargin` becomes **-0.0090** (still < 0.02).
- Paired (v3 status ok and v4 pointEstimateAllowed) bootstrap after: 25 clusters, estimate -0.0385,
  lower95 **-0.1154**, upper95 0 => oneSidedConfidence still fails. All-resolved sensitivity:
  41 clusters, estimate -0.0090, lower95 -0.1572.
- If only the 10-row-compatible outcomes count (DLX, ASNA): baseline 12 resolved (1/7/4/5,
  0.5833), candidate 11 resolved (1/7/3/2, 0.6364), economicMargin **-0.0530**.
- **maximumMissedOpportunityRegression after full repair = 0.20 -> fails** (threshold 0.05):
  supported outcomes become CNL, DST, XLS, THG, MDP (n=5); the candidate misses CNL and THG
  (2/5 = 0.40), the baseline misses THG only (1/5 = 0.20). CNL is supported but is not a V4 candidate
  signal. The modelMetric resolved-non-signal sensitivity is 2/28 vs 1/24 = 0.0298 (would pass), but
  the audit's passed flag is computed from commonOpportunityRegressionRaw only.
- Gate tally with full evidence applied consistently: pass 3 (minimumResolvedSignals,
  maximumUnresolvedShare, minimumPaired); fail 4 (economicMargin, oneSidedConfidence,
  maximumMissedOpportunityRegression, comparisonCoverageSizing); pending 3 (maximumRefusalRate,
  maximumSubgroupOverturnRegression, minimumSectorSignals).
- 10-row-only scenario (DLX, ASNA): missed-opportunity stays 0 (supported outcomes THG, MDP);
  paired 23 clusters, estimate -0.0364, lower95 -0.1190; gate tally pass 4 / fail 3 / pending 3.
- `comparisonCoverageSizing` is entry-only and unchanged (51 vs 100; shortfall -49).
  **The verdict remains not-full-go under every scenario tested here.**

## Does this change the verdict?

No. Full evidence gives baseline 0.5294 vs candidate 0.5385 => economicMargin -0.0090 (fail) and
oneSidedConfidence lower95 -0.1154 (fail); it also makes maximumMissedOpportunityRegression fail at
0.20 because CNL is supported but is not a candidate signal. If the lead counts only the
10-row-compatible outcomes (DLX, ASNA), the pre-existing missed-opportunity pass is preserved,
economicMargin is -0.0530, and the verdict is still not-full-go. In both cases the entry-only
comparisonCoverageSizing gate remains -49 short, and the three pending gates are unchanged.

## Provenance

Every figure is cited by accession, filing date, URL, and source-document SHA-256 in
`midcap-400-baseline-claim-paths-2013.json` (all 39 cited URLs are hashed). SEC companyfacts for the
seven CIKs were downloaded 2026-12-17 with User-Agent `ValueProbeResearch research@example.com`.
Values were read from the filing text; ASNA's 2015-2019 values are the annual 10-K facts in SEC
companyfacts (accessions listed) and were cross-checked against the adjacent 10-K MD&A / FY2020
10-K. No data was fabricated and no existing track artifact or threshold was edited.
