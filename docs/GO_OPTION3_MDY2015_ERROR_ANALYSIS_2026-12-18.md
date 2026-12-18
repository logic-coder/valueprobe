# 2015 MDY failure error analysis (development, 2026-12-18)

The one-shot anchoredCoverageV4 result was a NO-GO (retain V3). This is now development evidence for the next candidate iteration.

## Signal decomposition

- anchored signals: 75; V3 signals: 99.
- overlap: 73 (18 overturned / 11 supported / 18 continuation-dependent / 26 insufficient).
- V3-only signals dropped by anchored: 26 (8 overturned / 2 supported / 7 continuation-dependent / 9 insufficient).
- anchored-only signals: 2 (1 overturned / 1 continuation-dependent).
- anchored V4-point signals: 56; resolved 40 (15 overturned, 7 supported, 18 continuation) → overturn rate .3750.
- anchored V3-fallback signals: 25; resolved 14 (7 overturned, 4 supported, 3 continuation) → overturn rate .5000.
- V4-point estimates only (no V3 fallback): 56 signals, unresolved 16/56=.2857 (still just above .25), overturn 15/40=.375.

## Why it failed

- primary difference (V3 0.40625 − anchored 0.38775) = +.0185; signal-bearing resolved union 66; bootstrap lower95 = −.0456.
- unresolvedShare 26/75=.3467 > .25.
- economicMargin .0185 < .02.
- refusal on the registered 400-entry roster = (400−196)/400=.51; quote-matched-235 sensitivity .166.
- V3+5% baseline has 93 signals / 60 resolved / overturn rate .4167.

## Threshold development grid (anchored rule, 2015 MDY only; not confirmation)

| threshold | signals | resolved | overturned | overturn rate | unresolved |
|---|---:|---:|---:|---:|---:|
| .05 | 75 | 49 | 19 | .3878 | .347 |
| .075 | 71 | 45 | 16 | .3556 | .366 |
| .10 | 65 | 44 | 15 | .3409 | .323 |
| .15 | 56 | 38 | 14 | .3684 | .321 |
| .20 | 48 | 32 | 12 | .3750 | .333 |

At 10% anchored overall, overturn rate improves to .3409, but unresolved remains .323. A higher threshold alone does not fix coverage.

## Immediate hypotheses for V4.1

1. The V4 point-signal cohort is better (overturn .375) than the V3-fallback group (.500); try a stricter acceptance rule for V3 fallback (e.g. larger hurdle) while retaining V4 point signals.
2. Resolve more outcome coverage through the pre-registered outcome method rather than changing denominators; unresolvedShare is the dominant blocker.
3. Compare to V3+5% baseline, not raw V3.
