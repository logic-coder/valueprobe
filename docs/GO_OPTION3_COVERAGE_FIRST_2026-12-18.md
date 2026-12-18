# Option 3 — coverage-first V4 candidate prototype (2026-12-18)

Status: development simulation only. MidCap outcomes were already observed; this is not a fresh confirmatory test.

## Candidate

`anchoredCoverageV4` / policy version `v4-coverage-anchor-1`

- If `v4.pointEstimateAllowed === true`, use the frozen V4 value.
- Otherwise use the frozen V3 value as the fair-value anchor (V3-anchor fallback). This restores comparison coverage from 51/100 to 100/100.
- Issue an entry signal only when `(anchoredValue - price) / anchoredValue >= 5%` (margin-of-safety hurdle).
- The 5% hurdle is selected on MidCap development outcomes; the 5%–12% grid is a plateau with the same 15 signals. It still needs a fresh sample.

## MidCap development result (with the SEC baseline outcome repairs applied consistently)

- 15 signals: 4 supported / 7 overturned / 4 continuation-dependent; 0 unresolved.
- primaryRate 0.4667 vs V3 0.5294 → economicMargin +0.0627 (pass).
- Paired bootstrap: 41 clusters, estimate +0.0627, lower95 0.0000, upper95 +0.15 → oneSidedConfidence on the boundary (pass).
- comparisonCoverage shortfall 0 (candidate point estimates 100 vs baseline 100).
- maximumMissedOpportunityRegression 0; minimumPaired 41; minimumResolvedSignals 15; maximumUnresolvedShare 0.
- Stage3 subgroup under SEC SIC-division grouping: **PASS** — Manufacturing is the only powered subgroup (6 resolved signals), regression −0.0714; all 8 leave-one-out cells within −0.05. (Current-SEC SIC snapshot; sector taxonomy not preregistered.)
- Pending: maximumRefusalRate formal denominator. Proxy refusal share = 28/128 = 0.2188 ≤0.25.

## Caveats

- Everything here is post-outcome development; it cannot be called confirmatory.
- The baseline overlay uses the terminal claim classifications from v4-midcap-baseline-repair.mjs --check.
- One-sided confidence lower bound is exactly 0; not a comfortable margin.

Repro: npx vite-node --script scripts/research/v4-midcap-anchored-candidate-preview.mjs --check

