#!/usr/bin/env node
// Independent, outcome-blind validation registration for the v4 bank
// residual-income model's 1-3 year common-earnings, capital and distribution
// paths. It does not alter the frozen ten-year residual-income protocol, its
// 30 signals, formal read conditions, public claim, or the 23 completed
// historical cash series.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const BANK_VALIDATION_REGISTRATION_ID = 'v4-bank-residual-income-validation-2026-12-28'
export const BANK_VALIDATION_REGISTERED_AT = '2026-12-28T06:55:00.000Z'
export const BANK_VALIDATION_DECISION_AT = '2026-12-28'
export const BANK_VALIDATION_ENTRY_AT = '2026-12-28'
export const BANK_VALIDATION_FISCAL_YEARS = Object.freeze(['2027', '2028', '2029'])
export const BANK_VALIDATION_BASELINE_YEAR = '2026'
export const BANK_VALIDATION_READ_DATES = Object.freeze({ 1: '2028-05-01', 2: '2029-05-01', 3: '2030-05-01' })
export const BANK_VALIDATION_MIN_PRIMARY_ISSUERS = 30
export const BANK_VALIDATION_BOOTSTRAP = Object.freeze({ replicates: 2000, seed: 7795529 })
export const BANK_VALIDATION_LEDGER_PATH = 'scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json'
export const BANK_VALIDATION_PROTOCOL_PATH = 'scripts/research/v4-bank-residual-income-validation-protocol-2026-12-28.json'
export const BANK_VALIDATION_AUDIT_PATH = 'docs/evidence/v4-bank-residual-income-validation-data-audit-2026-12-28.json'
export const BANK_VALIDATION_V4_PATH = 'public/data/intrinsic/v4.json'
export const BANK_VALIDATION_TEN_YEAR_PROTOCOL_PATH = 'scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json'
const SHARE_YEAR = Object.freeze(['2027', '2028', '2029'])
const MIN = BANK_VALIDATION_MIN_PRIMARY_ISSUERS

