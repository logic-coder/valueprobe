# V4.1 development exploration after 2015 MDY failure (2026-12-18)

The 2015 MDY sample is now development evidence. This note records candidate-improvement exploration, not a new confirmation.

## Threshold grid: anchored rule with stricter V3 fallback only

| fallback threshold | 2014 signals / resolved / overturn rate | 2015 MDY signals / resolved / overturn rate |
|---|---:|---:|
| 5% | 29 / 27 / .6296 | 75 / 49 / .3878 |
| 10% | 27 / 25 / .6400 | 71 / 48 / .3750 |
| 15% | 25 / 23 / .6087 | 68 / 46 / .3696 |
| 20% | 24 / 22 / .6364 | 64 / 43 / .3488 |

2015 MDY unresolvedShare stays .324-.347 for all these thresholds; 2014 remains well below .25. Threshold alone does not fix coverage.

## V4 point-only hypothesis

Using only V4 point-estimate signals at 5% margin: 50 signals, 35 resolved, 12 overturned, rate .3429, unresolvedShare .3000 (2015 MDY). At 12.5%: 42 signals, 30 resolved, 9 overturned, rate .3000, unresolvedShare .2857; on 2014 at 12.5%: 12 signals, 10 resolved, 7 overturned, rate .7000, unresolved .1667. This improves overturn rate but the 2015 unresolvedShare is still just above .25 and full point-only comparison coverage may fail the comparisonCoverage gate (V4 point estimates only 122/196).

## Coverage clue

Seven anchored unresolved tickers — AMCX, DKS, HUBB, MSM, NSR, PRI, SM — are classified `no-facts-or-shares` (outcomeYears 0). Facts exist and their v3Forecasts are ok, but the pre-entry `dei:EntityCommonStockSharesOutstanding` series is empty or only old for them. Recovering entryShares for these seven would reduce unresolved 26→19 (19/75=.2533), still just above .25; at least one more unresolved outcome is also needed.

## Next candidate shape

- Preserve V4 point-estimate signal when point comparable.
- Consider stricter V4 point threshold or selective fallback.
- Fix entryShares extraction from evidence available before decision date (not lookahead); this is a prerequisite for the next pre-registered sample.
- Do not count this development grid as confirmation.

## Round 2 update: pre-entry weighted-share fallback

Using pre-entry `CommonStockSharesOutstanding` / `WeightedAverageNumberOfSharesOutstandingBasic` only when `dei:EntityCommonStockSharesOutstanding` is absent (v2 development outcome file) resolves 8 more of 196 estimates: resolved 122→130, unresolved 74→66. Anchored resolved 49→53, unresolved 26→22, unresolvedShare .3467→.2933. Anchored classification becomes 21 overturned / 12 supported / 20 continuation-dependent / 22 insufficient-evidence; baseline resolved 68 with primary 28/68=.4118 and anchored primary 21/53=.3962, economicMargin .0155 (<.02). Still a NO-GO on the closed sample; this is development only.
