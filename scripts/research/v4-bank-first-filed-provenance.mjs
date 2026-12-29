#!/usr/bin/env node
// Minimal first-filed provenance overlay for the five bank scoring amount fields
// and period-end shares, for CBSH, BNY and PB. Development-only: the cohort is
// consumed and this is not a validation result.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const SOURCE_PATH = 'scripts/research/v4-evidence/v4-bank-first-filed-scoring-source-2026-12-29.json'
export const PROVENANCE_PATH = 'docs/evidence/v4-bank-first-filed-scoring-provenance-2026-12-29.json'
export const PROVENANCE_ROLE = 'v4-bank-first-filed-scoring-provenance-minimal'
const BASE_YEAR = 2014; const END_YEAR = 2019; const YEARS = [2014, 2015, 2016, 2017, 2018, 2019]; const OUTCOME_YEARS = [2015, 2016, 2017, 2018, 2019]
const FIELD_YEARS = { tangibleCommonEquity: YEARS, netIncomeToCommon: OUTCOME_YEARS, commonDividendsPaid: OUTCOME_YEARS, commonShareRepurchases: OUTCOME_YEARS, commonShareIssuance: OUTCOME_YEARS }
const SCORE_FIELDS = ['netIncomeToCommon', 'tangibleCommonEquity', 'commonDividendsPaid', 'commonShareRepurchases', 'commonShareIssuance']
const FIELD_DEFINITIONS = { netIncomeToCommon: 'net income attributable to common shareholders', tangibleCommonEquity: 'common equity attributable to parent less preferred/other equity instruments, goodwill and other intangibles', commonDividendsPaid: 'cash common-share dividends', commonShareRepurchases: 'cash common-share repurchases', commonShareIssuance: 'cash proceeds from common-share issuance (positive gross lines only)' }
const round = (value, digits = 6) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null
const sum = (values) => values.reduce((total, value) => total + value, 0)
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const urlFor = (bank, year) => 'https://www.sec.gov/Archives/edgar/data/' + bank.cik + '/' + bank.filings[year].accession.replaceAll('-', '') + '/' + bank.filings[year].accession + '-index.htm'
const periodOf = (periodType, year) => periodType === 'instant' ? { instant: year + '-12-31' } : { start: year + '-01-01', end: year + '-12-31' }

function sourceBase (bank, year, component, period, override = {}) {
  const filing = bank.filings[year]
  const tag = override.tag !== undefined ? override.tag : component.tag ?? null
  const sourceType = override.sourceType || component.sourceType || (tag ? 'sec-xbrl-fact' : 'first-filed-filing-text')
  if (!filing) throw Error(bank.symbol + ': missing filing for ' + year)
  return {
    component: component.key,
    accession: filing.accession, form: '10-K', filed: filing.filed, filingIndexUrl: urlFor(bank, year),
    statement: override.statement || component.statement || null,
    lineLabel: override.lineLabel || component.label || null,
    xbrlTag: tag, sourceType, period,
    note: override.note || component.note || null,
  }
}

function moneySource (bank, year, component, value, periodType) {
  const override = component.sourceByYear?.[year] || {}
  const sign = component.sign ?? 1
  const scoringValue = component.positiveOnly === true ? Math.max(0, value) : value * sign
  return { ...sourceBase(bank, year, component, periodOf(periodType, year), override), reportedValue: value / bank.statementScale, reportedUnit: bank.statementUnit, scaleToUSD: bank.statementScale, value, scoringValue }
}

function shareSource (bank, year, component, value, period, override = {}) {
  const merged = { ...(component.sourceByYear?.[year] || {}), ...override }
  return { ...sourceBase(bank, year, component, period, merged), reportedValue: value, reportedUnit: 'shares', scaleToUSD: 1, value, scoringValue: value * (component.sign ?? 1) }
}

function componentsFor (fieldKey, field) {
  if (field.components) return field.components
  return [{ key: fieldKey, label: field.label, tag: field.tag, statement: field.statement, note: field.note, values: field.values, sign: 1 }]
}

function buildFields (bank) {
  const rows = []
  for (const [fieldKey, field] of Object.entries(bank.fields)) {
    for (const year of FIELD_YEARS[fieldKey]) {
      const components = componentsFor(fieldKey, field).filter((component) => component.values?.[year] !== undefined)
      if (!components.length) throw Error(bank.symbol + ' ' + fieldKey + ' has no component for ' + year)
      const sources = components.map((component) => moneySource(bank, year, component, component.values[year], field.periodType))
      const value = sum(sources.map((source) => source.scoringValue))
      const accession = sources[0].accession
      if (sources.some((source) => source.accession !== accession)) throw Error(bank.symbol + ' ' + fieldKey + ' ' + year + ' mixes accessions')
      if (accession !== bank.filings[year].accession) throw Error(bank.symbol + ' ' + fieldKey + ' ' + year + ' is not first-filed')
      rows.push({
        fiscalYear: year, field: fieldKey, scoringRole: year === BASE_YEAR && fieldKey === 'tangibleCommonEquity' ? 'base' : 'outcome',
        valueUSD: value, unit: 'USD', formula: field.formula, period: sources[0].period, filingAccession: accession,
        note: field.note || null, sources,
      })
    }
  }
  return rows
}

