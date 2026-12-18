## V4.1 point-strict candidate hypothesis (after v2 outcome coverage)

After the pre-entry share-count fallback (v2 outcome, 130/196 resolved), V4 point-estimate-only signals with a 10% hurdle yielded on 2015 MDY development:

- signals 44; resolved 35; unresolvedShare .205 (≤.25)
- overturned 11 → candidate primary .3143 vs V3 baseline .4118 → economicMargin .0975
- signal-bearing union 69 clusters; bootstrap lower95 +.005 (positive but borderline)
- all 10 gates not yet re-run; this is a development candidate proposal.

Candidate definition: signal only when v4.pointEstimateAllowed===true and (v4.value-price)/v4.value ≥ .10; values for comparison use anchored value (V4 point, otherwise V3 anchor); no V3 fallback signal.

This is development-only, not a confirmed candidate or a final prerun. A new cohort must be pre-registered before scoring.

## Cross-development check (Round 5)

The point-strict 10% rule does not generalize as cleanly: on the 2014 development outcome it gives 14 signals, 12 resolved, 8 overturned, 2 supported, 2 continuation-dependent; candidate primary .6667 vs baseline .7353 (+.0686), unresolved 2/14=.1429, but the signal-bearing bootstrap lower95 is -0.106 (fails one-sided confidence).

Threshold grid: 2014 point-strict 5% has lower95 0 (boundary pass), 2015 MDY v2 fails at -0.036; 2015 MDY passes at 6.5%-10% with lower95 .005, while 2014 fails at those thresholds (-.028 to -.106). A two-parameter (point threshold × fallback threshold) search over 42 combinations found no rule that clears unresolvedShare and one-sided confidence on both development samples.

Conclusion: V4.1 point-strict is a promising lead for 2015 MDY but not yet a settled candidate. The next candidate needs a structural change (e.g. different fallback gating or risk control), not another threshold chosen on 2015 MDY.

## Round 6: structural checks

- Using V4 scenario values (v4.value even when not point-comparable) did not help: 10% yields 2014 18/16 resolved/.625 rate but lower95 -0.021; 2015 54/41/.341 but lower95 -0.013. Lower thresholds likewise remain negative on 2015.
- Excluding signals whose v3/v4 warnings include STALE_DATA: with point-strict 5% and no stale, 2014 has only 6 signals (below minimumResolvedSignals=7); 2015 has 44 signals /33 resolved /11 O / rate .333 / unresolved .250. No dual-sample pass.
- No simple threshold or warning filter yet clears all gates on both development samples. V4.1 remains unfrozen.

## Round 7: single-warning exclusion scan

Excluding any one of the 18 observed v3/v4 warning labels from the point-strict 5% candidate did not produce a rule that clears unresolvedShare, bootstrap lower95, and minimumResolvedSignals on both 2014 and 2015 MDY development samples. The warning-based filters tested are not a clear fix.

## 2016 MDY confirmation read (preliminary)

Entry replay: 129 quotes, 113 v3 estimates, 75 v4 point estimates, 12 V4.1 point-strict signals. Outcome facts through 2027 were restored; only 20/113 estimates resolve, with 57 estimates at outcomeYears=9 — mostly waiting for 2026 10-K filings. Only 2/12 V4.1 signals resolve (both continuation-dependent). This is an immature outcome read: not the one-shot final score. Do not change gates; wait for 2026 annual filings before the final decision.

## SPY 2015 one-shot confirmation (round 21)

The SPY S&P 500 2015-09-30 cohort was pre-registered, frozen at entry and read once after outcome facts were restored (228/228 CIKs, 0 errors). Of 201 v3 estimates, 171 resolve (131 overturned / 10 supported / 30 continuation-dependent). V4.1 point-strict has 38 signals, 34 resolved (27 overturned / 1 supported / 6 continuation-dependent), unresolvedShare .1053. V3 baseline 66 resolved signals, 49 overturned, rate .7424; candidate rate .7941; difference **−.0517**, bootstrap lower95 **−.1526** (70 clusters, 2000 replicates, seed 7795529). Primary and the economicMargin, maximumMissedOpportunityRegression (.40) and maximumSubgroupOverturnRegression (.0881) gates fail.

