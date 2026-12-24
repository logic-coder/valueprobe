// Read-only post-repair audit for the product/integration repair candidate.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildPublishedContext, runValuation } from '../src/lib/valuationContext.js'
import { buildSensitivityGridFromContext } from '../src/lib/sensitivity.js'
import { fundingConsistentOwnerEarnings, impliedOwnerGrowth } from '../src/lib/dcf.js'
import { standardizeStock, toStock } from '../src/lib/stockRecord.js'
import { publishedValue } from '../src/lib/policy.js'

const root = process.cwd()
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const sha = (path) => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex')
const artifactPath = 'public/data/intrinsic/v4.json'
const artifact = read(artifactPath)
const baseline = read('docs/evidence/v4-product-consistency-2026-12-24/baseline.json')
const entries = Object.values(artifact.entries)
const valued = entries.filter((entry) => entry.status === 'ok')
const refused = entries.filter((entry) => entry.status !== 'ok')

let centerMismatch = 0, marginMismatch = 0, directionFlips = 0, floorCrossings = 0, contextMissing = 0, bandMismatch = 0, terminalShareMismatch = 0
for (const entry of valued) {
  const context = buildPublishedContext(entry)
  if (!context) { contextMissing++; continue }
  const result = runValuation(context)
  if (result.value !== entry.value) centerMismatch++
  if (JSON.stringify(result.band) !== JSON.stringify(entry.band)) bandMismatch++
  if (result.terminalShare !== entry.terminalShare) terminalShareMismatch++
  const grid = buildSensitivityGridFromContext(context)
  const center = grid.rows[grid.discounts.indexOf(grid.center.discountRate)][grid.growths.indexOf(grid.center.growthRate)]
  if (Math.round(center * 100) !== Math.round(entry.value * 100)) centerMismatch++
  if (entry.marginOfSafety != null) {
    const derived = Number(((1 - entry.price / center) * 100).toFixed(2))
    if (Math.abs(derived - entry.marginOfSafety) > 0.005) marginMismatch++
    if (Math.sign(derived) !== Math.sign(entry.marginOfSafety)) directionFlips++
    if ((derived >= 10) !== (entry.marginOfSafety >= 10)) floorCrossings++
  }
}

const leaked = refused.filter((entry) => entry.marginOfSafety != null || entry.value != null || entry.band != null || entry.terminalShare != null || entry.cash != null).map((entry) => entry.symbol)
const basisMissing = valued.filter((entry) => !entry.inputs.currencyBasis).map((entry) => entry.symbol)
const currencyConflict = valued.filter((entry) => entry.inputs.reportingCurrency !== entry.inputs.unitBasis?.reportingCurrency).map((entry) => entry.symbol)
const rateCurrencyMismatch = valued.filter((entry) => entry.inputs.currencyBasis?.valuation?.code !== entry.inputs.rate?.currency).map((entry) => entry.symbol)

const raw = read('public/data/NASDAQ-MSFT.json')
const perShare = (key) => key === 'tangible_book' || key.endsWith('_per_share') || /(^|_)eps($|_)/.test(key)
const scalePerShare = (row, multiplier) => Object.fromEntries(Object.entries(row).map(([key, value]) =>
  [key, typeof value === 'number' && perShare(key) ? value * multiplier : value]))
const scaled = { ...scalePerShare(raw, 2), per_share_currency: 'CNY', per_share_fx_to_quote: 0.5,
  financials: { ...raw.financials, annual: raw.financials.annual.map((row) => scalePerShare(row, 2)) } }
const prepared = standardizeStock(scaled)
const contour = (value) => ({ value: value.value, comparability: value.inputs?.comparability, margin: value.marginOfSafety })
const valueBundle = (bundle) => publishedValue(bundle, { rates: artifact.rates, generatedAt: artifact.generatedAt })
const bundleAfter = contour(valueBundle(prepared))
let legacyBundleRejected = false
try { publishedValue(toStock(scaled), scaled.financials.annual.slice(), { rates: artifact.rates, generatedAt: artifact.generatedAt }) } catch (error) { legacyBundleRejected = /explicit.*bundle/.test(error.message) }
const jsonAfter = contour(valueBundle(JSON.parse(JSON.stringify(prepared))))
const valuationVsPerShare = valued.filter((entry) => entry.inputs.currencyBasis?.valuation?.code !== entry.inputs.unitBasis?.perShareCurrency).map((entry) => entry.symbol)
const conversionRecords = valued.filter((entry) => entry.inputs.currencyBasis?.perShare?.conversion).length
const actualConverted = valued.filter((entry) => entry.inputs.currencyBasis?.perShare?.originalCode !== entry.inputs.currencyBasis?.perShare?.code).length
const reportingDiffersFromValuation = valued.filter((entry) => entry.inputs.currencyBasis?.reporting?.code !== entry.inputs.currencyBasis?.valuation?.code).length

const reverseInputs = { base: 10, fundingRoe: 3.9, discountRate: 10, terminalGrowthRate: 4, years: 10, yearsOfTerminalGrowth: 10 }
const forward = fundingConsistentOwnerEarnings({ ...reverseInputs, growth: 1 })
const reverse = impliedOwnerGrowth({ ...reverseInputs, price: forward.rawFairValue })

const counts = {
  universe: entries.length, valued: valued.length, refused: refused.length,
  comparable: valued.filter((entry) => entry.inputs.comparability === 'comparable').length,
  scenario: valued.filter((entry) => entry.inputs.comparability === 'scenario').length,
  nonComparable: valued.filter((entry) => entry.inputs.comparability === 'non-comparable').length,
  pointEstimateAllowed: valued.filter((entry) => entry.inputs.pointEstimateAllowed === true).length,
  officialMargin: valued.filter((entry) => entry.marginOfSafety != null).length,
}
const after = {
  kind: 'v4-product-consistency-after', date: '2026-12-24',
  artifact: { sha256: sha(artifactPath), policyHash: artifact.policyHash, generatedAt: artifact.generatedAt },
  before: baseline.metrics.counts,
  counts,
  context: { contextMissing, centerMismatch, bandMismatch, terminalShareMismatch, marginMismatch, directionFlips, floorCrossings },
  refused: { count: refused.length, numericValuationLeaks: leaked }, 
  currency: { basisMissing: basisMissing.length, reportingVsUnitBasis: currencyConflict.length, valuationVsPerShare: valuationVsPerShare.length, rateMismatch: rateCurrencyMismatch.length, conversionRecords, actualConverted, reportingDiffersFromValuation },
  standardization: { bundleAfter, legacyBundleRejected, jsonAfter },
  reverse: { status: reverse.status, growth: reverse.growth, candidateGrowth: reverse.candidateGrowth, externalEquityPv: reverse.externalEquityPv },
}
const outArg = process.argv.find((arg) => arg.startsWith('--out='))
const text = JSON.stringify(after, null, 2) + '\n'
if (outArg) writeFileSync(resolve(root, outArg.slice(6)), text)
console.log(text)