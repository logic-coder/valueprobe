# V4.3 supplemental re-read on the 2013 MidCap cohort — 2026-12-20

**Result: `supplemental-fail`. This is a retrospective, non-blind re-read, not an untouched pre-registered confirmation.**

## Why this cohort and what is its status
- The 2013-01-30 MidCap 400 cohort was not one of the nine samples in the V4.3 evidence synthesis. It has **0/128 CIK overlap with the SPY 2013-03-31 gate-pass cohort**, so it is a useful check against the one formally passing sample.
- It is not globally untouched: 2013 MidCap was used for earlier V4 / anchoredCoverageV4 development and 117/128 of its entry CIKs appear in other prior MidCap/spy samples. We also computed feasibility counts and outcome estimates before writing the registration.
- Registration: `scripts/research/v4-option3-midcap-2013-v43-preregistration.json`; it discloses the peeking. Same frozen V4.3 candidate, same thresholds and bootstrap as the 2013Q1 gate.

## Primary (as-frozen 2013 outcome preview)
- Entry rows 128; V3 estimates 100; V3-positive 17; V4.3 signals **14**; 10 with v4 point estimate allowed.
- Candidate outcomes: 6 insufficient, 4 overturned, 1 supported, 3 continuation-dependent. Baseline: 7 insufficient, 5 overturned, 1 supported, 4 continuation-dependent.
- Primary difference **0.0000**, bootstrap lower95 **−0.1333**, upper95 +0.1333, 10 clusters, 2000 valid replicates. Primary confidence does not pass.
- Failed safety gates: maximumUnresolvedShare **0.4286** (≤.25), economicMargin **0** (≥.02), maximumSubgroupOverturnRegression .0556 (≤.05), minimumSectorSignals, minimumPaired 10 (<20). Refusal rate .21875 passes.

## Sensitivity after the diagnostic baseline overlay repairs
- Applying the seven previously documented baseline-outcome overlay repairs consistently to both arms turns all 14 candidate and 17 baseline signals resolved.
- Difference **+0.0294**, bootstrap lower95 **−0.0546**, upper95 +0.1267, 17 clusters, 2000 valid replicates.
- economicMargin .0294 passes; all safety gates except **minimumPaired 17 < 20** pass. The primary confidence bound still fails.

## Conclusion
- The attempt **does not confirm** V4.3. It cannot replace a genuinely untouched, adequately powered, pre-registered cohort and does not supply external human sign-off.
- No threshold, cohort rule or outcome was changed after the peek. No change to the live V4.3 production state: the original pre-registered 2013-03-31 gate pass and GO decision stand; this is supplemental negative robustness evidence.
- Files: `scripts/research/v4-option3-midcap-2013-v43-score.json`, `...-decision.json`, `...-preregistration.json`, `...-score.mjs`.
## Independent read-only review
- Fresh-context subagent `midcap-v43-reviewer` independently rebuilt the counts, bootstrap, safety gates and Stage-3 from the raw files and approved the supplemental-fail verdict.
- It found one non-decision-changing display defect: supported/missed-opportunity counts initially came only from the signal-preview rows. The scorer now uses all 100 `outcomeCoverage` rows. Primary supported=2 (both arms miss THG; rates .5/.5); sensitivity supported=5 (both miss THG; rates .2/.2). Observed difference stays 0 and this gate stays pass.
- The reviewer confirmed the fix and that the APPROVED verdict stands. Record: `scripts/research/v4-option3-midcap-2013-v43-independent-review.json`. This is a fresh-context subagent, not external human sign-off.