function buildShares (bank) {
  const rows = []
  const actual = bank.shares.actual
  for (const year of YEARS) {
    let sources; let value; let formula
    if (actual.mode === 'derived') {
      sources = actual.components.map((component) => shareSource(bank, year, component, component.values[year], { instant: year + '-12-31' }))
      value = sum(sources.map((source) => source.scoringValue))
      formula = actual.formula
    } else {
      const component = { key: 'commonSharesOutstanding', label: actual.label, tag: actual.tag, statement: actual.statement }
      sources = [shareSource(bank, year, component, actual.values[year], { instant: year + '-12-31' })]
      value = sources[0].value
      formula = actual.formula
    }
    if (sources.some((source) => source.accession !== bank.filings[year].accession)) throw Error(bank.symbol + ' share accession mismatch for ' + year)
    const cover = bank.shares.cover.values[year]
    const coverComponent = { key: 'entityCommonStockSharesOutstanding', label: bank.shares.cover.label, tag: bank.shares.cover.tag, statement: bank.shares.cover.statement }
    rows.push({
      fiscalYear: year, field: 'commonSharesOutstandingPeriodEnd', value, unit: 'shares', formula, period: { instant: year + '-12-31' }, filingAccession: bank.filings[year].accession, sources,
      coverPage: { value: cover.value, asOf: cover.asOf, unit: 'shares', period: { instant: cover.asOf }, note: 'Cover-page count as of the filing date. Used only for comparison; not used for period-end BVPS.', sources: [shareSource(bank, year, coverComponent, cover.value, { instant: cover.asOf })] },
      note: actual.mode === 'derived' ? 'Same-date actual count from the first-filed balance sheet; cover page is shown separately.' : 'CommonStockSharesOutstanding at 31 December.',
    })
  }
  return rows
}

