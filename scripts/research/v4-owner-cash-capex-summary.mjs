// Recompute the reported-capex envelope evidence summary from the actual artifact.
// Quantiles use linear interpolation; an even-count median is the mean of the
// two central sorted observations.
//   npx vite-node --script scripts/research/v4-owner-cash-capex-summary.mjs
//   npx vite-node --script scripts/research/v4-owner-cash-capex-summary.mjs --check
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const OUT = 'docs/evidence/v4-capex-envelope-2026-12-25/summary.json'
const read = (path) => readFileSync(resolve(ROOT, path))
const json = (path) => JSON.parse(read(path).toString('utf8'))
const sha = (path) => createHash('sha256').update(read(path)).digest('hex')
const round4 = (value) => Math.round(value * 10_000) / 10_000
const quantile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b)
  const index = (sorted.length - 1) * p
  const lower = Math.floor(index)
  const upper = Math.ceil(index)
  return round4(sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower))
}
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length % 2) return sorted[(sorted.length - 1) / 2]
  return (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
}

const artifact = json('public/data/intrinsic/v4.json')
const publish = json('public/data/publish.json')
const entries = Object.values(artifact.entries)
const valued = entries.filter((entry) => entry.status === 'ok')
const owner = valued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')
const bridgeComplete = owner.filter((entry) => entry.inputs.ownerCashBridge?.status === 'complete')
const completeEntries = owner.filter((entry) => entry.inputs.ownerCashCapexEnvelope?.status === 'complete')
const complete = completeEntries.map((entry) => entry.inputs.ownerCashCapexEnvelope)
const incomplete = owner.filter((entry) => entry.inputs.ownerCashCapexEnvelope?.status === 'incomplete')
const prerequisiteNull = owner.filter((entry) => entry.inputs.ownerCashCapexEnvelope === null)
const transitions = { belowToBelow: 0, belowToAbove: 0, aboveToBelow: 0, aboveToAbove: 0 }
for (const entry of completeEntries) {
  const before = entry.inputs.ownerCashBridge.averageOfPeriods.ownerCashPerShare < entry.inputs.earningsBase ? 'below' : 'above'
  const after = entry.inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare < entry.inputs.earningsBase ? 'below' : 'above'
  const key = before + 'To' + after.charAt(0).toUpperCase() + after.slice(1)
  transitions[key] = (transitions[key] ?? 0) + 1
}
const identityErrors = complete.map((row) => Math.abs(row.averageOfPeriods.operatingCashFlowPerShare - row.averageOfPeriods.capexPerShare - row.averageOfPeriods.sbcPerShare - row.averageOfPeriods.residualCashPerShare))
const topSymbols = ['NASDAQ:AAPL', 'NASDAQ:GOOGL', 'NASDAQ:NVDA', 'NASDAQ:MSFT', 'NASDAQ:AMZN', 'NASDAQ:AVGO', 'NASDAQ:META', 'NASDAQ:TSLA', 'NASDAQ:WMT', 'NASDAQ:MU']
const top10 = topSymbols.map((symbol) => {
  const entry = artifact.entries[symbol]
  const envelope = entry.inputs.ownerCashCapexEnvelope
  return { symbol, ownerCashPerShare: entry.inputs.ownerCashBridge?.averageOfPeriods?.ownerCashPerShare ?? null, capexPerShare: envelope?.averageOfPeriods?.capexPerShare ?? null, depreciationAmortizationPerShare: envelope?.averageOfPeriods?.depreciationAmortizationPerShare ?? null, capexToDepreciationAmortizationRatio: envelope?.capexToDepreciationAmortizationRatio ?? null, residualCashPerShare: envelope?.averageOfPeriods?.residualCashPerShare ?? null, earningsBase: entry.inputs.earningsBase ?? null, residualCashVsEarningsBasePct: envelope?.residualCashVsEarningsBasePct ?? null, residualCashYieldAtPricePct: envelope?.residualCashYieldAtPricePct ?? null }
})
const byExchange = (list) => list.reduce((counts, entry) => { const exchange = entry.symbol.split(':')[0]; counts[exchange] = (counts[exchange] ?? 0) + 1; return counts }, {})
const medianOf = (list, get) => round4(median(list.map(get)))
const summary = {
  schema: 1,
  generatedAt: artifact.generatedAt,
  policyHash: artifact.policyHash,
  artifactSha256: sha('public/data/intrinsic/v4.json'),
  manifestSha256: sha('public/data/manifest.json'),
  signalsSha256: sha('public/data/signals.json'),
  publishBatch: publish.batch,
  previousBatch: publish.previousBatch,
  v3Sha256: sha('public/data/intrinsic/v3-current.json'),
  quantileRule: 'linear interpolation on the sorted sample: position=(n-1)*p, lower + (upper-lower)*fraction; even-n median is the average of the two central values',
  coverage: {
    valued: valued.length,
    ownerPath: owner.length,
    bridgeComplete: bridgeComplete.length,
    complete: complete.length,
    incompleteMissingCapex: incomplete.length,
    prerequisiteNull: prerequisiteNull.length,
    completeOfValuedPct: round4(complete.length / valued.length * 100),
    completeOfOwnerPct: round4(complete.length / owner.length * 100),
    completeOfBridgeCompletePct: round4(complete.length / bridgeComplete.length * 100),
    missingCapexOfBridgeCompletePct: round4(incomplete.length / bridgeComplete.length * 100),
    completeByExchange: byExchange(completeEntries),
    incompleteMissingCapexByExchange: byExchange(incomplete),
    prerequisiteNullByExchange: byExchange(prerequisiteNull),
    allCompleteAreUsListed: completeEntries.every((entry) => ['NASDAQ', 'NYSE'].includes(entry.symbol.split(':')[0])),
    nonUsOwnerPathWithEnvelope: owner.filter((entry) => !['NASDAQ', 'NYSE'].includes(entry.symbol.split(':')[0]) && entry.inputs.ownerCashCapexEnvelope !== null).length,
    medianEarningsBase: { complete: medianOf(completeEntries, (entry) => entry.inputs.earningsBase), incompleteMissingCapex: medianOf(incomplete, (entry) => entry.inputs.earningsBase), prerequisiteNull: medianOf(prerequisiteNull, (entry) => entry.inputs.earningsBase) },
    medianPrice: { complete: medianOf(completeEntries, (entry) => entry.price), incompleteMissingCapex: medianOf(incomplete, (entry) => entry.price), prerequisiteNull: medianOf(prerequisiteNull, (entry) => entry.price) },
  },
  envelope: {
    ownerPath: owner.length,
    bridgeComplete: bridgeComplete.length,
    complete: complete.length,
    incompleteMissingCapex: incomplete.length,
    prerequisiteNull: prerequisiteNull.length,
    belowEarningsBase: complete.filter((row) => row.averageOfPeriods.residualCashPerShare < row.earningsBase).length,
    aboveEarningsBase: complete.filter((row) => row.averageOfPeriods.residualCashPerShare > row.earningsBase).length,
    equalEarningsBase: complete.filter((row) => row.averageOfPeriods.residualCashPerShare === row.earningsBase).length,
    negativeResidual: complete.filter((row) => row.averageOfPeriods.residualCashPerShare < 0).length,
    capexRatioGt1: complete.filter((row) => row.capexToDepreciationAmortizationRatio > 1).length,
    capexRatioGt2: complete.filter((row) => row.capexToDepreciationAmortizationRatio > 2).length,
    medianCapexToDepreciationAmortizationRatio: round4(median(complete.map((row) => row.capexToDepreciationAmortizationRatio))),
    medianResidualVsEarningsBasePct: round4(median(complete.map((row) => row.residualCashVsEarningsBasePct))),
    medianOwnerCashVsEarningsBasePctSame420: round4(median(completeEntries.map((entry) => entry.inputs.ownerCashBridge.ownerCashVsEarningsBasePct))),
    ownerBeforeTransitions: { belowEarningsBase: completeEntries.filter((entry) => entry.inputs.ownerCashBridge.averageOfPeriods.ownerCashPerShare < entry.inputs.earningsBase).length, aboveEarningsBase: completeEntries.filter((entry) => entry.inputs.ownerCashBridge.averageOfPeriods.ownerCashPerShare > entry.inputs.earningsBase).length },
    transitions,
    maxAbsResidualIdentityError: Math.max(...identityErrors),
    distribution: {
      capexToDepreciationAmortizationRatio: Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(complete.map((row) => row.capexToDepreciationAmortizationRatio), p)])),
      residualCashVsEarningsBasePct: Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(complete.map((row) => row.residualCashVsEarningsBasePct), p)])),
    },
    top10,
  },
  unchangedHeadline: { comparable: valued.filter((entry) => entry.inputs.comparability === 'comparable').length, pointEstimateAllowed: valued.filter((entry) => entry.inputs.pointEstimateAllowed).length, marginOfSafetyNonnull: valued.filter((entry) => entry.marginOfSafety !== null).length },
}
const text = JSON.stringify(summary, null, 2) + '\n'
if (process.argv.includes('--check')) {
  const current = read(OUT).toString('utf8')
  if (current !== text) throw new Error(OUT + ' is stale')
  console.log('capex-envelope summary matches')
} else {
  writeFileSync(resolve(ROOT, OUT), text)
  console.log('wrote ' + OUT)
}
console.log(JSON.stringify({ policyHash: summary.policyHash, ...summary.envelope, top10 }))
