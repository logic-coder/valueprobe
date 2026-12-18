# anchoredCoverageV4 — official 2015 release sample overlay preview

Date: 2026-12-18
Status: diagnostic overlay on the already-unsealed 2015 release sample; not a new independent confirmation.

Used the frozen row-level 2015 release outcome score to compute the anchoredCoverageV4 signal: if symmetricBlend comparability is comparable use its fairValue, otherwise the v3 fairValue.

- Anchored signals: 31; classification 2 supported / 5 overturned / 1 continuation-dependent / 23 insufficient-evidence.
- Anchored unresolvedShare: 23/31 = 0.7419 → FAIL (threshold 0.25).
- Anchored resolved signals: 8 (>=7).
- Anchored primary rate 0.6250 vs v3 baseline 0.7273; economicMargin +0.1023.
- Paired clusters: 8; paired estimate 0 (does not meet minimumPaired 20).
- 81 of 194 symmetricBlend rows were comparable; 42 scenario, 66 null, 5 non-comparable.

Conclusion: applying the coverage-first fallback to the old 2015 release sample adds signals but does not repair its outcome coverage. This is consistent with the previously known 2015 release-sample failures.

Artifact: `scripts/research/v4-evidence/v4-release-2015-anchored-coverage-preview.json`
Script: `scripts/research/v4-release-2015-anchored-preview.mjs`
