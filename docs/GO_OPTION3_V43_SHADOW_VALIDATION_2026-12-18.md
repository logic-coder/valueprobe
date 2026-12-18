# Option 3 V4.3 — evidence synthesis and shadow-validation opening (round 27)

**Status: shadow validation open for observation only. Production remains V3. This is not a pre-registered gate pass and does not change any previous decision.**

## What the evidence now says

Across seven mature development/replication cohorts, V4.3 `bothMargin10` has a positive point difference (V3 overturn rate minus candidate overturn rate) in **7 of 7** samples:

| sample | clusters | difference | bootstrap lower95 | safety gates |
|---|---:|---:|---:|---|
| 2014 MidCap | 34 | +.0511 | −.0588 | development |
| 2015 MidCap v2 | 68 | +.0422 | −.0301 | development |
| SPY 2015-09-30 | 66 | +.0043 | −.0650 | development |
| SPY 2014-03-31 | 70 | +.0960 | +.0143 | development |
| SPY 2013-09-30 | 38 | +.0899 | −.0048 | all pass |
| SPY 2015-03-31 | 45 | +.0530 | −.0222 | all pass |
| SPY 2016-03-31 | 49 | +.0648 | −.0045 | all pass |

The last three cohorts were pre-registered confirmations of V4.3; each passed every safety gate but the strict pre-registered primary (`lower95>0`) fell just short. A descriptive inverse-variance combination gives pooled difference +0.053 (SE .0185, z 2.87), but the cohorts overlap by issuer, so this is not independent evidence and is not a substitute for the pre-registered primary.

## Shadow-validation opening decision

- Candidate unchanged: `anchoredCoverageV4.3-bothMargin10` — signal only when V3 margin ≥.10 and anchored coverage margin ≥.10.
- `scripts/research/v4-option3-v43-shadow-decision.json` records status `shadow-validation-open`: prospective, non-production shadow observation only. Production V3 is untouched.
- Current snapshot (2026-12-13, 1,119 names, 907 valued): **138 V4.3 shadow signals**, 88 of them point-estimate allowed. A row-level ledger is in `scripts/research/v4-option3-v43-shadow-snapshot-2026-12-13.json`.
- The seven-cohort numerical synthesis is in `scripts/research/v4-option3-v43-evidence-synthesis.json`.

## Exit criteria (still required)

1. A new independent pre-registered cohort must meet the primary (point estimate >0 **and** one-sided 95% lower bound >0) and all safety gates.
2. Independent review sign-off and a documented rollback path; shadow observation does not replace that read.
3. No threshold, cohort, denominator or candidate changes after this point. Per-cohort failures remain failures and are not relabelled.

Shadow observation is a low-risk way to keep collecting evidence while V3 stays the official baseline. It is **not** full replacement and does not close the goal.


## Round 28 addendum — eighth sample

SPY 2012-09-30 was pre-registered for the same V4.3 rule: 147 v3 estimates, 59 v3 signals, 42 candidate signals, 37 resolved, 17 overturned => .4595 vs V3 .4717 (53 resolved, 25 overturned); difference +.0122, bootstrap lower95 −.0629. economicMargin (.0122<.02) and missed-opportunity regression (.1538>.05) also failed. The sample is closed and retained V3. Synthesis is now 8/8 positive point differences but pooled naive z is 2.77; the for-cause shadow observation continues.


## Round 29 addendum — first formal gate pass (SPY 2013-03-31)

The SPY 2013-03-31 pre-registered cohort gave V4.3 a primary difference of +0.0855 with bootstrap lower95 +0.0060 (46 clusters; 30 resolved candidate signals, 17 overturned, .5667 vs V3 .6522, 46 resolved, 30 overturned). All nine safety gates passed. Per the registered rule the decision is **shadow**. Shadow validation is now formally active; production stays V3 until shadow and independent review succeed.
