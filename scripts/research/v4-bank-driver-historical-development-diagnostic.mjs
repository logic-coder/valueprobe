#!/usr/bin/env node
// Exploratory development-only diagnostic for the v4 bank residual-income
// driver path on historical cohorts that were already consumed by v4
// development. It is NOT independent validation, NOT confirmatory evidence, and
// never reads the registered FY2027-FY2029 outcome window. It exists to show
// quickly why the old 1-3 year fade validation is uninformative and to make
// the design decision auditable.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync, gunzipSync } from 'node:zlib'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const HISTORICAL_DIAGNOSTIC_DATE = '2026-12-28'
export const HISTORICAL_SOURCE_SNAPSHOT_PATH = 'scripts/research/v4-evidence/v4-bank-driver-historical-development-source-snapshot.json.gz'
export const HISTORICAL_DIAGNOSTIC_PATH = 'docs/evidence/v4-bank-driver-historical-development-diagnostic-2026-12-28.json'
export const HISTORICAL_SOURCE_SNAPSHOT_ROLE = 'v4-bank-driver-historical-development-source-snapshot'
export const HISTORICAL_DIAGNOSTIC_ROLE = 'v4-bank-driver-historical-development-diagnostic'
export const HISTORICAL_HORIZONS = Object.freeze([1, 2, 3, 5, 10])
export const HISTORICAL_TARGETS = Object.freeze(['earnings', 'capitalGrowth', 'distributions'])
const FEATURE_FILES = [
  'scripts/research/v4-evidence/midcap-400-2014-v4-entry-features.json',
  'scripts/research/v4-evidence/midcap-400-2015-v4-entry-features.json',
  'scripts/research/v4-evidence/spy-500-2015-v4-entry-features.json',
]
const RELEVANT_CONCEPTS = [
  'NetIncomeLossAvailableToCommonStockholdersBasic',
  'NetIncomeLossAvailableToCommonStockholdersDiluted',
  'NetIncomeLoss',
  'DividendsPreferredStockCash',
  'PreferredStockDividendsAndOtherAdjustments',
  'PreferredStockDividendsIncomeStatementImpact',
  'DividendsPreferredStock',
  'OtherPreferredStockDividendsAndAdjustments',
  'PreferredStockSharesOutstanding',
  'StockholdersEquity',
  'PreferredStockValue',
  'PreferredStockValueOutstanding',
  'PreferredStockIncludingAdditionalPaidInCapital',
  'PreferredStockIncludingAdditionalPaidInCapitalNetOfDiscount',
  'Goodwill',
  'IntangibleAssetsNetExcludingGoodwill',
  'FiniteLivedIntangibleAssetsNet',
  'IndefiniteLivedIntangibleAssetsExcludingGoodwill',
  'OtherIntangibleAssetsNet',
  'IntangibleAssetsGrossExcludingGoodwill',
  'FiniteLivedIntangibleAssetsAccumulatedAmortization',
  'PaymentsOfDividendsCommonStock',
  'PaymentsOfDividends',
  'PaymentsOfDividendsPreferredStockAndPreferenceStock',
  'PaymentsOfDividendsRedeemablePreferredStock',
  'DividendsCommonStockCash',
  'PaymentsForRepurchaseOfCommonStock',
  'ProceedsFromIssuanceOfCommonStock',
  'ProceedsFromStockOptionsExercised',
  'ProceedsFromIssuanceOfSharesUnderIncentiveAndShareBasedCompensationPlans',
  'ProceedsFromEmployeeStockPurchasePlans',
]
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJsonPath = (path) => JSON.parse(readText(path))
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n'
const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
const round = (value, digits = 6) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null
const mean = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
function median (values) {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b)
  if (!sorted.length) return null
  const mid = Math.floor((sorted.length - 1) / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid] + sorted[mid + 1]) / 2
}

export function readHistoricalSourceSnapshot () {
  return JSON.parse(gunzipSync(readFileSync(resolve(ROOT, HISTORICAL_SOURCE_SNAPSHOT_PATH))).toString('utf8'))
}
export function historicalSnapshotContentSha256 (snapshot) {
  return sha256(JSON.stringify(snapshot))
}

