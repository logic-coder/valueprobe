# First-principles reassessment — MidCap V4 full GO (2026-12-18)

## What the user actually needs

1. A valuation product whose decisions can be trusted when the evidence is uncertain.
2. A fast, low-regret shipping decision: keep the useful corrections already live, and earn the right to replace the baseline only when a candidate is better.
3. An architecture that does not burn time turning epistemic uncertainty into gate-shaped paperwork.

## Mis-framings to correct

- **Goal vs means**: 'full GO' is a governance procedure, not the outcome. The outcome is better valuation decisions. A scientifically honest NO-GO that keeps the live correctness fixes is not failure.
- **Symptom vs cause**: too many unpushed commits was a symptom of an open-ended research loop; squashing commits did not create a stopping rule. The loop is now producing claim-path and gate repairs faster than it produces evidence about the candidate.
- **Evidence completeness vs evidence quality**: after the MidCap outcomes were seen, we added terminal claim paths and baseline repairs. These can be defensible, but they are post-outcome choices. With 13 V4 signals and 17 V3 signals, one classification change flips the primary-rate difference by about 0.10. The sample is underpowered and the repairs are researcher degrees of freedom. Do not call the result a clean confirmatory GO.
- **Plumbing vs product**: the frozen candidate loses on economic margin (-0.10 frozen; -0.009 with favorable full baseline repair), one-sided confidence (lower95 -0.1389 / -0.1154), and comparison coverage (-49, allowed -5). Outcome repairs can at best move the verdict; they cannot make V4 a better model. The structural defect is candidate design: only 51 of 100 V4 outputs are point-estimate comparable versus 100 V3 outputs, and V4 swaps V3's continuation-dependent DECK for overturned SON.
- **Object confusion**: the live site's 'V4' includes production correctness fixes already deployed to main; the full-GO candidate is the frozen research object `symmetricBlend` / `v4-shadow-12`. Decide which object is being promoted before invoking another gate.

## Top-3 convergence options (from first principles)

1. **Low-regret decision now (recommended)**: declare the frozen V4 research candidate NO-GO for full replacement, keep the independently defensible production fixes already live, freeze further outcome repairs, and stop. Preserve a shadow evaluation only; do not spend another release decision on this candidate.
2. **One-shot sealed verdict (if full GO is still desired)**: unify the evidence (apply the V3 baseline repairs and the v4 claim paths consistently), freeze every outcome and the candidate now, and hand the sealed artifact to a non-implementer for one independent score. Precommit: all gates pass -> GO; any fail -> stop, no threshold or evidence rescue. Any new evidence after this is a new development cycle, not the same confirmatory sample.
3. **Coverage-first candidate redesign + fresh sample**: build a V3-anchored candidate that fixes the structural 51/100 point-coverage gap and preserves V3 continuation-dependent signals (e.g. use V3 when V4 is not point-comparable), freeze a new candidate version, and test on a new decision date. This is the only credible path to a real future GO; it needs a new sample because MidCap outcomes are now known.

## Immediate stop rules

- No more outcome claim paths, gate thresholds, or baseline repairs on the current MidCap sample.
- Treat current MidCap evidence as development/diagnostic, not an untouched confirmatory seal.
- Next engineering work must target candidate coverage or a clean independent score, not another gate view.
