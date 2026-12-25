// Recompute the cost-of-equity triangulation evidence summary from the artifact.
// Quantiles are linearly interpolated; an even-count median averages the middle pair.
//   npx vite-node --script scripts/research/v4-cost-of-equity-triangulation-summary.mjs
//   npx vite-node --script scripts/research/v4-cost-of-equity-triangulation-summary.mjs --check
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const OUT = 'docs/evidence/v4-cost-of-equity-triangulation-2026-12-25/summary.json'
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
const countStatuses = (entries, getStatus) => entries.reduce((counts, entry) => { const status = getStatus(entry); counts[status] = (counts[status] ?? 0) + 1; return counts }, {})

const artifact = json('public/data/intrinsic/v4.json')
const publish = json('public/data/publish.json')
const entries = Object.values(artifact.entries)
const valued = entries.filter((entry) => entry.status === 'ok')
const owner = valued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')
const solved = owner.filter((entry) => entry.inputs.valueDrivers?.impliedDiscountRateAtPrice?.status === 'solved')
const withTri = owner.filter((entry) => entry.inputs.costOfEquityTriangulation)
const missing = owner.filter((entry) => !entry.inputs.costOfEquityTriangulation)
const tri = withTri.map((entry) => entry.inputs.costOfEquityTriangulation)
const diff = tri.map((row) => row.impliedMinusCapmPp)
const byCurrency = {}
for (const entry of withTri) {
  const currency = entry.inputs.valuationCurrency
  const t = entry.inputs.costOfEquityTriangulation
  const bucket = byCurrency[currency] ??= { observations: 0, impliedBelowCapm: 0, impliedAboveCapm: 0, equal: 0, diffs: [] }
  bucket.observations++
  bucket.diffs.push(t.impliedMinusCapmPp)
  if (t.relation === 'implied-below-capm') bucket.impliedBelowCapm++
  else if (t.relation === 'implied-above-capm') bucket.impliedAboveCapm++
  else bucket.equal++
}
for (const bucket of Object.values(byCurrency)) { bucket.medianImpliedMinusCapmPp = round4(median(bucket.diffs)); delete bucket.diffs }
const fixedObservationGroupSymbols = ['NASDAQ:AAPL', 'NASDAQ:GOOGL', 'NASDAQ:NVDA', 'NASDAQ:MSFT', 'NASDAQ:AMZN', 'NASDAQ:META', 'NASDAQ:TSLA', 'NASDAQ:WMT', 'NASDAQ:MU', 'NASDAQ:AVGO']
const fixedObservationGroup = fixedObservationGroupSymbols.map((symbol) => {
  const t = artifact.entries[symbol].inputs.costOfEquityTriangulation
  return t ? { symbol, policyDiscountRatePct: t.policyDiscountRatePct, capmCostOfEquityPct: t.capmCostOfEquityPct, impliedDiscountRateAtPricePct: t.impliedDiscountRateAtPricePct, impliedMinusCapmPp: t.impliedMinusCapmPp, impliedBetaAtPrice: t.impliedBetaAtPrice, betaBlumeAdjusted: t.betaBlumeAdjusted } : { symbol, status: 'not-available' }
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
  quantileRule: 'linear interpolation on the sorted sample: position=(n-1)*p, lower + (upper-lower)*fraction; even-n median is the average of the two central values',
  coverage: {
    universe: entries.length,
    valued: valued.length,
    ownerPath: owner.length,
    ownerImpliedSolved: solved.length,
    triangulationComplete: tri.length,
    completeOfOwnerPct: round4(tri.length / owner.length * 100),
    completeOfSolvedPct: round4(tri.length / solved.length * 100),
    completeOfValuedPct: round4(tri.length / valued.length * 100),
    completeOfUniversePct: round4(tri.length / entries.length * 100),
    ownerWithoutTriangulation: missing.length,
    comparable: withTri.filter((entry) => entry.inputs.comparability === 'comparable').length,
    scenario: withTri.filter((entry) => entry.inputs.comparability === 'scenario').length,
    nonComparable: withTri.filter((entry) => entry.inputs.comparability === 'non-comparable').length,
    pointEstimateAllowed: withTri.filter((entry) => entry.inputs.pointEstimateAllowed).length,
    capmCostStatus: countStatuses(withTri, (entry) => entry.inputs.costOfEquityDiagnostic.status),
    nonOwnerValuedWithoutTriangulation: valued.filter((entry) => entry.inputs.valuationPath !== 'owner-funding-consistent').length,
  },
  missingTriangulation: {
    count: missing.length,
    impliedNotSolved: missing.filter((entry) => entry.inputs.valueDrivers?.impliedDiscountRateAtPrice?.status !== 'solved').length,
    capmInsufficientAfterSolved: missing.filter((entry) => entry.inputs.valueDrivers?.impliedDiscountRateAtPrice?.status === 'solved').length,
    allPriceAboveValue: missing.every((entry) => entry.price > entry.value),
    priceAbove2xValue: missing.filter((entry) => entry.price > 2 * entry.value).length,
    medianPriceToValueMultiple: round4(median(missing.map((entry) => entry.price / entry.value))),
    triMedianPriceToValueMultiple: round4(median(withTri.map((entry) => entry.price / entry.value))),
    capmCostStatus: countStatuses(missing, (entry) => entry.inputs.costOfEquityDiagnostic.status),
  },
  triangulation: {
    relation: { impliedBelowCapm: tri.filter((row) => row.relation === 'implied-below-capm').length, impliedAboveCapm: tri.filter((row) => row.relation === 'implied-above-capm').length, equal: tri.filter((row) => row.relation === 'equal').length },
    impliedBetaBelowAdjustedBeta: tri.filter((row) => row.impliedBetaAtPrice < row.betaBlumeAdjusted).length,
    impliedBelowPolicy: tri.filter((row) => row.impliedMinusPolicyPp < 0).length,
    impliedAbovePolicy: tri.filter((row) => row.impliedMinusPolicyPp > 0).length,
    priceAboveImpliedValue: withTri.filter((entry) => entry.price > entry.value).length,
    priceBelowImpliedValue: withTri.filter((entry) => entry.price < entry.value).length,
    absDiffGt1Pp: diff.filter((value) => Math.abs(value) > 1).length,
    absDiffGt2Pp: diff.filter((value) => Math.abs(value) > 2).length,
    absDiffGt5Pp: diff.filter((value) => Math.abs(value) > 5).length,
    medians: { impliedDiscountRateAtPricePct: round4(median(tri.map((row) => row.impliedDiscountRateAtPricePct))), capmCostOfEquityPct: round4(median(tri.map((row) => row.capmCostOfEquityPct))), impliedMinusCapmPp: round4(median(diff)), impliedBetaAtPrice: round4(median(tri.map((row) => row.impliedBetaAtPrice))), betaBlumeAdjusted: round4(median(tri.map((row) => row.betaBlumeAdjusted))) },
    distribution: { impliedDiscountRateAtPricePct: Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(tri.map((row) => row.impliedDiscountRateAtPricePct), p)])), capmCostOfEquityPct: Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(tri.map((row) => row.capmCostOfEquityPct), p)])), impliedMinusCapmPp: Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(diff, p)])), impliedBetaAtPrice: Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(tri.map((row) => row.impliedBetaAtPrice), p)])), betaBlumeAdjusted: Object.fromEntries([0.05, 0.25, 0.5, 0.75, 0.95].map((p) => [String(p), quantile(tri.map((row) => row.betaBlumeAdjusted), p)])) },
    byCurrency,
    fixedObservationGroup,
  },
  unchangedHeadline: { valued: valued.length, refused: entries.length - valued.length, comparable: valued.filter((entry) => entry.inputs.comparability === 'comparable').length, pointEstimateAllowed: valued.filter((entry) => entry.inputs.pointEstimateAllowed).length, marginOfSafetyNonnull: valued.filter((entry) => entry.marginOfSafety !== null).length },
}
const text = JSON.stringify(summary, null, 2) + '\n'
if (process.argv.includes('--check')) {
  const current = read(OUT).toString('utf8')
  if (current !== text) throw new Error(OUT + ' is stale')
  console.log('cost-of-equity triangulation summary matches')
} else {
  writeFileSync(resolve(ROOT, OUT), text)
  console.log('wrote ' + OUT)
}
console.log(JSON.stringify({ policyHash: summary.policyHash, coverage: summary.coverage, missing: summary.missingTriangulation, relation: summary.triangulation.relation, byCurrency, medians: summary.triangulation.medians, unchangedHeadline: summary.unchangedHeadline }))
