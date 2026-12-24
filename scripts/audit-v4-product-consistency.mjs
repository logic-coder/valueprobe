// Read-only baseline audit for the V4 product/data-contract repair plan.
// It records the known broken state at d499203 before implementation. Do not use
// this legacy UI simulation as a pricing path after W1.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildSensitivityGrid } from '../src/lib/sensitivity.js'
import { fundingConsistentOwnerEarnings, impliedOwnerGrowth, marginOfSafety } from '../src/lib/dcf.js'
import { standardizeStock, toStock } from '../src/lib/stockRecord.js'
import { publishedValue } from '../src/lib/policy.js'

const root = process.cwd()
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const fileSha = (path) => sha256(readFileSync(resolve(root, path)))
const snapshotNames = readdirSync(resolve(root, 'public/data')).filter((name) => /^[A-Z]{2,}-.+\.json$/.test(name)).sort()
const snapshotTreeSha = sha256(snapshotNames.map((name) => name + '\0' + fileSha('public/data/' + name)).join('\n'))
const round2 = (value) => Math.round(value * 100) / 100
const artifactPath = 'public/data/intrinsic/v4.json'
const artifact = read(artifactPath)
const entries = Object.values(artifact.entries)
const valued = entries.filter((entry) => entry.status === 'ok')
const refused = entries.filter((entry) => entry.status !== 'ok')

const countBy = (rows, key) => Object.fromEntries(Object.entries(rows.reduce((counts, row) => {
  const value = key(row) ?? 'null'
  counts[value] = (counts[value] || 0) + 1
  return counts
}, {})).sort((a, b) => b[1] - a[1]))

const pathCounts = {}
for (const path of ['owner-funding-consistent', 'residual-income', 'cash-conversion-proxy', 'assumed-payout-proxy']) {
  const rows = valued.filter((entry) => entry.inputs.valuationPath === path)
  pathCounts[path] = {
    valued: rows.length,
    pointEstimateAllowed: rows.filter((entry) => entry.inputs.pointEstimateAllowed === true).length,
    officialMargin: rows.filter((entry) => entry.marginOfSafety != null).length,
  }
}

// Reproduce the former DcfCalculator sensitivity inputs exactly: the omitted
// ownerEarnings/fundingRoe pair and eps-instead-of-reinvestedBase are the bug.
const legacyCenter = (entry) => {
  const i = entry.inputs
  const grid = buildSensitivityGrid({
    discountRate: Number(i.discountRate),
    growthRate: Number(i.growth),
    tbv: i.tangibleBook ?? null,
    years: Number(i.years),
    base: Number(i.eps),
    terminalGrowthRate: Number(i.terminalGrowthRate),
    yearsOfTerminalGrowth: i.yearsOfTerminalGrowth,
    addToFairValue: Boolean(i.addToFairValue),
    residualIncome: i.model === 'residual',
    fadeYears: i.residualFadeYears ?? null,
  })
  return grid.rows[grid.discounts.indexOf(Number(i.discountRate))][grid.growths.indexOf(Number(i.growth))]
}

let centerMismatch = 0
let marginMismatch = 0
let directionFlips = 0
let crossesTenPctFloor = 0
let centerMissing = 0
const mismatchExamples = []
const marginMismatchPaths = {}
for (const entry of valued) {
  const center = legacyCenter(entry)
  if (!Number.isFinite(center)) centerMissing++
  if (!Number.isFinite(center) || round2(center) !== entry.value) {
    centerMismatch++
    if (mismatchExamples.length < 5) mismatchExamples.push({ symbol: entry.symbol, official: entry.value, legacyCenter: center })
  }
  if (entry.marginOfSafety != null) {
    const derived = Number(marginOfSafety(entry.price, center))
    if (!Number.isFinite(derived) || Math.abs(derived - entry.marginOfSafety) > 0.005) {
      marginMismatch++
      marginMismatchPaths[entry.inputs.valuationPath] = (marginMismatchPaths[entry.inputs.valuationPath] || 0) + 1
    }
    if (!Number.isFinite(derived) || Math.sign(derived) !== Math.sign(entry.marginOfSafety)) directionFlips++
    if (!Number.isFinite(derived) || (derived >= 10) !== (entry.marginOfSafety >= 10)) crossesTenPctFloor++
  }
}