function filteredFacts (companyfacts) {
  const allowed = new Set(RELEVANT_CONCEPTS)
  const us = companyfacts?.facts?.['us-gaap'] ?? {}
  const out = {}
  for (const [name, concept] of Object.entries(us)) {
    if (!allowed.has(name)) continue
    const units = {}
    for (const [unit, rows] of Object.entries(concept?.units ?? {})) {
      const keep = (Array.isArray(rows) ? rows : []).filter((row) =>
        row.form === '10-K' && typeof row.end === 'string' &&
        row.end >= '2012-12-31' && row.end <= '2025-12-31' &&
        typeof row.filed === 'string' && row.filed > row.end)
      if (keep.length) units[unit] = keep
    }
    if (Object.keys(units).length) out[name] = { label: concept.label ?? null, units }
  }
  return out
}

function requiredInputs (raw) {
  const base = finite(raw.base) ? Number(raw.base) : finite(raw.eps) ? Number(raw.eps) : null
  const tangibleBook = finite(raw.tangibleBook) ? Number(raw.tangibleBook) : null
  const growth = finite(raw.growth) ? Number(raw.growth) : null
  const discountRate = finite(raw.discountRate) ? Number(raw.discountRate) : null
  const terminalGrowthRate = finite(raw.terminalGrowthRate) ? Number(raw.terminalGrowthRate) : null
  const residualFadeYears = finite(raw.residualFadeYears) ? Number(raw.residualFadeYears) : null
  if (!(base > 0) || !(tangibleBook > 0) || growth === null || discountRate === null || terminalGrowthRate === null || !(residualFadeYears >= 1)) return null
  return { base, tangibleBook, growth, discountRate, terminalGrowthRate, residualFadeYears }
}

export function buildHistoricalSourceSnapshotFromRaw ({ rawDir = 'tmp-bank-outcome-audit' } = {}) {
  const base = resolve(ROOT, rawDir)
  const sourceFiles = []
  const featureCandidates = []
  for (const file of FEATURE_FILES) {
    const bytes = readFileSync(resolve(ROOT, file))
    const parsed = JSON.parse(bytes.toString('utf8'))
    sourceFiles.push({ kind: 'feature-file', file, sha256: sha256(bytes), bytes: bytes.length })
    for (const row of parsed.rows ?? []) {
      if (row.status !== 'ok' || row.inputs?.model !== 'residual') continue
      featureCandidates.push({ file, decisionAt: parsed.decisionAt, ticker: row.ticker, cik: row.cik, inputs: row.inputs })
    }
  }
  const bankMeta = new Map()
  for (const row of featureCandidates) {
    if (bankMeta.has(row.cik)) continue
    const cik = String(row.cik).padStart(10, '0')
    const submissionsPath = resolve(base, 'submissions/CIK' + cik + '.json')
    if (!existsSync(submissionsPath)) continue
    const submissions = JSON.parse(readFileSync(submissionsPath, 'utf8'))
    const sic = Number(submissions.sic)
    if (!(sic >= 6020 && sic <= 6022)) continue
    const factsPath = resolve(base, 'companyfacts/CIK' + cik + '.json')
    if (!existsSync(factsPath)) continue
    const factsBytes = readFileSync(factsPath)
    const submissionsBytes = readFileSync(submissionsPath)
    const companyfacts = JSON.parse(factsBytes.toString('utf8'))
    bankMeta.set(row.cik, {
      ticker: row.ticker,
      cik: row.cik,
      name: submissions.name ?? null,
      sic,
      sicDescription: submissions.sicDescription ?? null,
      facts: filteredFacts(companyfacts),
    })
    sourceFiles.push({ kind: 'sec-companyfacts', file: 'companyfacts/CIK' + cik + '.json', sha256: sha256(factsBytes), bytes: factsBytes.length, cik: row.cik })
    sourceFiles.push({ kind: 'sec-submissions', file: 'submissions/CIK' + cik + '.json', sha256: sha256(submissionsBytes), bytes: submissionsBytes.length, cik: row.cik })
  }
  const exclusions = { candidateRows: featureCandidates.length, nonBankSic: 0, invalidInputs: 0, missingBankFacts: 0, nonDecemberFiscalYearEnd: 0, selected: 0 }
  const featureRows = []
  for (const row of featureCandidates) {
    if (!bankMeta.has(row.cik)) { exclusions.nonBankSic += 1; continue }
    const inputs = requiredInputs(row.inputs)
    if (!inputs) { exclusions.invalidInputs += 1; continue }
    if (!String(row.inputs.baseAsOf ?? '').endsWith('-12-31')) { exclusions.nonDecemberFiscalYearEnd += 1; continue }
    featureRows.push({
      cohort: FEATURE_FILES.find((file) => file === row.file)?.split('/').at(-1).replace('-v4-entry-features.json', ''),
      decisionAt: row.decisionAt,
      ticker: row.ticker,
      cik: row.cik,
      baseAsOf: row.inputs.baseAsOf,
      baseYear: Number(String(row.inputs.baseAsOf).slice(0, 4)),
      inputs,
      sourceFeatureFile: row.file,
    })
  }
  exclusions.selected = featureRows.length
  const usedCiks = new Set(featureRows.map((row) => row.cik))
  const companies = Object.fromEntries([...bankMeta.entries()].filter(([cik]) => usedCiks.has(cik)).map(([cik, value]) => [String(cik), value]))
  const usedSourceFiles = sourceFiles.filter((entry) => entry.kind === 'feature-file' || usedCiks.has(entry.cik))
  return {
    schemaVersion: 1,
    role: HISTORICAL_SOURCE_SNAPSHOT_ROLE,
    preparedAt: HISTORICAL_DIAGNOSTIC_DATE,
    evidenceUse: 'development-only',
    confirmatory: false,
    publicClaimEffect: 'none',
    sampleIsConsumed: true,
    purpose: 'Compact snapshot for a development-only historical diagnostic of the v4 bank residual-income driver path. It uses historical cohorts already consumed by v4 development and does not contain the registered FY2027-FY2029 outcome window.',
    selectionRule: 'Rows with status=ok and inputs.model=residual in the three committed 2014/2015 v4 entry-feature files, CIK SIC 6020-6022 (SEC submissions), required v4 driver inputs present, baseAsOf on December 31, and companyfacts available. No outcome filter.',
    sourceFiles: usedSourceFiles,
    exclusions,
    featureRows,
    companies,
  }
}