const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha256 = (text) => createHash('sha256').update(text).digest('hex')
const finite = (value) => {
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value === 'string') return value.trim() !== '' && Number.isFinite(Number(value))
  return false
}
const round = (value, digits = 6) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null
const clamp01 = (value) => Math.min(1, Math.max(0, value))
const mean = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
function quantile (values, probability) {
  const rows = values.filter(finite).map(Number).sort((a, b) => a - b)
  if (!rows.length) return null
  const position = (rows.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return rows[lower] + (rows[upper] - rows[lower]) * (position - lower)
}
const median = (values) => quantile(values, 0.5)

export function isBankResidualRow (entry) {
  const inputs = entry?.inputs ?? {}
  if (inputs.model !== 'residual') return false
  if (inputs.industry === 'bank') return true
  if (inputs.v4FinancialRouteEvidence?.industry === 'bank') return true
  return /^(SHSE|SZSE):/.test(entry?.symbol ?? '') && /银行/.test(entry?.name ?? '')
}

export function hasCompleteResidualInputs (entry) {
  if (entry?.status !== 'ok') return false
  const inputs = entry?.inputs ?? {}
  return finite(inputs.base) && Number(inputs.base) > 0
    && finite(inputs.tangibleBook) && Number(inputs.tangibleBook) > 0
    && finite(inputs.growth)
    && finite(inputs.discountRate) && Number(inputs.discountRate) > 0
    && finite(inputs.terminalGrowthRate)
    && finite(inputs.residualFadeYears) && Number(inputs.residualFadeYears) >= 1
}

function selectedInputs (entry) {
  const inputs = entry?.inputs ?? {}
  return {
    base: finite(inputs.base) ? Number(inputs.base) : null,
    eps: finite(inputs.eps) ? Number(inputs.eps) : null,
    tangibleBook: finite(inputs.tangibleBook) ? Number(inputs.tangibleBook) : null,
    growth: finite(inputs.growth) ? Number(inputs.growth) : null,
    growth10: finite(inputs.growth10) ? Number(inputs.growth10) : null,
    growth5: finite(inputs.growth5) ? Number(inputs.growth5) : null,
    growthWindow: inputs.growthWindow ?? null,
    discountRate: finite(inputs.discountRate) ? Number(inputs.discountRate) : null,
    terminalGrowthRate: finite(inputs.terminalGrowthRate) ? Number(inputs.terminalGrowthRate) : null,
    years: finite(inputs.years) ? Number(inputs.years) : null,
    residualFadeYears: finite(inputs.residualFadeYears) ? Number(inputs.residualFadeYears) : null,
    excessRoeYears: finite(inputs.excessRoeYears) ? Number(inputs.excessRoeYears) : null,
    baseAsOf: inputs.baseAsOf ?? null,
    ttmAsOf: inputs.ttmAsOf ?? null,
    baseKind: inputs.baseKind ?? null,
    baseSource: inputs.baseSource ?? null,
  }
}

export function simulateResidualPath (inputs, { variant = 'residual-income-model', horizon = 3 } = {}) {
  const book0 = Number(inputs.tangibleBook)
  const earnings0 = Number(inputs.base)
  const r = Number(inputs.discountRate) / 100
  const g = Number(inputs.growth) / 100
  const gT = Number(inputs.terminalGrowthRate) / 100
  const n = Math.max(1, Math.round(Number(inputs.residualFadeYears)))
  if (!(book0 > 0) || !(earnings0 > 0) || !Number.isFinite(r) || r < 0 || !Number.isFinite(g) || !Number.isFinite(gT)) return null
  const roe0 = earnings0 / book0
  const gStable = r > 0 ? Math.min(Math.max(gT, 0), r - 0.005) : Math.max(gT, 0)
  const retainStable = r > 0 ? clamp01(gStable / r) : 1
  const retainStart = roe0 > 0 ? clamp01(g / roe0) : retainStable
  let book = book0
  const years = []
  for (let t = 1; t <= horizon; t++) {
    const weight = n <= 1 ? 1 : (t - 1) / (n - 1)
    const roe = variant === 'constant-driver-benchmark' ? roe0 : roe0 + (r - roe0) * weight
    const retain = variant === 'constant-driver-benchmark' ? retainStart : retainStart + (retainStable - retainStart) * weight
    const earnings = book * roe
    const distributions = earnings * (1 - retain)
    const endingBook = book * (1 + roe * retain)
    years.push({
      fiscalYear: SHARE_YEAR[t - 1],
      yearIndex: t,
      beginningBookPerShare: round(book),
      roePct: round(roe * 100),
      retention: round(retain),
      earningsPerShare: round(earnings),
      distributionsPerShare: round(distributions),
      endingBookPerShare: round(endingBook),
    })
    book = endingBook
  }
  const cumulative = {}
  for (let h = 1; h <= horizon; h++) {
    const earningsPct = 100 * years.slice(0, h).reduce((sum, row) => sum + row.earningsPerShare, 0) / book0
    const distributionsPct = 100 * years.slice(0, h).reduce((sum, row) => sum + row.distributionsPerShare, 0) / book0
    cumulative[String(h)] = {
      fiscalYear: SHARE_YEAR[h - 1],
      earningsPctOfBeginningBook: round(earningsPct),
      capitalGrowthPct: round(100 * (years[h - 1].endingBookPerShare / book0 - 1)),
      distributionsPctOfBeginningBook: round(distributionsPct),
    }
  }
  return {
    variant,
    base: {
      earningsBasePerShare: round(earnings0),
      tangibleBookPerShare: round(book0),
      roe0Pct: round(roe0 * 100),
      growthInputPct: round(g * 100),
      discountRatePct: round(r * 100),
      terminalGrowthPct: round(gT * 100),
      residualFadeYears: n,
      retentionStart: round(retainStart),
      retentionTerminal: round(retainStable),
      fiscalYears: [...SHARE_YEAR].slice(0, horizon),
    },
    years,
    cumulative,
  }
}

function buildIssuerClusters (bankRows, v4) {
  const bankSet = new Set(bankRows.map((row) => row.symbol))
  const pairFor = new Map()
  for (const pair of v4.crossListing ?? []) {
    if (bankSet.has(pair.a) && bankSet.has(pair.h)) {
      pairFor.set(pair.a, pair)
      pairFor.set(pair.h, pair)
    }
  }
  const canonicalFor = (symbol) => {
    const pair = pairFor.get(symbol)
    return pair && bankSet.has(pair.a) ? pair.a : symbol
  }
  const issuers = new Map()
  for (const row of bankRows) {
    const canonical = canonicalFor(row.symbol)
    if (!issuers.has(canonical)) {
      const pair = pairFor.get(canonical)
      issuers.set(canonical, {
        issuerKey: pair ? 'XL:' + pair.id : canonical,
        canonicalSymbol: canonical,
        listingSymbols: [],
      })
    }
    issuers.get(canonical).listingSymbols.push(row.symbol)
  }
  return { pairFor, canonicalFor, issuers }
}

export function buildBankValidationLedger () {
  const v4Text = readText(BANK_VALIDATION_V4_PATH)
  const v4 = JSON.parse(v4Text)
  if (v4.policyHash !== POLICY_V4_HASH) throw Error('Bank validation requires current v4 policy hash ' + POLICY_V4_HASH)
  const bankRows = Object.values(v4.entries).filter(isBankResidualRow).sort((a, b) => a.symbol.localeCompare(b.symbol))
  const { pairFor, canonicalFor, issuers } = buildIssuerClusters(bankRows, v4)
  const rows = bankRows.map((entry) => {
    const canonical = canonicalFor(entry.symbol)
    const snapshotPath = 'public/data/' + entry.symbol.replace(':', '-') + '.json'
    let lastAnnualPeriod = null
    if (existsSync(resolve(ROOT, snapshotPath))) {
      const annual = readJson(snapshotPath)?.financials?.annual ?? []
      lastAnnualPeriod = annual.map((row) => row.date).filter(Boolean).sort().at(-1) ?? null
    }
    const inputs = selectedInputs(entry)
    const modelCovered = hasCompleteResidualInputs(entry)
    const modelPath = modelCovered ? simulateResidualPath(inputs, { variant: 'residual-income-model', horizon: 3 }) : null
    const benchmarkPath = modelCovered ? simulateResidualPath(inputs, { variant: 'constant-driver-benchmark', horizon: 3 }) : null
    const pair = pairFor.get(entry.symbol)
    return {
      symbol: entry.symbol,
      name: entry.name ?? null,
      exchange: entry.symbol.split(':')[0],
      issuerKey: pair ? 'XL:' + pair.id : canonical,
      canonicalSymbol: canonical,
      primaryRow: canonical === entry.symbol,
      duplicateListing: canonical !== entry.symbol,
      status: entry.status,
      refusalReasons: entry.reasons ?? [],
      bankRoute: {
        classification: entry.inputs?.classification ?? null,
        industry: entry.inputs?.industry ?? null,
        routeIndustry: entry.inputs?.v4FinancialRouteEvidence?.industry ?? null,
        routeFinancial: entry.inputs?.v4FinancialRouteEvidence?.financial ?? null,
        routeEvidence: entry.inputs?.v4FinancialRouteEvidence ?? null,
      },
      currency: {
        reporting: entry.inputs?.reportingCurrency ?? null,
        perShare: entry.inputs?.perShareCurrency ?? null,
        valuation: entry.inputs?.valuationCurrency ?? null,
      },
      lastAnnualPeriod,
      inputs: inputs,
      modelCovered,
      modelPath,
      benchmarkPath,
    }
  })
  const issuerRows = [...issuers.values()].sort((a, b) => a.canonicalSymbol.localeCompare(b.canonicalSymbol)).map((issuer) => {
    const primary = rows.find((row) => row.symbol === issuer.canonicalSymbol)
    return {
      ...issuer,
      listingSymbols: issuer.listingSymbols.slice().sort(),
      name: primary?.name ?? null,
      modelCovered: primary?.modelCovered === true,
      refusalReasons: primary?.refusalReasons ?? [],
    }
  })
  const modelCoveredRows = rows.filter((row) => row.modelCovered).length
  const modelCoveredIssuers = issuerRows.filter((issuer) => issuer.modelCovered).length
  return {
    schemaVersion: 1,
    role: 'v4-bank-residual-income-validation-ledger',
    registrationId: BANK_VALIDATION_REGISTRATION_ID,
    generatedAt: BANK_VALIDATION_REGISTERED_AT.slice(0, 10),
    source: {
      v4Artifact: { file: BANK_VALIDATION_V4_PATH, sha256: sha256(v4Text), generatedAt: v4.generatedAt, policyHash: v4.policyHash },
      policyHash: POLICY_V4_HASH,
    },
    sample: {
      listingRows: rows.length,
      issuerClusters: issuerRows.length,
      primaryIssuerRows: issuerRows.length,
      duplicateListingRows: rows.filter((row) => row.duplicateListing).length,
      modelCoveredListings: modelCoveredRows,
      modelCoveredIssuers,
      refusedListings: rows.filter((row) => row.status !== 'ok').map((row) => row.symbol),
      refusedIssuers: issuerRows.filter((issuer) => !issuer.modelCovered).map((issuer) => issuer.canonicalSymbol),
      canonicalListingRule: 'A/H dual-listed banks use the A-share row as the canonical issuer row; the H-share row is kept only for duplicate-listing sensitivity analysis. HSBC uses its sole HK row.',
      primaryUnit: 'issuer cluster',
    },
    definitions: {
      fiscalYears: [...BANK_VALIDATION_FISCAL_YEARS],
      historicalModelPath: 'residualIncomeValue loop from frozen v4 inputs; path is a forecast, not an observed outcome.',
      perShareCurrencyNote: 'Per-share paths retain the v4 input/per-share currency; ratios are currency-invariant. Actual outcomes are measured in the issuer reporting currency and scaled by reported tangible common equity.',
    },
    issuers: issuerRows,
    rows,
  }
}

const OUTCOME_AMOUNT_FIELDS = Object.freeze(['netIncomeToCommon', 'tangibleCommonEquity', 'commonDividendsPaid', 'commonShareRepurchases', 'commonShareIssuance'])

function validDateString (value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00.000Z')
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function parseValidationDate (value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw Error('Invalid asOf Date')
    return value
  }
  if (typeof value === 'string') {
    const text = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00.000Z' : value
    const parsed = new Date(text)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  throw Error('Invalid asOf value ' + String(value))
}

function bankValidationReadDate (h) {
  const text = BANK_VALIDATION_READ_DATES[h]
  if (!text) throw Error('Unknown bank validation horizon ' + h)
  return parseValidationDate(text)
}

function sourceReasons (source, fiscalYear, readDate) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return ['missing-source']
  const reasons = []
  if (source.firstFiled !== true) reasons.push('not-first-filed')
  if (typeof source.accession !== 'string' || source.accession.trim() === '') reasons.push('missing-accession')
  if (typeof source.form !== 'string' || source.form.trim() === '') reasons.push('missing-form')
  if (!validDateString(source.filed)) reasons.push('invalid-filing-date')
  else {
    const filed = parseValidationDate(source.filed)
    const periodEnd = parseValidationDate(fiscalYear + '-12-31')
    if (filed.getTime() <= periodEnd.getTime()) reasons.push('filed-before-period-end')
    if (readDate && filed.getTime() > readDate.getTime()) reasons.push('filed-after-read-date')
  }
  return reasons
}

function claimReasons (claim) {
  if (!claim || typeof claim !== 'object' || Array.isArray(claim)) return ['missing-claim-status']
  if (claim.status === 'continuous') return []
  if (claim.status === 'successor-resolved') {
    const reasons = []
    if (claim.verified !== true) reasons.push('successor-not-verified')
    if (!finite(claim.attributionRatio) || Number(claim.attributionRatio) !== 1) reasons.push('successor-attribution-not-1:1')
    if (typeof claim.evidence !== 'string' || claim.evidence.trim() === '') reasons.push('successor-evidence-missing')
    return reasons
  }
  return ['corporate-action-unresolved']
}

function baselineReasons (row, readDate) {
  if (!row) return ['missing-baseline']
  const reasons = []
  if (String(row.fiscalYear) !== BANK_VALIDATION_BASELINE_YEAR) reasons.push('wrong-baseline-year')
  if (!finite(row.tangibleCommonEquity)) reasons.push('missing-baseline-tangible-common-equity')
  else if (!(Number(row.tangibleCommonEquity) > 0)) reasons.push('nonpositive-baseline-tangible-common-equity')
  for (const reason of sourceReasons(row.source, BANK_VALIDATION_BASELINE_YEAR, readDate)) reasons.push('baseline:' + reason)
  return reasons
}

function yearRowReasons (value, fiscalYear, readDate) {
  const reasons = []
  if (String(value.fiscalYear) !== String(fiscalYear)) reasons.push(fiscalYear + ':wrong-fiscal-year')
  for (const field of OUTCOME_AMOUNT_FIELDS) {
    if (!finite(value[field])) reasons.push('missing-' + fiscalYear + ':' + field)
  }
  if (finite(value.tangibleCommonEquity) && !(Number(value.tangibleCommonEquity) > 0)) reasons.push(fiscalYear + ':nonpositive-tangible-common-equity')
  for (const reason of sourceReasons(value.source, fiscalYear, readDate)) reasons.push(fiscalYear + ':' + reason)
  for (const reason of claimReasons(value.claim)) reasons.push(fiscalYear + ':' + reason)
  return reasons
}

function summarizeTargets (cases) {
  const targetKeys = ['earningsPct', 'capitalGrowthPct', 'distributionsPct']
  const targetNames = { earningsPct: 'earnings', capitalGrowthPct: 'capital', distributionsPct: 'distributions' }
  const stats = (values) => values.length ? { mean: round(mean(values), 4), median: round(median(values), 4), p90: round(quantile(values, 0.9), 4), max: round(Math.max(...values), 4) } : null
  const targets = {}
  for (const key of targetKeys) {
    const rows = cases.map((row) => {
      const modelSigned = row.model[key] - row.actual[key]
      const benchmarkSigned = row.benchmark[key] - row.actual[key]
      return {
        issuer: row.issuer,
        name: row.name,
        modelSigned,
        benchmarkSigned,
        modelAbs: Math.abs(modelSigned),
        benchmarkAbs: Math.abs(benchmarkSigned),
        improvement: Math.abs(benchmarkSigned) - Math.abs(modelSigned),
      }
    })
    const modelAbs = rows.map((row) => row.modelAbs)
    const benchmarkAbs = rows.map((row) => row.benchmarkAbs)
    const improvements = rows.map((row) => row.improvement)
    const n = rows.length
    const decileCount = n ? Math.max(1, Math.ceil(n * 0.10)) : 0
    const worst = (metric) => {
      const rowsByMetric = rows.slice().sort((a, b) => b[metric] - a[metric]).slice(0, decileCount)
      return {
        count: decileCount,
        thresholdAbsError: rowsByMetric.length ? round(rowsByMetric.at(-1)[metric], 4) : null,
        meanAbsError: rowsByMetric.length ? round(mean(rowsByMetric.map((row) => row[metric])), 4) : null,
        banks: rowsByMetric.map((row) => ({ issuer: row.issuer, name: row.name, absError: round(row[metric], 4) })),
      }
    }
    const modelWorst = worst('modelAbs')
    targets[targetNames[key]] = {
      n,
      errorUnit: 'percentage points of beginning tangible common equity',
      model: stats(modelAbs),
      benchmark: stats(benchmarkAbs),
      biasSignedModel: { mean: n ? round(mean(rows.map((row) => row.modelSigned)), 4) : null, median: n ? round(median(rows.map((row) => row.modelSigned)), 4) : null },
      biasSignedBenchmark: { mean: n ? round(mean(rows.map((row) => row.benchmarkSigned)), 4) : null, median: n ? round(median(rows.map((row) => row.benchmarkSigned)), 4) : null },
      benchmarkImprovement: {
        definition: 'benchmark absolute error minus model absolute error; positive means the model is closer',
        mean: n ? round(mean(improvements), 4) : null,
        median: n ? round(median(improvements), 4) : null,
        shareImproved: n ? round(rows.filter((row) => row.improvement > 0).length / n, 4) : null,
        bootstrap95Median: medianBootstrapCI(improvements),
      },
      worstDecile: { ...modelWorst, benchmark: worst('benchmarkAbs') },
    }
  }
  return targets
}

function scoreUnitHorizon (rowList, { h, readDate, baseline, yearByIssuer, unitLabel }) {
  const cases = []
  const unusable = []
  let outcomeComplete = 0
  for (const row of rowList) {
    const unit = row.symbol
    const symbol = row.canonicalSymbol
    const modelOk = row.modelCovered === true && Boolean(row.modelPath) && Boolean(row.benchmarkPath)
    const reasons = []
    if (!modelOk) reasons.push('model-uncovered')
    const base = baseline.get(symbol)
    const baseIssues = baselineReasons(base, readDate)
    if (baseIssues.length) reasons.push(...baseIssues)
    const years = []
    let yearsOk = true
    for (let t = 1; t <= h; t++) {
      const fy = BANK_VALIDATION_FISCAL_YEARS[t - 1]
      const value = yearByIssuer.get(symbol)?.get(fy)
      if (!value) { reasons.push('missing-' + fy); yearsOk = false; continue }
      const issues = yearRowReasons(value, fy, readDate)
      if (issues.length) { reasons.push(...issues); yearsOk = false; continue }
      years.push(value)
    }
    const outcomeOk = baseIssues.length === 0 && yearsOk
    if (outcomeOk) outcomeComplete += 1
    if (modelOk && outcomeOk) {
      const baseEquity = Number(base.tangibleCommonEquity)
      const earnings = 100 * years.reduce((sum, value) => sum + Number(value.netIncomeToCommon), 0) / baseEquity
      const capital = 100 * (Number(years.at(-1).tangibleCommonEquity) / baseEquity - 1)
      const distributions = 100 * years.reduce((sum, value) => sum + Number(value.commonDividendsPaid) + Number(value.commonShareRepurchases) - Number(value.commonShareIssuance), 0) / baseEquity
      const modelCum = row.modelPath.cumulative[String(h)]
      const benchmarkCum = row.benchmarkPath.cumulative[String(h)]
      const actual = { earningsPct: earnings, capitalGrowthPct: capital, distributionsPct: distributions }
      cases.push({
        issuer: unit,
        name: row.name,
        actual,
        model: { earningsPct: modelCum.earningsPctOfBeginningBook, capitalGrowthPct: modelCum.capitalGrowthPct, distributionsPct: modelCum.distributionsPctOfBeginningBook },
        benchmark: { earningsPct: benchmarkCum.earningsPctOfBeginningBook, capitalGrowthPct: benchmarkCum.capitalGrowthPct, distributionsPct: benchmarkCum.distributionsPctOfBeginningBook },
      })
    } else {
      unusable.push({ issuer: unit, reasons: [...new Set(reasons)] })
    }
  }
  const plural = unitLabel === 'Issuer' ? 'Issuers' : 'Listings'
  const coverage = {
    unit: unitLabel,
    ['universe' + plural]: rowList.length,
    ['modelCovered' + plural]: rowList.filter((row) => row.modelCovered === true).length,
    ['outcomeComplete' + plural]: outcomeComplete,
    ['pairedComplete' + plural]: cases.length,
    minimumPairedIssuers: MIN,
    adequateForComparison: cases.length >= MIN,
    ['usable' + plural]: cases.map((row) => row.issuer).sort(),
    ['unusable' + plural]: unusable.sort((a, b) => a.issuer.localeCompare(b.issuer)),
  }
  return { coverage, targets: summarizeTargets(cases) }
}

export function scoreBankValidation (ledger, outcomes = { baseline: [], years: [] }, { asOf = new Date().toISOString() } = {}) {
  const now = parseValidationDate(asOf)
  const readDates = { 1: bankValidationReadDate(1), 2: bankValidationReadDate(2), 3: bankValidationReadDate(3) }
  if (now.getTime() < readDates[1].getTime()) {
    throw Error('Bank validation outcomes cannot be read before ' + BANK_VALIDATION_READ_DATES[1])
  }
  const baseline = new Map((Array.isArray(outcomes?.baseline) ? outcomes.baseline : []).map((row) => [row.issuer, row]))
  const yearByIssuer = new Map()
  for (const row of Array.isArray(outcomes?.years) ? outcomes.years : []) {
    if (!yearByIssuer.has(row.issuer)) yearByIssuer.set(row.issuer, new Map())
    yearByIssuer.get(row.issuer).set(String(row.fiscalYear), row)
  }
  const primaryRows = ledger.rows.filter((row) => row.primaryRow === true)
  const byHorizon = {}
  const listingByHorizon = {}
  for (let h = 1; h <= 3; h++) {
    const readDate = readDates[h]
    if (now.getTime() < readDate.getTime()) {
      const locked = {
        horizonYears: h,
        readDate: BANK_VALIDATION_READ_DATES[h],
        locked: true,
        reason: 'Bank validation outcomes for this horizon cannot be read before ' + BANK_VALIDATION_READ_DATES[h],
      }
      byHorizon[String(h)] = locked
      listingByHorizon[String(h)] = { ...locked }
      continue
    }
    const primary = scoreUnitHorizon(primaryRows, { h, readDate, baseline, yearByIssuer, unitLabel: 'Issuer' })
    const listing = scoreUnitHorizon(ledger.rows, { h, readDate, baseline, yearByIssuer, unitLabel: 'Listing' })
    byHorizon[String(h)] = { horizonYears: h, readDate: BANK_VALIDATION_READ_DATES[h], coverage: primary.coverage, targets: primary.targets }
    listingByHorizon[String(h)] = { horizonYears: h, readDate: BANK_VALIDATION_READ_DATES[h], coverage: listing.coverage, targets: listing.targets }
  }
  return {
    schemaVersion: 1,
    role: 'v4-bank-residual-income-validation-results',
    registrationId: ledger.registrationId,
    generatedAt: BANK_VALIDATION_REGISTERED_AT,
    asOf: now.toISOString().slice(0, 10),
    primaryHorizon: 3,
    minimumPairedIssuers: MIN,
    allHorizonsOpen: [1, 2, 3].every((h) => now.getTime() >= readDates[h].getTime()),
    minimumMetAtAllHorizons: [1, 2, 3].every((h) => byHorizon[String(h)]?.locked !== true && byHorizon[String(h)].coverage.adequateForComparison),
    byHorizon,
    listingSensitivity: {
      primaryEvidence: false,
      unit: 'listed bank row',
      note: 'Includes the five duplicate H-share listings. Outcomes are correlated by issuer; sensitivity only, never primary evidence.',
      byHorizon: listingByHorizon,
    },
  }
}

export function buildBankValidationDataAudit (ledger, ledgerText) {
  const rows = ledger.rows
  const issuers = ledger.issuers
  const historicalSamples = [
    {
      file: 'scripts/research/v4-research-panel-2015.json',
      role: 'v4 development panel',
      companies: 30,
      financialInstitutions: 5,
      currentUsBankOverlap: ['AXP', 'JPM'],
      decisionDates: '2015',
      cleanForThisValidation: false,
      reason: 'Used in v4 research development; bank rows are not an untouched sample.',
    },
    {
      file: 'scripts/research/v4-research-holdout-2018.json',
      role: 'prior v4 research holdout',
      companies: 30,
      financialInstitutions: 5,
      currentUsBankOverlap: ['AXP', 'JPM'],
      decisionDates: '2017-2018',
      cleanForThisValidation: false,
      reason: 'Already consumed by the prior symmetricBlend holdout; panel carries v3 forecasts only and is not untouched.',
    },
    {
      file: 'scripts/research/v4-final-holdout-panel-2016.json',
      role: '2016 final-holdout panel',
      companies: 36,
      financialInstitutions: 0,
      currentUsBankOverlap: [],
      decisionDates: '2016-03-31',
      cleanForThisValidation: false,
      reason: 'No bank rows; previously used final holdout with one-year outcomes scored; not a bank sample.',
    },
    {
      file: 'scripts/research/v4-diagnostic-panel-2016.json',
      role: '2016 diagnostic panel',
      companies: 36,
      financialInstitutions: 0,
      currentUsBankOverlap: [],
      decisionDates: '2016-03-31',
      cleanForThisValidation: false,
      reason: 'No bank rows; used diagnostic panel.',
    },
    {
      file: 'scripts/research/v4-release-outcome-panel-2015.json',
      role: '2015 release-sample outcome panel',
      companies: 194,
      financialInstitutions: 47,
      currentUsBankOverlap: ['ALLY', 'CFG'],
      decisionDates: '2015-12-31',
      cleanForThisValidation: false,
      reason: 'Official release sample already scored; its financial rows were part of the used validation.',
    },
  ]
  return {
    schemaVersion: 1,
    role: 'v4-bank-residual-income-validation-data-audit',
    auditDate: BANK_VALIDATION_DECISION_AT,
    source: {
      ledger: { file: BANK_VALIDATION_LEDGER_PATH, sha256: ledgerText ? sha256(ledgerText) : null },
      v4Artifact: ledger.source.v4Artifact,
    },
    sampleAvailability: {
      listingRows: rows.length,
      issuerClusters: issuers.length,
      modelCoveredListings: rows.filter((row) => row.modelCovered).length,
      modelCoveredIssuers: issuers.filter((issuer) => issuer.modelCovered).length,
      refusedIssuers: issuers.filter((issuer) => !issuer.modelCovered).map((issuer) => issuer.canonicalSymbol),
      annualHistoryEnding2025: rows.filter((row) => row.lastAnnualPeriod === '2025-12').length,
      annualHistoryMissing: rows.filter((row) => row.lastAnnualPeriod !== '2025-12').map((row) => row.symbol),
      note: 'All counts are pre-outcome source availability only; they are not validation outcomes.',
    },
    historicalSampleAudit: {
      conclusion: 'No mature historical bank sample that was never used for development or model selection exists in the repository audit set. The only post-2016 panel found by the research-artifact scan is the 2018 DIA holdout, which was already consumed and has v3 forecasts only; the 2016 final holdout has no banks.',
      repositorySearch: 'Scanned scripts/research JSON artifacts for panel-like objects with at least five companies and decision/entry dates in 2017-2025; only scripts/research/v4-research-holdout-2018.json matched.',
      consumedPanels: historicalSamples,
      otherConsumedResearch: 'SPY 2011-2016, midcap 2013-2014, 2015 select-sector, 2015 release sample and 2010-2015 issuer-cohort panels are documented as used in v4 development/validation; see docs/GO_OPTION3_FRESH_COHORT_NOTES_2026-12-18.md and docs/FORECAST_VALIDATION.md.',
      noNewHistoricalBackfill: true,
    },
    futureOutcomeAvailability: {
      baselineFiscalYear: BANK_VALIDATION_BASELINE_YEAR,
      outcomeFiscalYears: [...BANK_VALIDATION_FISCAL_YEARS],
      firstPossibleOutcomeRead: BANK_VALIDATION_READ_DATES[1],
      fullThreeYearRead: BANK_VALIDATION_READ_DATES[3],
      readDates: BANK_VALIDATION_READ_DATES,
      firstFiledOnly: true,
      sources: {
        US: 'SEC EDGAR first-filed 10-K (XBRL/companyfacts; verify the statement lines in the filing).',
        HK: 'HKEXnews first-filed annual report / results announcement; HSBC may use its first-filed 20-F.',
        AShare: 'SSE/SZSE annual report and audited consolidated financial statements (CNINFO/issuer website).',
      },
      note: 'No FY2027-FY2029 outcome exists at registration; outcome coverage is later reported against the 42-issuer denominator, with missing items unresolved.',
    },
    requiredOutcomeFields: [
      'net income attributable to common shareholders',
      'tangible common equity (common equity attributable to parent less preferred/other equity and goodwill/intangibles)',
      'common cash dividends paid',
      'common share repurchases (cash)',
      'common share issuance proceeds (cash)',
    ],
    requiredProvenance: 'Every baseline and year row requires source { firstFiled: true, accession, form, filed: YYYY-MM-DD }; filed must be after the fiscal-year end and no later than the horizon read date.',
    requiredClaimStatus: 'Every year row requires claim { status: "continuous" } or a verified 1:1 successor-resolved claim with non-empty evidence; otherwise the outcome is unresolved.',
    entryRowsAuditNote: 'Entry-input paths for all 46 model-covered listings are frozen in the ledger; the single refused bank (NASDAQ:FCNCA) stays in the 42-issuer universe and is reported as model-uncovered.',
  }
}

function medianBootstrapCI (values) {
  if (!values.length) return null
  const rng = (() => {
    let state = BANK_VALIDATION_BOOTSTRAP.seed >>> 0
    return () => {
      state = (state + 0x6D2B79F5) | 0
      let t = Math.imul(state ^ (state >>> 15), 1 | state)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  })()
  const medians = []
  for (let replicate = 0; replicate < BANK_VALIDATION_BOOTSTRAP.replicates; replicate++) {
    const draw = []
    for (let index = 0; index < values.length; index++) draw.push(values[Math.floor(rng() * values.length)])
    medians.push(median(draw))
  }
  return [round(quantile(medians, 0.025), 4), round(quantile(medians, 0.975), 4)]
}

export function buildBankValidationProtocol (ledger, ledgerText, auditText, { tenYearProtocolSha256 = sha256(readText(BANK_VALIDATION_TEN_YEAR_PROTOCOL_PATH)) } = {}) {
  return {
    schemaVersion: 1,
    role: 'v4-bank-residual-income-fundamental-validation-protocol',
    registrationId: BANK_VALIDATION_REGISTRATION_ID,
    status: 'pre-registered-awaiting-outcomes',
    registeredAt: BANK_VALIDATION_REGISTERED_AT,
    registrationClass: 'prospective-outcome-blind-bank-model-driver-validation',
    publicClaimEffect: 'none',
    claimEffect: 'No public-claim upgrade. This is a separate validation of v4 bank residual-income driver paths. It does not alter the frozen ten-year global residual-income protocol, its 30 signals, its formal read conditions, the research-preview public claim, or the 23 completed historical cash series.',
    independence: {
      outcomeUnseenAtRegistration: true,
      sampleSelectionOutcomeBlind: true,
      predictionInputsFrozenBeforeOutcomes: true,
      historicalOutcomesReusedForThisValidation: false,
      tenYearProtocolReused: false,
      independentReviewRequiredBeforeClaimUse: true,
      postHocBankModelScope: true,
    },
    existingFrozen: {
      tenYearProtocolFile: BANK_VALIDATION_TEN_YEAR_PROTOCOL_PATH,
      tenYearProtocolSha256,
      thirtySignalsUnchanged: true,
      formalReadConditionsUnchanged: true,
      publicClaim: 'research-preview',
      historical23SeriesStatus: 'maintenance-only',
      modifiedByThisProtocol: false,
    },
    sample: {
      ledgerFile: BANK_VALIDATION_LEDGER_PATH,
      ledgerSha256: sha256(ledgerText),
      sourceArtifact: ledger.source.v4Artifact,
      inclusionRule: 'All rows in public/data/intrinsic/v4.json whose inputs.model is residual and whose bank route is v4 inputs.industry=bank, v4FinancialRouteEvidence.industry=bank, or an SHSE/SZSE issuer name containing 银行. No margin, outcome, or refusal filter.',
      listingRows: ledger.sample.listingRows,
      issuerClusters: ledger.sample.issuerClusters,
      duplicateListingRows: ledger.sample.duplicateListingRows,
      modelCoveredListings: ledger.sample.modelCoveredListings,
      modelCoveredIssuers: ledger.sample.modelCoveredIssuers,
      refusedIssuers: ledger.sample.refusedIssuers,
      primaryUnit: 'issuer cluster',
      canonicalListingRule: ledger.sample.canonicalListingRule,
      listingLevelSensitivity: 'The five duplicate H-share rows are retained with their own v4 paths for a separate 47-listing sensitivity table; they are not independent primary observations.',
    },
    horizon: {
      decisionAt: BANK_VALIDATION_DECISION_AT,
      entryAt: BANK_VALIDATION_ENTRY_AT,
      predictionInputsFrozenAt: BANK_VALIDATION_REGISTERED_AT,
      baselineFiscalYear: BANK_VALIDATION_BASELINE_YEAR,
      fiscalYears: [...BANK_VALIDATION_FISCAL_YEARS],
      noStubScoring: 'The 2026-12-28 to 2026-12-31 stub is not scored. The first three complete post-entry fiscal years are FY2027, FY2028 and FY2029; all 47 included listings have December fiscal year ends.',
      readDates: BANK_VALIDATION_READ_DATES,
      earliestVerificationAt: BANK_VALIDATION_READ_DATES[1],
      primaryHorizonYears: 3,
      buildPathsFromFrozenV4: 'Use each row ledger.inputs: base, tangibleBook, growth, discountRate, terminalGrowthRate, residualFadeYears. The ledger stores the resulting v4 path and the constant-driver benchmark path for every model-covered row.',
    },
    modelPath: {
      name: 'v4 residual-income driver path (no valuation PV is used in this validation)',
      equations: [
        'ROE0 = base / tangibleBook; r = discountRate/100; g = growth/100; gT = terminalGrowth/100; n = residualFadeYears.',
        'gS = clamp(gT, 0, r-0.005); kS = clamp(gS/r, 0, 1); k0 = clamp(g/ROE0, 0, 1).',
        'For t=1..3: w_t = 1 if n<=1 else (t-1)/(n-1); ROE_t = ROE0 + (r-ROE0)w_t; k_t = k0 + (kS-k0)w_t; E_t = B_{t-1} ROE_t; D_t = E_t(1-k_t); B_t = B_{t-1}(1+ROE_t k_t).',
        'B0=tangibleBook; cumulative earnings = sum(E_t)/B0; cumulative capital growth = B_H/B0-1; cumulative distributions = sum(D_t)/B0; each in percent.',
      ],
      inputs: 'Frozen v4 inputs.base (the final normalized/trend-adjusted earnings base), tangibleBook, growth, discountRate, terminalGrowthRate, residualFadeYears. The path mirrors the residualIncomeValue fade/retention loop, without adding present-value discounting.',
      fiscalYearMapping: 'Path year t=1,2,3 maps to FY2027, FY2028, FY2029.',
    },
    outcomes: {
      baseline: 'TCE_0 = first-filed FY2026 year-end tangible common equity (common equity attributable to parent common shareholders less goodwill and other intangible assets; NCI, preferred and other equity instruments excluded). Used only as the beginning denominator for FY2027 ratios; it is not a validation outcome.',
      commonEarnings: 'E_t = net income attributable to common shareholders for FY t. Actual cumulative earnings % = 100 * sum(E_t, t=1..H) / TCE_0. Base of reported net income: net income attributable to parent minus preferred/other equity instrument distributions, or the explicitly reported net income to common line.',
      tangibleCapital: 'B_t = tangible common equity at FY t year-end. Actual cumulative capital growth % = 100 * (B_H / B_0 - 1).',
      shareholderDistributions: 'D_t = common cash dividends paid + cash common share repurchases - cash proceeds from common share issuance. Actual cumulative distribution % = 100 * sum(D_t, t=1..H) / TCE_0. Shares withheld for employee taxes are excluded when separately reported; preferred/other equity coupons and redemptions are excluded.',
      errorDirection: 'Signed error = model cumulative % minus actual cumulative %. Absolute error uses the absolute value; the benchmark comparison uses benchmark absolute error minus model absolute error (positive means the model is better).',
      firstFiledRule: 'Use the first annual report filed for each fiscal year. Later amendments, restatements and comparative-year revisions are excluded. Every baseline and year outcome row must carry source { firstFiled: true, accession, form, filed }; filed must be YYYY-MM-DD, after the fiscal-year end and no later than the horizon read date. Missing or non-first-filed source makes the row unresolved.',
      sourceEvidenceRequired: ['source.firstFiled === true', 'source.accession non-empty', 'source.form non-empty', 'source.filed YYYY-MM-DD, after the fiscal-year end, no later than the horizon read date'],
      amountTypeRule: 'Outcome amounts must be JSON numbers or trimmed non-empty numeric strings. Blank strings, booleans, arrays and objects are missing, never zero.',
      readDateGuard: 'The scorer requires an asOf date (YYYY-MM-DD or ISO). It throws before 2028-05-01; a horizon whose read date is later than asOf is locked and not scored. Source filed dates after the horizon read date make that row unresolved. This is enforced by scoreBankValidation, not merely documented.',
      claimEvidenceRequired: 'Every year row must carry claim { status: "continuous" } or claim { status: "successor-resolved", verified: true, attributionRatio: 1, evidence: non-empty }. Missing, unverified, non-1:1 or unexplained changes are unresolved.',
      missingRule: 'Never impute, zero-fill or replace a missing outcome. Missing components make the affected horizon unresolved. Every frozen issuer stays in the coverage denominator.',
      corporateActionRule: 'Splits do not change total-dollar outcomes; treat them through total amounts. A merger, delisting, spin-off or other change that removes/changes the entry issuer\'s common-share claim during the horizon is unresolved unless a separately documented 1:1 successor attribution is verified and represented by an explicit claim record; no substitution is assumed.',
      fiscalYearEndRule: 'All current sample listings report December year ends. If an issuer changes fiscal year end before or during the horizon, affected annual outcomes are unresolved.',
      currencyRule: 'Outcome ratios use reporting-currency amounts and reported TCE; model paths are dimensionless (percent) from per-share quantities. No FX conversion is required for the primary metrics.',
      dataSources: {
        US: 'SEC EDGAR first-filed 10-K (XBRL): net income to common, parent common equity, preferred/other equity, goodwill, intangibles, common dividends, common share repurchases, common issuance.',
        HK: 'HKEXnews first-filed annual report/results announcement; HSBC may use its first-filed 20-F. Use consolidated statements in the reporting currency.',
        AShare: 'SSE/SZSE first-filed annual report and audited consolidated statements (balance sheet, income statement, cash-flow statement, statement of changes in equity).',
      },
    },
    benchmark: {
      label: 'constant-driver persistence (no fade)',
      definition: 'Use the same entry inputs, but hold ROE_t = ROE0 and retention_t = k0 constant for all t=1..3; apply the same B/E/D roll-forward as the model. This is a simple benchmark, not an alternative valuation model.',
    },
    metrics: {
      horizons: [1, 2, 3],
      primaryHorizon: 3,
      errorUnit: 'percentage points of beginning tangible common equity (or growth rate for the capital target)',
      errorStatistics: ['median absolute error', 'mean absolute error', '90th percentile absolute error', 'signed mean/median bias'],
      benchmarkComparison: 'For each horizon and target, report paired absolute-error reduction = benchmark abs error minus model abs error; median and mean in percentage points; share of issuers improved; 95% percentile bootstrap CI for the median paired reduction.',
      bootstrap: BANK_VALIDATION_BOOTSTRAP,
      worstDecile: 'At each horizon and target, sort by model absolute error descending and average the top ceil(0.10*N) issuers; report the threshold, mean absolute error and issuer names/values. The benchmark worst decile is reported too for comparison.',
      noOutcomePeeking: 'Do not read or score FY2027-FY2029 outcomes before their formal read dates. Report all horizons; the 3-year horizon is primary, while 1- and 2-year results are early-horizon diagnostics on their own complete cases.',
      readDateGuard: 'scoreBankValidation(ledger, outcomes, { asOf }) throws before 2028-05-01, locks any horizon whose read date is later than asOf, and rejects rows whose source filing date is later than the horizon read date.',
      resultSchema: 'byHorizon[H] and listingSensitivity.byHorizon[H] each contain coverage plus targets. Each target contains model, benchmark, biasSignedModel, biasSignedBenchmark, benchmarkImprovement and worstDecile; worstDecile contains the model top-decile fields plus worstDecile.benchmark for the benchmark top-decile fields.',
    },
    coverage: {
      universeDenominator: 42,
      minimumPairedIssuers: MIN,
      usableDefinition: 'An issuer is usable at horizon H if it has a frozen model path, a first-filed FY2026 TCE baseline, and complete first-filed FY2027..FY2027+H-1 outcomes for all three targets.',
      coverageMetrics: 'Model coverage, outcome coverage, paired coverage, usable issuer share and unresolved-reason list for each horizon; report against 42 issuers and separately against 47 listing rows.',
      smallSampleRule: 'If fewer than 30 issuers are paired at a horizon, report coverage and raw errors as descriptive only and do not conclude that the model beats the benchmark. No row is dropped to meet the minimum.',
      listingLevelSensitivity: 'Use all 47 listing rows including the five duplicate H-share rows only as a sensitivity (listingSensitivity.byHorizon); not primary evidence. The primary denominator stays 42 issuers in byHorizon.',
    },
    questions: {
      whichBanksUsable: 'coverage by horizon: usableIssuers and unusableIssuers with reasons; ledger lists all 47 rows and 42 issuers.',
      howMuchCoverage: 'modelCovered, outcomeComplete and pairedComplete counts and shares out of the 42-issuer universe at each horizon.',
      betterThanSimpleBenchmark: 'metrics at each horizon/target: median paired benchmark error reduction, share improved, bootstrap CI; model and benchmark error levels in percentage points.',
      worstDecile: 'metrics at each horizon/target: top-decile issuer count, threshold, mean absolute error, and names/values; the same fields for the benchmark are under worstDecile.benchmark.',
    },
    scoringInputs: 'The scorer takes the frozen ledger plus an outcomes object containing FY2026 baseline TCE and FY2027-FY2029 net income to common, year-end TCE, common dividends, repurchases, issuance, source/accession/filed/form on every baseline and year row, and explicit claim status on every year row. It requires asOf and never substitutes missing values.',
    limits: [
      'This tests the bank residual-income driver path (ROE, capital growth, distributions) over 1-3 years; it does not test price returns or the ten-year safety-margin claim.',
      'The 2016-2025 data are input/history for the frozen model; no 1-3 year outcome from a clean mature sample exists to run now.',
      'The bank subset and bank route were chosen from the current v4 model universe; this is a post-hoc model-domain scope, though outcomes are future and unseen.',
      'Results, even if favorable, do not upgrade the public claim; a separate confirmatory design and independent review remain required.',
    ],
    files: { ledger: BANK_VALIDATION_LEDGER_PATH, dataAudit: BANK_VALIDATION_AUDIT_PATH },
    hashes: {
      ledgerSha256: sha256(ledgerText),
      dataAuditSha256: sha256(auditText),
      v4ArtifactSha256: ledger.source.v4Artifact.sha256,
      tenYearProtocolSha256,
    },
    execution: { outcomeRead: false, outcomesRead: 0, resultFile: null, historicalRunPerformed: false, reason: 'No mature historical bank sample free of development/selection use exists in the repository audit set; prospective registration only.' },
  }
}

export function verifyBankValidationLedger (ledger) {
  const issues = []
  if (ledger?.registrationId !== BANK_VALIDATION_REGISTRATION_ID) issues.push('registrationId mismatch')
  const rows = Array.isArray(ledger?.rows) ? ledger.rows : []
  const issuers = Array.isArray(ledger?.issuers) ? ledger.issuers : []
  const primary = rows.filter((row) => row.primaryRow === true)
  const duplicates = rows.filter((row) => row.duplicateListing === true)
  if (rows.length !== 47) issues.push('ledger row count is not 47')
  if (issuers.length !== 42) issues.push('issuer count is not 42')
  if (primary.length !== 42) issues.push('primary row count is not 42')
  if (duplicates.length !== 5) issues.push('duplicate listing count is not 5')
  for (const row of rows) {
    const covered = hasCompleteResidualInputs({ status: row.status, inputs: row.inputs })
    if (covered !== row.modelCovered) issues.push(row.symbol + ': modelCovered differs from inputs')
    const expectedPath = covered ? simulateResidualPath(row.inputs, { variant: 'residual-income-model', horizon: 3 }) : null
    const expectedBenchmark = covered ? simulateResidualPath(row.inputs, { variant: 'constant-driver-benchmark', horizon: 3 }) : null
    if (JSON.stringify(expectedPath) !== JSON.stringify(row.modelPath)) issues.push(row.symbol + ': frozen model path does not reproduce from stored inputs')
    if (JSON.stringify(expectedBenchmark) !== JSON.stringify(row.benchmarkPath)) issues.push(row.symbol + ': frozen benchmark path does not reproduce from stored inputs')
  }
  const grouped = new Map()
  for (const row of rows) {
    if (!grouped.has(row.canonicalSymbol)) grouped.set(row.canonicalSymbol, [])
    grouped.get(row.canonicalSymbol).push(row.symbol)
  }
  for (const issuer of issuers) {
    const listing = (grouped.get(issuer.canonicalSymbol) ?? []).slice().sort()
    if (JSON.stringify(listing) !== JSON.stringify(issuer.listingSymbols)) issues.push(issuer.canonicalSymbol + ': issuer listing membership mismatch')
    const primaryRow = rows.find((row) => row.symbol === issuer.canonicalSymbol)
    if (!primaryRow || primaryRow.primaryRow !== true) issues.push(issuer.canonicalSymbol + ': canonical primary row missing')
    if (issuer.modelCovered !== (primaryRow?.modelCovered === true)) issues.push(issuer.canonicalSymbol + ': issuer model coverage mismatch')
  }
  if (ledger?.sample?.listingRows !== rows.length) issues.push('sample.listingRows mismatch')
  if (ledger?.sample?.issuerClusters !== issuers.length) issues.push('sample.issuerClusters mismatch')
  if (ledger?.sample?.duplicateListingRows !== duplicates.length) issues.push('sample.duplicateListingRows mismatch')
  if (ledger?.sample?.modelCoveredListings !== rows.filter((row) => row.modelCovered).length) issues.push('sample.modelCoveredListings mismatch')
  if (ledger?.sample?.modelCoveredIssuers !== issuers.filter((issuer) => issuer.modelCovered).length) issues.push('sample.modelCoveredIssuers mismatch')
  return issues
}

function writeJson (path, value) {
  const target = resolve(ROOT, path)
  const temporary = target + '.tmp'
  writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n')
  renameSync(temporary, target)
}
export function writeBankValidation () {
  const ledger = buildBankValidationLedger()
  const ledgerText = JSON.stringify(ledger, null, 2) + '\n'
  const audit = buildBankValidationDataAudit(ledger, ledgerText)
  const auditText = JSON.stringify(audit, null, 2) + '\n'
  const protocol = buildBankValidationProtocol(ledger, ledgerText, auditText)
  const protocolText = JSON.stringify(protocol, null, 2) + '\n'
  writeJson(BANK_VALIDATION_LEDGER_PATH, ledger)
  writeJson(BANK_VALIDATION_AUDIT_PATH, audit)
  writeJson(BANK_VALIDATION_PROTOCOL_PATH, protocol)
  return { ledger, audit, protocol, ledgerText, auditText, protocolText }
}
export function checkBankValidation () {
  const ledgerText = readText(BANK_VALIDATION_LEDGER_PATH)
  const ledger = JSON.parse(ledgerText)
  const issues = verifyBankValidationLedger(ledger)
  const audit = buildBankValidationDataAudit(ledger, ledgerText)
  const auditText = JSON.stringify(audit, null, 2) + '\n'
  if (auditText !== readText(BANK_VALIDATION_AUDIT_PATH)) issues.push('data audit differs from deterministic rebuild')
  const protocolText = readText(BANK_VALIDATION_PROTOCOL_PATH)
  const protocol = JSON.parse(protocolText)
  const rebuiltProtocol = buildBankValidationProtocol(ledger, ledgerText, auditText)
  if (JSON.stringify(rebuiltProtocol, null, 2) + '\n' !== protocolText) issues.push('protocol differs from deterministic rebuild')
  return { ok: issues.length === 0, issues, ledger, protocol }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-residual-income-validation.mjs')) {
  if (process.argv.includes('--write')) {
    const result = writeBankValidation()
    process.stdout.write(JSON.stringify({ written: true, sample: result.ledger.sample, registrationId: result.protocol.registrationId, earliestVerificationAt: result.protocol.horizon.earliestVerificationAt }, null, 2) + '\n')
  } else if (process.argv.includes('--check')) {
    const result = checkBankValidation()
    process.stdout.write(JSON.stringify({ ok: result.ok, issues: result.issues, registrationId: result.protocol.registrationId, sample: result.ledger.sample, earliestVerificationAt: result.protocol.horizon.earliestVerificationAt }, null, 2) + '\n')
    if (!result.ok) process.exitCode = 1
  } else {
    const ledger = buildBankValidationLedger()
    process.stdout.write(JSON.stringify({ registrationId: ledger.registrationId, sample: ledger.sample, issuers: ledger.issuers.map((issuer) => ({ issuer: issuer.canonicalSymbol, listings: issuer.listingSymbols, modelCovered: issuer.modelCovered })) }, null, 2) + '\n')
  }
}