const leakedMargins = refused.filter((entry) => entry.marginOfSafety != null)
const currencyConflicts = valued.filter((entry) => entry.inputs.reportingCurrency !== entry.inputs.unitBasis?.reportingCurrency)

const perShare = (key) => key === 'tangible_book' || key.endsWith('_per_share') || /(^|_)eps($|_)/.test(key)
const scalePerShare = (row, multiplier) => Object.fromEntries(Object.entries(row).map(([key, value]) =>
  [key, typeof value === 'number' && perShare(key) ? value * multiplier : value]))
const msft = read('public/data/NASDAQ-MSFT.json')
const scaled = {
  ...scalePerShare(msft, 2),
  per_share_currency: 'CNY',
  per_share_fx_to_quote: 0.5,
  financials: { ...msft.financials, annual: msft.financials.annual.map((row) => scalePerShare(row, 2)) },
}
const msftStock = toStock(scaled)
const valueFrom = (annual) => publishedValue(msftStock, annual, { rates: artifact.rates, generatedAt: artifact.generatedAt })
const unitWithIdentity = valueFrom(scaled.financials.annual)
const unitWithCopiedRows = valueFrom(scaled.financials.annual.slice())
const unitContour = (value) => ({ value: value.value, comparability: value.inputs?.comparability, margin: value.marginOfSafety })
const prepared = standardizeStock(scaled)
const unitFromPrepared = publishedValue(prepared.stock, prepared.annual, { rates: artifact.rates, generatedAt: artifact.generatedAt })

const reverseInputs = { base: 10, fundingRoe: 3.9, discountRate: 10, terminalGrowthRate: 4, years: 10, yearsOfTerminalGrowth: 10 }
const reverseForward = fundingConsistentOwnerEarnings({ ...reverseInputs, growth: 1 })
const reverseBaseline = impliedOwnerGrowth({ ...reverseInputs, price: reverseForward.fairValue })

const metrics = {
  counts: {
    universe: entries.length,
    valued: valued.length,
    refused: refused.length,
    comparable: valued.filter((entry) => entry.inputs.comparability === 'comparable').length,
    scenario: valued.filter((entry) => entry.inputs.comparability === 'scenario').length,
    nonComparable: valued.filter((entry) => entry.inputs.comparability === 'non-comparable').length,
    pointEstimateAllowed: valued.filter((entry) => entry.inputs.pointEstimateAllowed === true).length,
    officialMargin: valued.filter((entry) => entry.marginOfSafety != null).length,
  },
  pathCounts,
  modelLabels: countBy(valued, (entry) => entry.inputs.model),
  sensitivity: { centerMismatch, centerMissing, marginMismatch, directionFlips, crossesTenPctFloor, marginMismatchPaths, mismatchExamples },
  refused: { leakedMargin: leakedMargins.length, leakedSymbols: leakedMargins.map((entry) => entry.symbol) },
  currency: { reportingVsUnitBasis: currencyConflicts.length, pairs: countBy(currencyConflicts, (entry) => `${entry.inputs.reportingCurrency}->${entry.inputs.unitBasis?.reportingCurrency}`) },
  standardization: { identity: unitContour(unitWithIdentity), copiedRows: unitContour(unitWithCopiedRows), prepared: unitContour(unitFromPrepared) },
  reverse: { forwardFairValue: reverseForward.fairValue, externalFunding: reverseForward.externalFunding, externalEquityPv: reverseForward.externalEquityPv, status: reverseBaseline.status, growth: reverseBaseline.growth },
}

const baseline = {
  kind: 'v4-product-consistency-baseline',
  date: '2026-12-24',
  baselineCommit: 'd499203072a36026c26e70f010756ef5c2129cd0',
  artifactGeneratedAt: artifact.generatedAt,
  artifactSha256: fileSha(artifactPath),
  hashes: {
    v3Current: fileSha('public/data/intrinsic/v3-current.json'),
    manifest: fileSha('public/data/manifest.json'),
    signals: fileSha('public/data/signals.json'),
    rates: fileSha('public/data/rates.json'),
    snapshots: snapshotTreeSha,
    snapshotFiles: snapshotNames.length,
  },
  head: (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() } catch { return null } })(),
  metrics,
}

const outArg = process.argv.find((arg) => arg.startsWith('--out='))
const body = JSON.stringify(baseline, null, 2) + '\n'
if (outArg) writeFileSync(resolve(root, outArg.slice(6)), body)
console.log(JSON.stringify(baseline, null, 2))