export function writeHistoricalSourceSnapshot ({ rawDir = 'tmp-bank-outcome-audit' } = {}) {
  const snapshot = buildHistoricalSourceSnapshotFromRaw({ rawDir })
  const target = resolve(ROOT, HISTORICAL_SOURCE_SNAPSHOT_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, gzipSync(Buffer.from(jsonText(snapshot)), { level: 9 }))
  renameSync(temporary, target)
  return snapshot
}

function pick (company, fiscalYear, names, { flow = false, unit = 'USD' } = {}) {
  for (const name of names) {
    const concept = company.facts?.[name]
    if (!concept) continue
    let rows = []
    for (const [unitName, values] of Object.entries(concept.units ?? {})) {
      if (unitName !== unit) continue
      rows = rows.concat((values ?? []).filter((row) =>
        row.form === '10-K' && row.end === fiscalYear + '-12-31' &&
        (!flow || row.start === fiscalYear + '-01-01') &&
        typeof row.filed === 'string' && row.filed > row.end))
    }
    rows.sort((a, b) => a.filed.localeCompare(b.filed) || String(a.accn).localeCompare(String(b.accn)))
    if (rows.length) return { name, val: Number(rows[0].val), filed: rows[0].filed, accn: rows[0].accn }
  }
  return null
}