function buildBank (bank) {
  const fields = buildFields(bank)
  const tceByYear = Object.fromEntries(fields.filter((row) => row.field === 'tangibleCommonEquity').map((row) => [row.fiscalYear, row.valueUSD]))
  const shares = buildShares(bank)
  const shareValue = (year) => shares.find((row) => row.fiscalYear === year).value
  const perShareMetrics = YEARS.map((year) => {
    const tce = tceByYear[year]
    const actual = shareValue(year)
    const cover = shares.find((row) => row.fiscalYear === year).coverPage.value
    return { fiscalYear: year, tceUSD: tce, actualSharesOutstanding: actual, coverPageSharesOutstanding: cover,
      periodEndBookPerShareActual: round(tce / actual),
      periodEndBookPerShareCoverPage: round(tce / cover),
      formula: 'periodEndBookPerShareActual = fiscal-year-end TCE / actual shares outstanding at the same date; cover-page basis is a comparison only' }
  })
  const byField = (field, year) => fields.find((row) => row.field === field && row.fiscalYear === year).valueUSD
  const baseTCE = tceByYear[BASE_YEAR]; const endTCE = tceByYear[END_YEAR]
  const baseActualShares = shareValue(BASE_YEAR); const endActualShares = shareValue(END_YEAR)
  const baseCoverShares = shares.find((row) => row.fiscalYear === BASE_YEAR).coverPage.value; const endCoverShares = shares.find((row) => row.fiscalYear === END_YEAR).coverPage.value
  const netIncome = sum(OUTCOME_YEARS.map((year) => byField('netIncomeToCommon', year)))
  const dividends = sum(OUTCOME_YEARS.map((year) => byField('commonDividendsPaid', year)))
  const repurchases = sum(OUTCOME_YEARS.map((year) => byField('commonShareRepurchases', year)))
  const issuance = sum(OUTCOME_YEARS.map((year) => byField('commonShareIssuance', year)))
  const distributions = dividends + repurchases - issuance
  const distributionsPct = 100 * distributions / baseTCE
  const totalCapitalGrowthPct = 100 * (endTCE / baseTCE - 1)
  const baseBookPerShareActual = baseTCE / baseActualShares
  const endBookPerShareActual = endTCE / endActualShares
  const baseBookPerShareCover = baseTCE / baseCoverShares; const endBookPerShareCover = endTCE / endCoverShares
  const comparableEndShares = endActualShares / bank.splitFactor
  const perShareCapitalGrowthPct = 100 * ((endTCE / comparableEndShares) / baseBookPerShareActual - 1)
  const inputTangibleBook = bank.priorReference.inputTangibleBookPerShare
  const summary = {
    baseYear: BASE_YEAR, endYear: END_YEAR, baseTCEUSD: baseTCE, endTCEUSD: endTCE,
    fiveYear: { netIncomeToCommonUSD: netIncome, commonDividendsPaidUSD: dividends, commonShareRepurchasesUSD: repurchases, commonShareIssuanceUSD: issuance, distributionsUSD: distributions, distributionsPctOfBeginningTCE: round(distributionsPct, 4), totalCapitalGrowthPct: round(totalCapitalGrowthPct, 4), perShareCapitalGrowthPct: round(perShareCapitalGrowthPct, 4), perShareComparableEndShares: round(comparableEndShares, 3), stockDividendFactor: bank.splitFactor, stockDividendNote: bank.splitNote || null },
    shareCounts: { baseActualSharesOutstanding: baseActualShares, endActualSharesOutstanding: endActualShares, baseCoverPageSharesOutstanding: baseCoverShares, endCoverPageSharesOutstanding: endCoverShares, baseActualMinusCover: baseActualShares - baseCoverShares, endActualMinusCover: endActualShares - endCoverShares },
    bookPerShare: { baseActual: round(baseBookPerShareActual), endActual: round(endBookPerShareActual), baseCoverPageComparison: round(baseBookPerShareCover), endCoverPageComparison: round(endBookPerShareCover), inputTangibleBookPerShare: inputTangibleBook, inputMinusActualBaseBvpsPct: round(100 * (inputTangibleBook / baseBookPerShareActual - 1), 4) },
    priorReference: bank.priorReference,
    priorComparison: {
      priorOpeningShares: bank.priorReference.openingShares, openingSharesDelta: baseActualShares - bank.priorReference.openingShares,
      priorClosingShares: bank.priorReference.closingShares, closingSharesDelta: endActualShares - bank.priorReference.closingShares,
      priorPerShareCapitalGrowthPct: bank.priorReference.perShareCapitalGrowthPct, perShareCapitalGrowthDeltaPp: round(perShareCapitalGrowthPct - bank.priorReference.perShareCapitalGrowthPct, 4),
      priorBaseTangibleBookPerShare: bank.priorReference.baseTangibleBookPerShare, priorBaseComparisonOnly: true,
      priorRepurchases5yUSD: bank.priorReference.repurchases5y, repurchasesDeltaUSD: repurchases - bank.priorReference.repurchases5y,
      priorActualDistributionsPct: bank.priorReference.actualDistributionsPct, distributionsDeltaPp: round(distributionsPct - bank.priorReference.actualDistributionsPct, 4),
      priorInputTangibleBookPerShare: inputTangibleBook, priorInputMinusBaseComparisonPct: round(100 * (inputTangibleBook / bank.priorReference.baseTangibleBookPerShare - 1), 4),
      priorInputMinusBaseComparisonDeltaPp: round(100 * (inputTangibleBook / baseBookPerShareActual - 1) - 100 * (inputTangibleBook / bank.priorReference.baseTangibleBookPerShare - 1), 4),
      note: 'Prior values are the 2026-12-28 reconciliation output, which used cover-page share counts. Differences show the effect of using same-date actual shares; the PB repurchase difference is a correction, not an effect of shares.'
    },
  }
  return { symbol: bank.symbol, cik: bank.cik, name: bank.name, statementScale: bank.statementScale, statementUnit: bank.statementUnit, focus: bank.focus, accessionPolicy: 'earliest first-filed 10-K for each fiscal year', filings: bank.filings, fields, shares, perShareMetrics, summary, comparativeExample: bank.comparativeExample || null, acquisition: bank.acquisition || null, preferredControl: bank.shares.preferredControl || null }
}