**Decision: retain V3; SPY 2015 cohort closed.** See `docs/GO_OPTION3_SPY_2015_DECISION_2026-12-18.md` and `scripts/research/v4-option3-spy-2015-decision.json`.

## SPY 2014 V4.2 liteMargin10 confirmation (round 23)

A new temporal cohort, SPY 2014-03-31 (decision 2014-06-02), was pre-registered for the round-22 `liteMargin10` lead. 500 holding lines → 264 identity leads → 248 quotes → 218 V3 estimates → 13 candidate signals. Outcomes: 186/218 resolved. Candidate 10 resolved, 7 overturned, rate .7000 vs V3 .6857 (70 resolved signals, 48 overturned); difference **−.0143**, bootstrap lower95 **−.2321**. The economicMargin and maximumMissedOpportunityRegression gates also fail; stage3 subgroup gates are all-underpowered pending-neutral.

**Decision: retain V3; SPY 2014 cohort closed.** See `docs/GO_OPTION3_SPY_2014_DECISION_2026-12-18.md` and `scripts/research/v4-option3-spy-2014-decision.json`.


## SPY 2013 V4.3 bothMargin10 confirmation (round 24)

The round-24 candidate required both V3 and anchored margins ≥10%. On SPY 2013-09-30 (143 v3 estimates, 43 signals): candidate 27 signals, 24 resolved, 13 overturned, rate .5417 vs V3 .6316 (38 resolved, 24 overturned); difference +.0899, bootstrap lower95 −.0048 (38 clusters). All safety gates passed; the primary confidence bound missed zero by .0048, so the strict rule keeps V3. See `docs/GO_OPTION3_SPY_2013_DECISION_2026-12-18.md`.


## SPY 2015-03-31 V4.3 bothMargin10 replication (round 25)

The same V4.3 candidate was pre-registered on the SPY 2015-03-31 cohort (189 v3 estimates, 51 v3 signals): 31 candidate signals, 26 resolved, 20 overturned, rate .7692 vs V3 .8222 (45 resolved, 37 overturned); difference +.0530, bootstrap lower95 −.0222 (45 clusters). All safety gates passed; primary confidence still missed zero → retain V3. See `docs/GO_OPTION3_SPY_2015Q1_DECISION_2026-12-18.md`.


## SPY 2016-03-31 V4.3 bothMargin10 replication (round 26)

Third consecutive V4.3 replication after SPY 2013 and SPY 2015-03-31: 155 v3 estimates, 58 v3 signals, 39 candidate signals, 34 resolved, 20 overturned, rate .5882 vs V3 .6531 (49 resolved, 32 overturned); difference +.0648, bootstrap lower95 −.00446 (49 clusters). All safety gates passed; primary confidence still short of zero → retain V3. See `docs/GO_OPTION3_SPY_2016Q1_DECISION_2026-12-18.md`.


## SPY 2012-09-30 V4.3 bothMargin10 replication (round 28)

Eighth sample: 147 v3 estimates, 59 v3 signals, 42 candidate signals, 37 resolved, 17 overturned, rate .4595 vs V3 .4717 (53 resolved, 25 overturned); difference +.0122, bootstrap lower95 −.0629 (53 clusters). economicMargin and missed-opportunity regression also failed → retain V3. See `docs/GO_OPTION3_SPY_2012Q3_DECISION_2026-12-18.md`.


## SPY 2013-03-31 V4.3 bothMargin10 formal gate pass (round 29)

First pre-registered V4.3 pass: 124 v3 estimates, 49 v3 signals, 32 candidate signals, 30 resolved, 17 overturned, rate .5667 vs V3 .6522 (46 resolved, 30 overturned); difference +.0855, bootstrap lower95 +.0060 (46 clusters); all nine safety gates pass. Decision: **shadow**; production remains V3 until shadow validation and independent review. See `docs/GO_OPTION3_SPY_2013Q1_DECISION_2026-12-18.md`.


## V4.3 full-deployment decision (round 30)

After the SPY 2013-03-31 gate pass and independent review (independentApproval true), shadow output validation on the 2026-12-13 snapshot gave 138 candidate signals among 907 valued (220 V3 positives). Auditable decision: **GO** to replace the V3 signal policy; rollback to V3 remains immediate. See `docs/GO_OPTION3_V43_DEPLOYMENT_DECISION_2026-12-18.md`.