export function extractHistoricalYear (company, fiscalYear) {
  const niDirect = pick(company, fiscalYear, ['NetIncomeLossAvailableToCommonStockholdersBasic', 'NetIncomeLossAvailableToCommonStockholdersDiluted'], { flow: true })
  const niParent = pick(company, fiscalYear, ['NetIncomeLoss'], { flow: true })
  const prefDiv = pick(company, fiscalYear, ['DividendsPreferredStockCash', 'PreferredStockDividendsAndOtherAdjustments', 'PreferredStockDividendsIncomeStatementImpact', 'DividendsPreferredStock', 'OtherPreferredStockDividendsAndAdjustments'], { flow: true })
  const prefShares = pick(company, fiscalYear, ['PreferredStockSharesOutstanding'], { unit: 'shares' })
  let netIncomeToCommon = null
  if (niDirect) netIncomeToCommon = niDirect.val
  else if (niParent && prefDiv) netIncomeToCommon = niParent.val - prefDiv.val
  else if (niParent && prefShares && prefShares.val === 0) netIncomeToCommon = niParent.val
  const se = pick(company, fiscalYear, ['StockholdersEquity'])
  const prefEq = pick(company, fiscalYear, ['PreferredStockValue', 'PreferredStockValueOutstanding', 'PreferredStockIncludingAdditionalPaidInCapital', 'PreferredStockIncludingAdditionalPaidInCapitalNetOfDiscount'])
  let preferredEquity = null
  if (prefEq) preferredEquity = prefEq.val
  else if (prefShares && prefShares.val === 0) preferredEquity = 0
  const goodwill = pick(company, fiscalYear, ['Goodwill'])
  const intangNet = pick(company, fiscalYear, ['IntangibleAssetsNetExcludingGoodwill'])
  const finiteNet = pick(company, fiscalYear, ['FiniteLivedIntangibleAssetsNet'])
  const indefinite = pick(company, fiscalYear, ['IndefiniteLivedIntangibleAssetsExcludingGoodwill'])
  const otherNet = pick(company, fiscalYear, ['OtherIntangibleAssetsNet'])
  const intGross = pick(company, fiscalYear, ['IntangibleAssetsGrossExcludingGoodwill'])
  const accum = pick(company, fiscalYear, ['FiniteLivedIntangibleAssetsAccumulatedAmortization'])
  let intangibles = null
  if (intangNet) intangibles = intangNet.val
  else if (finiteNet || indefinite || otherNet) intangibles = [finiteNet, indefinite, otherNet].filter(Boolean).reduce((sum, row) => sum + row.val, 0)
  else if (intGross && accum) intangibles = intGross.val - accum.val
  let tangibleCommonEquity = null
  if (se && preferredEquity !== null && goodwill && intangibles !== null) tangibleCommonEquity = se.val - preferredEquity - goodwill.val - intangibles
  const divCommon = pick(company, fiscalYear, ['PaymentsOfDividendsCommonStock'], { flow: true })
  const divTotal = pick(company, fiscalYear, ['PaymentsOfDividends'], { flow: true })
  const prefPaid = pick(company, fiscalYear, ['PaymentsOfDividendsPreferredStockAndPreferenceStock', 'PaymentsOfDividendsRedeemablePreferredStock'], { flow: true })
  let commonDividendsPaid = null
  if (divCommon) commonDividendsPaid = divCommon.val
  else if (divTotal && prefPaid) commonDividendsPaid = divTotal.val - prefPaid.val
  else if (divTotal && prefShares && prefShares.val === 0) commonDividendsPaid = divTotal.val
  const repurchase = pick(company, fiscalYear, ['PaymentsForRepurchaseOfCommonStock'], { flow: true })
  const issuance = pick(company, fiscalYear, ['ProceedsFromIssuanceOfCommonStock'], { flow: true })
  const optionFacts = ['ProceedsFromStockOptionsExercised', 'ProceedsFromIssuanceOfSharesUnderIncentiveAndShareBasedCompensationPlans', 'ProceedsFromEmployeeStockPurchasePlans']
    .map((name) => pick(company, fiscalYear, [name], { flow: true })).filter(Boolean)
  let commonShareIssuance = null
  if (issuance && issuance.val >= 0) commonShareIssuance = issuance.val
  else if (!issuance && optionFacts.length) commonShareIssuance = optionFacts.reduce((sum, row) => sum + row.val, 0)
  return {
    netIncomeToCommon,
    tangibleCommonEquity,
    commonDividendsPaid,
    commonShareRepurchases: repurchase ? repurchase.val : null,
    commonShareIssuance,
  }
}

