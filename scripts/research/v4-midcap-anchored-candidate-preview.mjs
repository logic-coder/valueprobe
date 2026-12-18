import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { evaluateStage3SubgroupGate } from './v4-stage3-subgroup.mjs'

// Development simulation of the coverage-first candidate. MidCap outcomes were
// already observed, so this is a development preview, not a fresh confirmation.
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const registration = read('./v4-confirmatory-preregistration-2013-midcap-v4.json')
const entries = read('./v4-evidence/midcap-400-v4-entry-replay-2013.json')
const preview = read('./v4-evidence/midcap-400-v4-outcome-preview-2013.json')
const overlay = read('./v4-evidence/midcap-400-baseline-outcome-overlay-2013.json')
const sectorMap = read('./v4-evidence/midcap-400-sector-map-2013.json')
const decisionAt = registration.universe.decisionAt
assert.equal(entries.decisionAt, decisionAt)
assert.equal(preview.decisionAt, decisionAt)
assert.equal(overlay.decisionAt, decisionAt)
const MARGIN_PCT = 5
const candidate = { id: 'anchoredCoverageV4', policyVersion: 'v4-coverage-anchor-1', signalRule: 'anchoredValue must exceed price by >=5% margin of safety', parameterStatus: 'selected on MidCap development outcomes; requires fresh sample' }
const classification = new Map(preview.outcomeCoverage.map((r) => [r.ticker, r.classification]))
for (const [ticker, value] of Object.entries(overlay.classifications)) classification.set(ticker, value)
const v3Signal = (row) => row.v3?.status === 'ok' && Number(row.price) > 0 && row.v3.value > row.price
const rows = entries.rows.map((entry) => {
  const useV4 = entry.v4?.pointEstimateAllowed === true
  const anchoredValue = useV4 ? entry.v4?.value : entry.v3?.value
  const anchoredOk = Number.isFinite(anchoredValue) && anchoredValue > 0 && (useV4 || entry.v3?.status === 'ok')
  const marginPct = anchoredOk && entry.price > 0 ? Number((((anchoredValue - entry.price) / anchoredValue) * 100).toFixed(4)) : null
  const signal = anchoredOk && marginPct !== null && marginPct >= MARGIN_PCT
  return { ticker: entry.ticker, cik: entry.cik, price: entry.price, useV4, anchoredValue: anchoredOk ? anchoredValue : null, marginPct, signal, comparisonEligible: anchoredOk, classification: classification.get(entry.ticker) ?? 'insufficient-evidence' }
})
const countBy = (list, key) => Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((cls) => [cls, list.filter((r) => r[key] === cls).length]))
const candidateSignals = rows.filter((r) => r.signal)
const candidateResolved = candidateSignals.filter((r) => r.classification !== 'insufficient-evidence')
const candidateCounts = countBy(candidateSignals, 'classification')
const baselineSignals = entries.rows.filter(v3Signal).map((r) => ({ ticker: r.ticker, price: r.price, classification: classification.get(r.ticker) ?? 'insufficient-evidence' }))
const baselineResolved = baselineSignals.filter((r) => r.classification !== 'insufficient-evidence')
const baselineCounts = countBy(baselineSignals, 'classification')
const rate = (c) => { const d = c.supported + c.overturned + c['continuation-dependent']; return d ? c.overturned / d : null }
const round4 = (x) => x === null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000
const candidatePrimary = rate(candidateCounts)
const baselinePrimary = rate(baselineCounts)
const economicMargin = round4(baselinePrimary - candidatePrimary)
const supported = rows.filter((r) => r.classification === 'supported')
const missed = (signalTickers) => supported.filter((r) => !signalTickers.has(r.ticker)).length
const candidateMissed = missed(new Set(candidateSignals.map((r) => r.ticker)))
const baselineMissed = missed(new Set(baselineSignals.map((r) => r.ticker)))
const baselineSignalByTicker = new Map(baselineSignals.map((r) => [r.ticker, r.classification]))
const candidateSignalByTicker = new Map(candidateSignals.map((r) => [r.ticker, r.classification]))
const both = rows.filter((r) => r.comparisonEligible && r.classification !== 'insufficient-evidence').map((r) => ({ ticker: r.ticker, baselineSignal: baselineSignalByTicker.has(r.ticker), candidateSignal: candidateSignalByTicker.has(r.ticker), baselineClass: baselineSignalByTicker.get(r.ticker) ?? null, candidateClass: candidateSignalByTicker.get(r.ticker) ?? null }))
// deterministic issuer bootstrap mirroring the registered score
const seeds = 7795529
const replicates = 2000
let state = seeds >>> 0
const rand = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296 }
const stat = (sample) => {
  const b = sample.filter((row) => row.baselineSignal)
  const c = sample.filter((row) => row.candidateSignal)
  const br = b.length ? b.filter((row) => row.baselineClass === 'overturned').length / b.length : null
  const cr = c.length ? c.filter((row) => row.candidateClass === 'overturned').length / c.length : null
  return br !== null && cr !== null ? br - cr : null
}
const samples = []
for (let i = 0; i < replicates; i += 1) { const pick = Array.from({ length: both.length }, () => both[Math.floor(rand() * both.length)]); const v = stat(pick); if (Number.isFinite(v)) samples.push(v) }
samples.sort((a,b)=>a-b)
const q = (p) => { const pos=(samples.length-1)*p; const lo=Math.floor(pos), hi=Math.ceil(pos); return samples[lo]+(samples[hi]-samples[lo])*(pos-lo) }
const paired = { clusters: both.length, estimate: round4(stat(both)), lower95: round4(q(0.05)), upper95: round4(q(0.95)), replicates, validReplicates: samples.length }
const comparison = { candidatePointEstimates: rows.filter((r) => r.comparisonEligible).length, baselineComparisons: entries.counts.v3Estimates, allowedShortfall: Math.max(5, Math.ceil(entries.counts.v3Estimates * 0.05)) }
const sectorByTicker = new Map((sectorMap.entries ?? []).map((row) => [row.ticker, row.secDivision]))
const sectors = [...new Set(rows.map((r) => sectorByTicker.get(r.ticker)).filter(Boolean))].sort()
const subgroupRates = (source, sector) => {
  const candidate = source.filter((r) => r.sector === sector && r.signal && r.classification !== 'insufficient-evidence')
  const baseline = source.filter((r) => r.sector === sector && r.baselineSignal && r.classification !== 'insufficient-evidence')
  const cRate = candidate.length ? candidate.filter((r) => r.classification === 'overturned').length / candidate.length : null
  const bRate = baseline.length ? baseline.filter((r) => r.classification === 'overturned').length / baseline.length : null
  return { candidateResolvedSignals: candidate.length, primaryRateRegression: cRate !== null && bRate !== null ? round4(cRate - bRate) : null }
}
const rateRows = rows.map((r) => ({ ...r, sector: sectorByTicker.get(r.ticker) ?? null, baselineSignal: baselineSignalByTicker.has(r.ticker) ? true : false }))
const subgroup = sectors.map((sector) => ({ industry: sector, ...subgroupRates(rateRows, sector) }))
const leaveOneSectorOut = sectors.map((sector) => ({ excludedSector: sector, ...subgroupRates(rateRows.filter((r) => r.sector !== sector), sector) }))
const stage3 = evaluateStage3SubgroupGate({ subgroup, leaveOneSectorOut })
const refusalProxy = round4((entries.rows.length - entries.counts.v4Outputs) / entries.rows.length)
const report = {
  schemaVersion: 1,
  role: 'midcap-400-anchored-coverage-candidate-development-preview',
  status: 'development-after-outcomes-not-confirmatory',
  decisionAt,
  candidate,
  design: { fallback: 'use v4.value when v4.pointEstimateAllowed; otherwise use v3.value', signalMarginPct: MARGIN_PCT },
  inputs: { entryReplay: 'scripts/research/v4-evidence/midcap-400-v4-entry-replay-2013.json', preview: 'scripts/research/v4-evidence/midcap-400-v4-outcome-preview-2013.json', overlay: 'scripts/research/v4-evidence/midcap-400-baseline-outcome-overlay-2013.json' },
  counts: { candidateSignals: candidateSignals.length, candidateResolved: candidateResolved.length, candidateClassification: candidateCounts, candidatePrimaryRate: round4(candidatePrimary), baselineSignals: baselineSignals.length, baselineResolved: baselineResolved.length, baselineClassification: baselineCounts, baselinePrimaryRate: round4(baselinePrimary), economicMargin },
  gates: {
    minimumResolvedSignals: { observed: candidateResolved.length, threshold: registration.gates.minimumResolvedSignals, passes: candidateResolved.length >= registration.gates.minimumResolvedSignals },
    maximumUnresolvedShare: { observed: round4(1 - candidateResolved.length / candidateSignals.length), threshold: registration.gates.maximumUnresolvedShare, passes: candidateSignals.length > 0 && 1 - candidateResolved.length / candidateSignals.length <= registration.gates.maximumUnresolvedShare },
    economicMargin: { observed: economicMargin, threshold: registration.gates.economicMargin, passes: economicMargin !== null && economicMargin >= registration.gates.economicMargin },
    maximumMissedOpportunityRegression: { observed: round4((candidateMissed - baselineMissed) / Math.max(1, supported.length)), threshold: registration.gates.maximumMissedOpportunityRegression, passes: candidateMissed <= baselineMissed + Math.ceil(supported.length * registration.gates.maximumMissedOpportunityRegression) },
    minimumPaired: { observed: paired.clusters, threshold: registration.gates.minimumPaired, passes: paired.clusters >= registration.gates.minimumPaired },
    oneSidedConfidence: { observed: paired.lower95, threshold: 0, passes: paired.estimate > 0 && paired.lower95 >= 0 },
    comparisonCoverageSizing: { observed: comparison.candidatePointEstimates - comparison.baselineComparisons, threshold: -comparison.allowedShortfall, passes: comparison.candidatePointEstimates >= comparison.baselineComparisons - comparison.allowedShortfall },
    maximumRefusalRate: { observed: refusalProxy, threshold: registration.gates.maximumRefusalRate, passes: null, note: 'proxy denominator = 128 entryRows; formal denominator unregistered' },
    maximumSubgroupOverturnRegression: { passed: stage3.passed, threshold: registration.gates.maximumSubgroupOverturnRegression, reason: stage3.reason },
    minimumSectorSignals: { observed: stage3.poweredSubgroupCount, threshold: registration.gates.minimumSectorSignals, passes: null, note: 'stage3 addendum underpowered-neutral; see stage3' }
  },
  paired,
  comparison,
  stage3,
  refusalProxy,
  supported: supported.map((r) => ({ ticker: r.ticker, candidateSignal: r.signal, baselineSignal: v3Signal(entries.rows.find((e) => e.ticker === r.ticker)) })),
  candidateSignals: candidateSignals.map((r) => ({ ticker: r.ticker, marginPct: r.marginPct, useV4: r.useV4, classification: r.classification })),
  notes: ['Threshold 5% is selected on MidCap outcomes and is not independent confirmation.', 'Baseline classification overlay uses v4-midcap-baseline-repair.mjs --check evidence; terminal-claim method applies.', 'Stage3 subgroup is evaluated on the current-SEC SIC-division map; formal refusal denominator remains unregistered.']
}
const out = new URL('./v4-evidence/midcap-400-anchored-coverage-candidate-preview-2013.json', import.meta.url)
const content = JSON.stringify(report, null, 2) + '\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(out, 'utf8'), content)
else writeFileSync(out, content)
console.log(JSON.stringify({ counts: report.counts, gates: report.gates, paired: report.paired }, null, 2))