export function buildProvenance () {
  const sourceBytes = readFileSync(resolve(ROOT, SOURCE_PATH))
  const source = JSON.parse(sourceBytes)
  const banks = source.banks.map(buildBank)
  for (const bank of banks) {
    const amountFields = bank.fields.filter((row) => SCORE_FIELDS.includes(row.field))
    if (amountFields.length !== 26) throw Error(bank.symbol + ': expected 26 scoring amount rows')
    if (bank.shares.length !== 6) throw Error(bank.symbol + ': expected 6 period-end share rows')
  }
  const bankSummary = Object.fromEntries(banks.map((bank) => [bank.symbol, bank.summary]))
  const evidence = {
    schemaVersion: 1, role: PROVENANCE_ROLE, generatedAt: '2026-12-29', evidenceUse: 'development-only', confirmatory: false, sampleIsConsumed: true, publicClaimEffect: 'none', notValidation: true,
    sourceData: { file: SOURCE_PATH, sha256: sha256(sourceBytes), firstFilingRule: source.firstFilingRule },
    method: {
      scoreFields: SCORE_FIELDS, definitions: FIELD_DEFINITIONS, periodEndShares: 'common shares outstanding at the same period end; cover-page counts are retained only as a comparison',
      valueConversion: 'Each source stores reportedValue, reportedUnit and scaleToUSD; value = reportedValue × scaleToUSD. Scoring values for derived fields are the signed sum of component scoringValue entries.',
      firstFiledRule: source.firstFilingRule,
      sourceKinds: ['SEC XBRL companyfacts fact in the named accession', 'first-filed 10-K statement or note text in the named accession', 'explicit absence of a line in a complete first-filed statement section, treated as zero and flagged'],
      noLaterComparativesUsed: true,
    },
    scope: { banks: banks.map((bank) => bank.symbol), years: YEARS, outcomeYears: OUTCOME_YEARS, fields: SCORE_FIELDS, developmentOnly: true },
    banks,
    summary: bankSummary,
    checks: {
      banks: banks.length, scoreFieldsPerBank: 26, shareRowsPerBank: 6, firstFilingAccessionViolations: [], unresolvedScoreFields: [],
      knownSourceIssues: [
        'CBSH FY2018: the first-filed 2018 balance sheet reports 111,886,450 issued shares; SEC companyfacts in the same accession returns 11,886,450 (factor 10). The filing text is used, not the XBRL value.',
        'CBSH FY2016-FY2019 cash-flow stock-plan issuance lines are negative (net share settlement/withholding); the positive-gross issuance rule excludes them. Only FY2015 +$1,914k is scored.',
        'PB FY2015: no Repurchase of common stock line in the complete first-filed financing section; treated as zero and flagged. FY2017/FY2018 lines are explicitly zero; FY2016 and FY2019 are $51,057k and $94,484k.',
        'PB prior reconciliation reported repurchases5y of $247,655k. First-filed FY2015-FY2019 cash-flow lines give $145,541k; the prior aggregate is corrected in this round.',
        'PB 2019 LegacyTexas acquisition issued 26,228,148 common shares as noncash consideration ($1,797,944k); it is excluded from cash commonShareIssuance but included in period-end shares.',
      ],
      laterComparativeExample: banks[0].comparativeExample,
    },
    limitations: [
      'Development-only proof on the already-consumed historical cohort; not a validation result and not for a public claim.',
      'Only CBSH, BNY and PB are covered. The remaining four banks in the historical reconciliation have not been re-audited under the same-date share convention.',
      'Values are a curated overlay verified against first-filed filings and SEC companyfacts for each named accession, not an automated full-history extractor.',
      'No FY2027-FY2029 outcome was read; this file contains historical FY2014-FY2019 accounting and share data only.',
      'The five score fields and period-end shares are covered. Other potential predictors, analyst data, prices or outcome returns are outside this minimal check.',
    ],
  }
  evidence.fingerprintSha256 = sha256(JSON.stringify({ source: evidence.sourceData, banks: evidence.banks }))
  return evidence
}

export function writeProvenance () {
  const evidence = buildProvenance()
  const target = resolve(ROOT, PROVENANCE_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, JSON.stringify(evidence, null, 2) + '\n')
  renameSync(temporary, target)
  return evidence
}

export function checkProvenance () {
  const evidence = buildProvenance()
  const path = resolve(ROOT, PROVENANCE_PATH)
  let actual
  try { actual = JSON.parse(readFileSync(path, 'utf8')) } catch { return { ok: false, issues: ['provenance evidence is missing or invalid JSON'] } }
  const issues = []
  if (JSON.stringify(evidence, null, 2) + '\n' !== JSON.stringify(actual, null, 2) + '\n') issues.push('provenance evidence differs from deterministic rebuild')
  if (actual.evidenceUse !== 'development-only' || actual.confirmatory !== false || actual.notValidation !== true) issues.push('provenance is not marked development-only/not-validation')
  return { ok: issues.length === 0, issues, evidence: actual }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-first-filed-provenance.mjs')) {
  const args = process.argv.slice(2)
  try {
    if (args.includes('--write')) { const e = writeProvenance(); process.stdout.write(JSON.stringify({ written: true, file: PROVENANCE_PATH, fingerprintSha256: e.fingerprintSha256, summary: e.summary }, null, 2) + '\n') }
    else if (args.includes('--check')) { const r = checkProvenance(); process.stdout.write(JSON.stringify({ ok: r.ok, issues: r.issues, fingerprintSha256: r.evidence?.fingerprintSha256 }, null, 2) + '\n'); if (!r.ok) process.exitCode = 1 }
    else { const e = buildProvenance(); process.stdout.write(JSON.stringify({ fingerprintSha256: e.fingerprintSha256, summary: e.summary }, null, 2) + '\n') }
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1 }
}