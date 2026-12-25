// Assemble the final CAPM-diagnostic evidence summary from the actual artifact
// and its captured inputs. All quantiles use linear interpolation on the sorted
// sample; an even-count median is the average of the two middle observations.
//   npx vite-node --script scripts/research/v4-cost-of-equity-summary.mjs
//   npx vite-node --script scripts/research/v4-cost-of-equity-summary.mjs --check
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const OUT = 'docs/evidence/v4-cost-of-equity-2026-12-25/summary.json'
const read = (path) => readFileSync(resolve(ROOT, path))
const json = (path) => JSON.parse(read(path).toString('utf8'))
const sha = (path) => createHash('sha256').update(read(path)).digest('hex')
const round4 = (value) => Math.round(value * 10_000) / 10_000
const quantile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b)
  const index = (sorted.length - 1) * p
  const lower = Math.floor(index)
  const upper = Math.ceil(index)
  const value = sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower)
  return Number.isInteger(value) ? value : round4(value)
}
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length % 2) return sorted[(sorted.length - 1) / 2]
  return (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
}

const artifact = json('public/data/intrinsic/v4.json')
const publish = json('public/data/publish.json')
const robustness = json('docs/evidence/v4-cost-of-equity-2026-12-25/benchmark-robustness.json')
const entries = Object.values(artifact.entries)
const valued = entries.filter((entry) => entry.status === 'ok')
const diagnostics = valued.map((entry) => entry.inputs.costOfEquityDiagnostic).filter(Boolean)
const counts = {}
for (const diagnostic of diagnostics) counts[diagnostic.status] = (counts[diagnostic.status] ?? 0) + 1
const positive = diagnostics.filter((diagnostic) => diagnostic.costOfEquityPct !== null)
const diffs = positive.map((diagnostic) => diagnostic.costOfEquityMinusPolicyPp)
const distribution = {}
for (const [name, key] of [['rawBeta', 'betaObserved'], ['betaStandardError', 'betaStandardError'], ['rSquared', 'rSquared'], ['blumeAdjustedBeta', 'betaBlumeAdjusted'], ['costOfEquityPct', 'costOfEquityPct'], ['costMinusPolicyPp', 'costOfEquityMinusPolicyPp']]) {
  distribution[name] = Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(positive.map((diagnostic) => diagnostic[key]), p)]))
}
const byCurrency = {}
for (const currency of ['USD', 'HKD', 'CNY']) {
  const rows = valued.filter((entry) => entry.inputs.valuationCurrency === currency && entry.inputs.costOfEquityDiagnostic?.costOfEquityPct !== null)
  const rowDiffs = rows.map((entry) => entry.inputs.costOfEquityDiagnostic.costOfEquityMinusPolicyPp)
  byCurrency[currency] = { observations: rows.length, medianCostOfEquityPct: round4(median(rows.map((entry) => entry.inputs.costOfEquityDiagnostic.costOfEquityPct))), medianCostMinusPolicyPp: round4(median(rowDiffs)), abovePolicy: rowDiffs.filter((value) => value > 0).length, belowPolicy: rowDiffs.filter((value) => value < 0).length }
}
const topSymbols = ['NASDAQ:AAPL', 'NASDAQ:GOOGL', 'NASDAQ:NVDA', 'NASDAQ:MSFT', 'NASDAQ:AMZN', 'NASDAQ:AVGO', 'NASDAQ:META', 'NASDAQ:TSLA', 'NASDAQ:WMT', 'NASDAQ:MU']
const top10 = topSymbols.map((symbol) => {
  const diagnostic = artifact.entries[symbol].inputs.costOfEquityDiagnostic
  return { symbol, betaObserved: diagnostic.betaObserved, betaStandardError: diagnostic.betaStandardError, rSquared: diagnostic.rSquared, betaBlumeAdjusted: diagnostic.betaBlumeAdjusted, costOfEquityPct: diagnostic.costOfEquityPct, policyDiscountRatePct: diagnostic.policyDiscountRatePct, costMinusPolicyPp: diagnostic.costOfEquityMinusPolicyPp }
})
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
  evidenceFiles: {
    betaEvidenceSha256: sha('src/data/costEquityBetaEvidence.json'),
    monthlySeriesSha256: sha('docs/evidence/v4-cost-of-equity-2026-12-25/monthly-series.json'),
    totalReturnEtfSha256: sha('docs/evidence/v4-cost-of-equity-2026-12-25/monthly-series-total-return-etfs.json'),
    benchmarkRobustnessSha256: sha('docs/evidence/v4-cost-of-equity-2026-12-25/benchmark-robustness.json'),
  },
  quantileRule: 'linear interpolation on the sorted sample: position=(n-1)*p, lower + (upper-lower)*fraction; even-n median is the average of the two central values',
  diagnostics: {
    valued: valued.length,
    refused: entries.length - valued.length,
    diagnosticsPresent: diagnostics.length,
    statusCounts: counts,
    positiveCostCount: positive.length,
    nonPositiveRawBetaButPositiveBlumeBeta: positive.filter((diagnostic) => diagnostic.betaObserved <= 0).length,
    betaCiIncludesOneAt95: positive.filter((diagnostic) => Math.abs(diagnostic.betaObserved - 1) <= 1.96 * diagnostic.betaStandardError).length,
    betaCiExcludesOneAt95: positive.filter((diagnostic) => Math.abs(diagnostic.betaObserved - 1) > 1.96 * diagnostic.betaStandardError).length,
    abovePolicy: diffs.filter((value) => value > 0).length,
    belowPolicy: diffs.filter((value) => value < 0).length,
    absDifferenceGt1Pp: diffs.filter((value) => Math.abs(value) > 1).length,
    absDifferenceGt2Pp: diffs.filter((value) => Math.abs(value) > 2).length,
    absDifferenceGt5Pp: diffs.filter((value) => Math.abs(value) > 5).length,
    maxAbsDiffSymbol: valued.reduce((best, entry) => Math.abs(entry.inputs.costOfEquityDiagnostic?.costOfEquityMinusPolicyPp ?? 0) > Math.abs(best.inputs.costOfEquityDiagnostic?.costOfEquityMinusPolicyPp ?? 0) ? entry : best).symbol,
    maxAbsDiffPp: round4(Math.max(...diffs.map((value) => Math.abs(value)))),
    distribution,
    byCurrency,
    top10,
  },
  robustness: { observations: robustness.observations, medianAbsBetaDifference: robustness.medianAbsBetaDifference, p95AbsBetaDifference: robustness.p95AbsBetaDifference, maxAbsBetaDifference: robustness.maxAbsBetaDifference, maxAbsDifferenceSymbol: robustness.maxAbsDifferenceSymbol, byCurrency: robustness.byCurrency },
  unchangedHeadline: { comparable: valued.filter((entry) => entry.inputs.comparability === 'comparable').length, pointEstimateAllowed: valued.filter((entry) => entry.inputs.pointEstimateAllowed).length, marginOfSafetyNonnull: valued.filter((entry) => entry.marginOfSafety !== null).length },
}
const text = JSON.stringify(summary, null, 2) + '\n'
if (process.argv.includes('--check')) {
  const current = read(OUT).toString('utf8')
  if (current !== text) throw new Error(OUT + ' is stale')
  console.log('CAPM summary matches')
} else {
  writeFileSync(resolve(ROOT, OUT), text)
  console.log('wrote ' + OUT)
}
console.log(JSON.stringify({ policyHash: summary.policyHash, counts: summary.diagnostics.statusCounts, positive: positive.length, above: summary.diagnostics.abovePolicy, below: summary.diagnostics.belowPolicy, medianCost: distribution.costOfEquityPct['0.5'], medianDiff: distribution.costMinusPolicyPp['0.5'] }))
