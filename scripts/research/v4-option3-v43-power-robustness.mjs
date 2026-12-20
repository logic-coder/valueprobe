/* eslint-disable no-loss-of-precision */
import fs from 'node:fs'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const es = read('scripts/research/v4-option3-v43-evidence-synthesis.json')
const gate = read('scripts/research/v4-option3-spy-2013q1-decision.json')

// Acklam inverse normal CDF, used only for the planning approximations below.
function z (p) {
  const a = [-39.69683028665376, 220.94606301543498, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  if (p <= 0.97575) { const q = p - 0.5; const r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1) }
  const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
}
function erf (x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y }
const normCdf = (x) => 0.5 * (1 + erf(x / Math.sqrt(2)))

const alpha = 0.05
const za = z(1 - alpha)
const gateSample = es.samples.find((x) => x.sample === 'spy-2013q1')
const se0 = gateSample.bootstrapSd
const delta = gate.primaryEstimand.estimate
const n0 = gate.primaryEstimand.clusters
const powerAt = (d, se) => normCdf(d / se - za)
const reqN = (p) => Math.ceil(n0 * (se0 * (za + z(p)) / delta) ** 2)
const mult = [1, 1.5, 2, 2.5, 3, 4]
const scenarios = [
  { name: 'passing_gate_point_estimate', delta },
  { name: 'naive_inverse_variance_pooled', delta: es.naiveInverseVariance.pooledDifference },
  { name: 'midcap_repaired_sensitivity', delta: 0.02941176470588236 },
]
const curve = mult.map((m) => ({ clusters: Math.round(n0 * m), se: se0 / Math.sqrt(m), powerIfDeltaObserved: powerAt(delta, se0 / Math.sqrt(m)) }))
const samples = es.samples
const ws = samples.map((s) => 1 / (s.bootstrapSd * s.bootstrapSd))
const leaveOneOut = samples.map((s, i) => {
  const w = ws.reduce((a, b) => a + b, 0) - ws[i]
  const mu = samples.reduce((a, x, j) => a + (j === i ? 0 : x.difference * ws[j]), 0) / w
  return { excluded: s.sample, z: mu / Math.sqrt(1 / w) }
})

const out = {
  schemaVersion: 1,
  role: 'anchoredCoverageV4.3-power-robustness',
  at: new Date().toISOString(),
  inputs: {
    evidenceSynthesis: 'scripts/research/v4-option3-v43-evidence-synthesis.json',
    gateDecision: 'scripts/research/v4-option3-spy-2013q1-decision.json',
    gateEstimate: delta,
    gateBootstrapSd: se0,
    gateClusters: n0,
  },
  findings: {
    positivePointSamples: es.positiveSamples,
    totalSamples: es.totalSamples,
    samplesWithLower95Positive: es.samples.filter((s) => s.lower95 > 0).length,
    gateLower95: gate.primaryEstimand.lower95,
    gateUpper95: gate.primaryEstimand.upper95,
    naiveInverseVariance: es.naiveInverseVariance,
    naiveCaveat: 'The nine cohorts overlap by issuer and are not independent; this pooled z is optimistic and descriptive only.',
  },
  approximateNormalPower: {
    assumptions: [
      'one-sided alpha .05',
      'true difference equals the 2013Q1 point estimate .085507',
      'bootstrap SD .0511 treated as sampling SE',
      'independent future clusters',
      'same design/mix; ignores safety gates and bootstrap skew',
    ],
    clustersAtGate: n0,
    powerIfGateEffectTrue: powerAt(delta, se0),
    clustersFor80PctPower: reqN(0.8),
    clustersFor90PctPower: reqN(0.9),
    deltaNeededFor80PctAt46: (za + z(0.8)) * se0,
    curve,
  },
  scenarioPowerAt46Clusters: scenarios.map((x) => ({ ...x, se: se0, power: powerAt(x.delta, se0) })),
  leaveOneSampleOutNaive: { caveat: 'Leave-one-out weighted z is descriptive; overlap still prevents treating samples as independent.', minZ: Math.min(...leaveOneOut.map((x) => x.z)), maxZ: Math.max(...leaveOneOut.map((x) => x.z)), allExcludedZ: leaveOneOut },
  interpretation: [
    'The gate pass is marginal: lower95 +0.0060. With its own effect and SE, an independent future cohort of the same size would clear the primary confidence only about half the time.',
    'Adequate independent confirmation needs on the order of 102 baseline signal-bearing clusters at 80% power or about 141 at 90% if the observed effect is true. This is a planning approximation, not a new gate.',
    'Sample overlap makes naive pooled confidence optimistic; no post-hoc reweighting changes the original pre-registered gate.',
  ],
}
fs.writeFileSync('scripts/research/v4-option3-v43-power-robustness.json', JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(out.approximateNormalPower, null, 2))