export function simulateDriverPath (inputs, variant, horizon = 10) {
  const book0 = Number(inputs.tangibleBook)
  const earnings0 = Number(inputs.base)
  const r = Number(inputs.discountRate) / 100
  const g = Number(inputs.growth) / 100
  const terminalGrowth = Number(inputs.terminalGrowthRate) / 100
  const n = Math.max(1, Math.round(Number(inputs.residualFadeYears)))
  if (!(book0 > 0) || !(earnings0 > 0) || !Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(terminalGrowth)) return null
  const roe0 = earnings0 / book0
  const stableGrowth = r > 0 ? Math.min(Math.max(terminalGrowth, 0), r - 0.005) : Math.max(terminalGrowth, 0)
  const stableRetention = r > 0 ? Math.min(1, Math.max(0, stableGrowth / r)) : 1
  const startRetention = roe0 > 0 ? Math.min(1, Math.max(0, g / roe0)) : stableRetention
  let book = book0
  const cumulative = {}
  let earningsSum = 0
  let distributionSum = 0
  for (let t = 1; t <= horizon; t++) {
    const weight = n <= 1 ? 1 : (t - 1) / (n - 1)
    const roe = variant === 'benchmark' ? roe0 : roe0 + (r - roe0) * weight
    const retention = variant === 'benchmark' ? startRetention : startRetention + (stableRetention - startRetention) * weight
    const earnings = book * roe
    const distributions = earnings * (1 - retention)
    earningsSum += earnings
    distributionSum += distributions
    book *= 1 + roe * retention
    cumulative[String(t)] = {
      earningsPctOfBeginningBook: round(100 * earningsSum / book0),
      capitalGrowthPct: round(100 * (book / book0 - 1)),
      distributionsPctOfBeginningBook: round(100 * distributionSum / book0),
    }
  }
  return cumulative
}

function summarizeCases (cases) {
  if (!cases.length) return { nRows: 0, nUniqueBanks: 0, modelMae: null, benchmarkMae: null, meanPairedImprovement: null, medianPairedImprovement: null, shareImproved: null, modelBiasMean: null, benchmarkBiasMean: null }
  const modelAbs = cases.map((row) => Math.abs(row.model - row.actual))
  const benchmarkAbs = cases.map((row) => Math.abs(row.benchmark - row.actual))
  const improvements = cases.map((row) => Math.abs(row.benchmark - row.actual) - Math.abs(row.model - row.actual))
  return {
    nRows: cases.length,
    nUniqueBanks: new Set(cases.map((row) => row.cik)).size,
    modelMae: round(mean(modelAbs), 6),
    benchmarkMae: round(mean(benchmarkAbs), 6),
    meanPairedImprovement: round(mean(improvements), 6),
    medianPairedImprovement: round(median(improvements), 6),
    shareImproved: round(improvements.filter((value) => value > 0).length / improvements.length, 6),
    modelBiasMean: round(mean(cases.map((row) => row.model - row.actual)), 6),
    benchmarkBiasMean: round(mean(cases.map((row) => row.benchmark - row.actual)), 6),
  }
}

export function buildHistoricalDiagnostic (snapshot) {
  if (snapshot?.role !== HISTORICAL_SOURCE_SNAPSHOT_ROLE) throw Error('Unexpected historical source snapshot role')
  const targets = { earnings: 'earningsPctOfBeginningBook', capitalGrowth: 'capitalGrowthPct', distributions: 'distributionsPctOfBeginningBook' }
  const rows = []
  const results = {}
  for (const horizon of HISTORICAL_HORIZONS) results[String(horizon)] = {}
  const fadeYears = []
  for (const feature of snapshot.featureRows) {
    const company = snapshot.companies[String(feature.cik)]
    if (!company) throw Error('Missing company for ' + feature.ticker)
    const base = extractHistoricalYear(company, feature.baseYear)
    const outcomes = Array.from({ length: 10 }, (_, index) => extractHistoricalYear(company, feature.baseYear + index + 1))
    const model = simulateDriverPath(feature.inputs, 'model', 10)
    const benchmark = simulateDriverPath(feature.inputs, 'benchmark', 10)
    if (!model || !benchmark) throw Error('Could not simulate path for ' + feature.ticker)
    fadeYears.push(feature.inputs.residualFadeYears)
    rows.push({ feature, base, outcomes, model, benchmark })
  }
  for (const horizon of HISTORICAL_HORIZONS) {
    const usable = rows.filter((row) => row.base.tangibleCommonEquity > 0)
    for (const target of HISTORICAL_TARGETS) {
      const cases = []
      for (const row of usable) {
        const years = row.outcomes.slice(0, horizon)
        let actual = null
        if (target === 'earnings' && years.every((year) => year.netIncomeToCommon !== null)) {
          actual = 100 * years.reduce((sum, year) => sum + year.netIncomeToCommon, 0) / row.base.tangibleCommonEquity
        } else if (target === 'capitalGrowth' && years.every((year) => year.tangibleCommonEquity !== null)) {
          actual = 100 * (years.at(-1).tangibleCommonEquity / row.base.tangibleCommonEquity - 1)
        } else if (target === 'distributions' && years.every((year) => year.commonDividendsPaid !== null && year.commonShareRepurchases !== null && year.commonShareIssuance !== null)) {
          actual = 100 * years.reduce((sum, year) => sum + year.commonDividendsPaid + year.commonShareRepurchases - year.commonShareIssuance, 0) / row.base.tangibleCommonEquity
        }
        if (actual === null) continue
        cases.push({
          ticker: row.feature.ticker,
          cik: row.feature.cik,
          cohort: row.feature.cohort,
          baseYear: row.feature.baseYear,
          actual: round(actual, 6),
          model: row.model[String(horizon)][targets[target]],
          benchmark: row.benchmark[String(horizon)][targets[target]],
        })
      }
      results[String(horizon)][target] = { ...summarizeCases(cases), cases }
    }
  }
  const h1Rows = rows.filter((row) => JSON.stringify(row.model['1']) === JSON.stringify(row.benchmark['1']))
  const uniqueCiks = new Set(snapshot.featureRows.map((row) => row.cik))
  const baseTceAvailableRows = rows.filter((row) => row.base.tangibleCommonEquity !== null).length
  const basePositiveTceRows = rows.filter((row) => row.base.tangibleCommonEquity > 0).length
  const baseNetIncomeAvailableRows = rows.filter((row) => row.base.netIncomeToCommon !== null).length
  return {
    schemaVersion: 1,
    role: HISTORICAL_DIAGNOSTIC_ROLE,
    generatedAt: HISTORICAL_DIAGNOSTIC_DATE,
    evidenceUse: 'development-only',
    confirmatory: false,
    sampleIsConsumed: true,
    publicClaimEffect: 'none',
    notForFrozenRegistration: true,
    frozenProspectiveOutcomeRead: false,
    historicalOutcomesUsed: true,
    sample: {
      cohortRows: snapshot.featureRows.length,
      uniqueBanks: uniqueCiks.size,
      cohorts: [...new Set(snapshot.featureRows.map((row) => row.cohort))],
      baseYearDistribution: Object.fromEntries([...new Set(snapshot.featureRows.map((row) => row.baseYear))].sort().map((year) => [String(year), snapshot.featureRows.filter((row) => row.baseYear === year).length])),
      selectionRule: snapshot.selectionRule,
      exclusions: snapshot.exclusions,
      baseCoverage: {
        rows: rows.length,
        baseTceAvailableRows,
        baseTceMissingRows: rows.length - baseTceAvailableRows,
        basePositiveTceRows,
        baseNetIncomeAvailableRows,
        note: 'Target metrics only begin from rows with a positive reported base-year TCE; the 38-row cohort is not the metric denominator.',
      },
      sourceSnapshot: { file: HISTORICAL_SOURCE_SNAPSHOT_PATH, contentSha256: historicalSnapshotContentSha256(snapshot) },
    },
    horizonAlignment: 'Model and actual start from the same reported base fiscal year (baseAsOf). Horizon H uses the next H complete December fiscal years. This deliberately fixes the alignment defect identified in the frozen prospective protocol and is not a repair of that protocol.',
    modelMechanismChecks: {
      residualFadeYears: { min: Math.min(...fadeYears), median: median(fadeYears), max: Math.max(...fadeYears) },
      fadeWeightAtH1: 0,
      rowsModelEqualsBenchmarkAtH1: h1Rows.length,
      allRowsModelEqualsBenchmarkAtH1: h1Rows.length === rows.length,
      fadeWeightAtH3Max: round(Math.max(...fadeYears.map((years) => years <= 1 ? 1 : 2 / (years - 1))), 6),
    },
    metrics: results,
    limitations: [
      'Development-only re-use of historical cohorts that were already consumed by v4 model development; not independent validation and not evidence for a public claim.',
      'No outcome-registry selection was used; complete cases differ by horizon and target, and counts are small and clustered by bank.',
      'Only a minority of the 38 cohort rows have a positive reported base-year TCE; the missing baseline is disclosed in sample.baseCoverage and is never zero-filled.',
      'The diagnostic aligns base and horizon years to the model inputs explicitly; it does not modify or rescue the frozen prospective registration.',
      'All outcomes are earlier than the registered FY2027-FY2029 window; no registered outcome was read.',
    ],
    conclusion: 'The old register has low sensitivity for distinguishing fade from persistence over 1-3 years: H=1 is identical by construction and fade weights at H=3 are at most 2/(n-1). This consumed-sample diagnostic is descriptive only and supported withdrawing that design before any outcome read.',
  }
}

export function writeHistoricalDiagnostic () {
  const snapshot = readHistoricalSourceSnapshot()
  const diagnostic = buildHistoricalDiagnostic(snapshot)
  const target = resolve(ROOT, HISTORICAL_DIAGNOSTIC_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, jsonText(diagnostic))
  renameSync(temporary, target)
  return diagnostic
}

export function checkHistoricalDiagnostic ({ verifyRaw = false, rawDir = 'tmp-bank-outcome-audit' } = {}) {
  const issues = []
  const snapshot = readHistoricalSourceSnapshot()
  const actual = readJsonPath(HISTORICAL_DIAGNOSTIC_PATH)
  const expected = buildHistoricalDiagnostic(snapshot)
  if (jsonText(expected) !== jsonText(actual)) issues.push('historical diagnostic differs from deterministic rebuild from the committed snapshot')
  if (snapshot.evidenceUse !== 'development-only' || snapshot.confirmatory !== false || snapshot.sampleIsConsumed !== true) issues.push('historical snapshot is not marked development-only/consumed')
  if (snapshot.role !== HISTORICAL_SOURCE_SNAPSHOT_ROLE || snapshot.publicClaimEffect !== 'none') issues.push('historical snapshot role/claim marker is wrong')
  if (verifyRaw) {
    try {
      const rebuilt = buildHistoricalSourceSnapshotFromRaw({ rawDir })
      if (JSON.stringify(rebuilt) !== JSON.stringify(snapshot)) issues.push('committed historical snapshot differs from raw rebuild')
      for (const entry of snapshot.sourceFiles) {
        const file = entry.kind === 'feature-file' ? resolve(ROOT, entry.file) : resolve(ROOT, rawDir, entry.file)
        if (!existsSync(file)) { issues.push('missing raw source file ' + entry.file); continue }
        const bytes = readFileSync(file)
        if (sha256(bytes) !== entry.sha256 || bytes.length !== entry.bytes) issues.push('raw source changed: ' + entry.file)
      }
    } catch (error) {
      issues.push('raw historical source verification failed: ' + error.message)
    }
  }
  return { ok: issues.length === 0, issues, diagnostic: expected, snapshot }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-driver-historical-development-diagnostic.mjs')) {
  const args = process.argv.slice(2)
  const index = args.indexOf('--raw-dir')
  const rawDir = index >= 0 ? args[index + 1] : 'tmp-bank-outcome-audit'
  try {
    if (args.includes('--prepare')) {
      const snapshot = writeHistoricalSourceSnapshot({ rawDir })
      process.stdout.write(JSON.stringify({ prepared: true, file: HISTORICAL_SOURCE_SNAPSHOT_PATH, sourceFiles: snapshot.sourceFiles.length, rows: snapshot.featureRows.length, companies: Object.keys(snapshot.companies).length, contentSha256: historicalSnapshotContentSha256(snapshot) }, null, 2) + '\n')
    } else if (args.includes('--write')) {
      const diagnostic = writeHistoricalDiagnostic()
      process.stdout.write(JSON.stringify({ written: true, file: HISTORICAL_DIAGNOSTIC_PATH, sample: diagnostic.sample, evidenceUse: diagnostic.evidenceUse, confirmatory: diagnostic.confirmatory, h1: diagnostic.modelMechanismChecks }, null, 2) + '\n')
    } else if (args.includes('--check')) {
      const result = checkHistoricalDiagnostic({ verifyRaw: args.includes('--verify-raw'), rawDir })
      process.stdout.write(JSON.stringify({ ok: result.ok, issues: result.issues, sample: result.diagnostic.sample, h1: result.diagnostic.modelMechanismChecks, evidenceUse: result.diagnostic.evidenceUse, confirmatory: result.diagnostic.confirmatory }, null, 2) + '\n')
      if (!result.ok) process.exitCode = 1
    } else {
      process.stderr.write('Usage: v4-bank-driver-historical-development-diagnostic.mjs [--prepare|--write|--check] [--raw-dir <dir>] [--verify-raw]\n')
      process.exitCode = 1
    }
  } catch (error) {
    process.stderr.write(error.message + '\n')
    process.exitCode = 1
  }
}
