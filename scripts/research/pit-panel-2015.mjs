import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const cache = process.env.VALUEPROBE_FACTS_DIR || 'scripts/research/pit-facts'
const lines = readFileSync(resolve(root, 'scripts/research/dia-october.csv'), 'utf8').trim().split(/\r?\n/)
const header = lines.shift().split(',')
const entry = Object.fromEntries(lines[0].split(',').map((value, index) => [header[index], value]))
const asOf = entry.date
const cutoff = asOf + 'T23:59:59Z'
const financial = new Set(['AXP', 'GS', 'JPM', 'TRV', 'UNH'])
const nasdaq = new Set(['AAPL', 'CSCO', 'INTC', 'MSFT'])
const splits = {
  NKE: [{ date: '2015-12-24', factor: 2 }],
  AAPL: [{ date: '2014-06-09', factor: 7 }, { date: '2020-08-31', factor: 4 }],
  WMT: [{ date: '2024-02-26', factor: 3 }],
}
const changedClaim = new Set(['DD', 'DIS', 'UTX', 'PFE', 'MRK', 'IBM', 'MMM', 'GE', 'JNJ'])
export const PIT_FACT_UNITS = Object.freeze({
  NetIncomeLoss: 'USD',
  NetIncomeLossAvailableToCommonStockholdersBasic: 'USD',
  WeightedAverageNumberOfDilutedSharesOutstanding: 'shares',
  WeightedAverageNumberOfSharesOutstandingBasic: 'shares',
  StockholdersEquity: 'USD',
  StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest: 'USD',
  Goodwill: 'USD',
  IntangibleAssetsNetExcludingGoodwill: 'USD',
  NetCashProvidedByUsedInOperatingActivities: 'USD',
  NetCashProvidedByUsedInOperatingActivitiesContinuingOperations: 'USD',
  PaymentsToAcquirePropertyPlantAndEquipment: 'USD',
  PaymentsToAcquireProductiveAssets: 'USD',
  DepreciationDepletionAndAmortization: 'USD',
  DepreciationAmortizationAndAccretionNet: 'USD',
  DepreciationAndAmortization: 'USD',
  ShareBasedCompensation: 'USD',
  EquitySecuritiesFvNiGainLoss: 'USD',
  RevenueFromContractWithCustomerExcludingAssessedTax: 'USD',
  Revenues: 'USD',
  SalesRevenueNet: 'USD',
  OperatingIncomeLoss: 'USD',
  CommonStockDividendsPerShareDeclared: 'USD/shares',
  CommonStockDividendsPerShareCashPaid: 'USD/shares',
})

const days = (left, right) => (Date.parse(left) - Date.parse(right)) / 86400000
const latest = (rows) => [...rows].sort((a, b) => a.filed.localeCompare(b.filed) || a.accn.localeCompare(b.accn)).at(-1)
const source = (fact, cik) => fact ? `https://www.sec.gov/Archives/edgar/data/${cik}/${fact.accn.replaceAll('-', '')}/${fact.accn}-index.htm` : null
const sameFiling = (fact, filing) => !filing || fact.accn === filing.accn && fact.filed === filing.filed

function units (raw, namespace, concept, unit) {
  return raw.facts?.[namespace]?.[concept]?.units?.[unit] || []
}

function annual (raw, concept, year, unit = 'USD', visibleOnly = false, context = { asOf, cutoff }, filing = null, outcomeVersion = 'latest-as-filed') {
  const rows = units(raw, 'us-gaap', concept, unit).filter((fact) =>
    fact.form === '10-K' && sameFiling(fact, filing) && fact.end?.startsWith(String(year)) && fact.start &&
    days(fact.end, fact.start) >= 350 && days(fact.end, fact.start) <= 380 &&
    (!visibleOnly || (fact.filed <= context.cutoff && fact.end <= context.asOf)))
  if (outcomeVersion === 'first-as-filed') return [...rows].sort((a, b) => a.filed.localeCompare(b.filed) || a.accn.localeCompare(b.accn))[0] || null
  return latest(rows) || null
}

function coverShares (raw, year, visibleOnly = false, context = { asOf, cutoff }, filing = null) {
  const rows = units(raw, 'dei', 'EntityCommonStockSharesOutstanding', 'shares').filter((fact) =>
    fact.form === '10-K' && sameFiling(fact, filing) && fact.end >= `${year}-01-01` && fact.end <= `${year + 1}-03-31` &&
    (!visibleOnly || (fact.filed <= context.cutoff && fact.end <= context.asOf)))
  return latest(rows) || null
}

function ratio (numerator, denominator) {
  const value = Number(numerator) / Number(denominator)
  return Number.isFinite(value) ? value : null
}

export function shareAdjustment (ticker, end, splitOverride = null, context = { asOf }) {
  const entries = splitOverride || splits[ticker] || []
  return entries.reduce((factor, split) => {
    if (split.date <= context.asOf && end < split.date) return factor * split.factor
    if (split.date > context.asOf && end >= split.date) return factor * split.factor
    return factor
  }, 1)
}

export function yearRow (raw, cik, ticker, year, { visibleOnly, outcomeVersion = 'latest-as-filed', requireDiluted = true }, splitOverride = null, context = { asOf, cutoff }) {
  const findFact = (concept, unit = 'USD') => annual(raw, concept, year, unit, visibleOnly, context, null, outcomeVersion)
  const firstIncome = findFact('NetIncomeLoss') || findFact('NetIncomeLossAvailableToCommonStockholdersBasic')
  const filing = outcomeVersion === 'first-as-filed' && firstIncome ? { accn: firstIncome.accn, filed: firstIncome.filed } : null
  const fact = (concept, unit = 'USD') => annual(raw, concept, year, unit, visibleOnly, context, filing, outcomeVersion)
  const income = fact('NetIncomeLoss') || fact('NetIncomeLossAvailableToCommonStockholdersBasic')
  const diluted = fact('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares')
    || fact('WeightedAverageNumberOfSharesOutstandingBasic', 'shares')
  const sharesFact = coverShares(raw, year, visibleOnly, context, filing)
  const equityRows = (visible) => units(raw, 'us-gaap', 'StockholdersEquity', 'USD')
    .concat(units(raw, 'us-gaap', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'USD'))
    .filter((fact) => fact.form === '10-K' && sameFiling(fact, filing) && !fact.start && (!visible || (fact.filed <= context.cutoff && fact.end <= context.asOf)))
  const equity = latest(equityRows(visibleOnly).filter((fact) => income && fact.end === income.end))
  const nearEquityEnd = (concept) => latest(units(raw, 'us-gaap', concept, 'USD').filter((fact) =>
    fact.form === '10-K' && sameFiling(fact, filing) && !fact.start && equity && Math.abs(days(equity.end, fact.end)) <= 3 &&
    (!visibleOnly || (fact.filed <= context.cutoff && fact.end <= context.asOf))))
  const goodwill = nearEquityEnd('Goodwill')
  const intangibles = nearEquityEnd('IntangibleAssetsNetExcludingGoodwill')
  const tangibleEquity = equity ? Number(equity.val) - Number(goodwill?.val || 0) - Number(intangibles?.val || 0) : null
  const openingRows = equityRows(visibleOnly).filter((fact) => income && days(income.start, fact.end) >= 1 && days(income.start, fact.end) <= 45)
  const opening = latest(openingRows)
  const ocf = fact('NetCashProvidedByUsedInOperatingActivities')
    || fact('NetCashProvidedByUsedInOperatingActivitiesContinuingOperations')
  const capex = fact('PaymentsToAcquirePropertyPlantAndEquipment') || fact('PaymentsToAcquireProductiveAssets')
  const depreciation = fact('DepreciationDepletionAndAmortization')
    || fact('DepreciationAmortizationAndAccretionNet') || fact('DepreciationAndAmortization')
  const sbc = fact('ShareBasedCompensation')
  const nonoperatingGain = fact('EquitySecuritiesFvNiGainLoss')
  const revenue = fact('RevenueFromContractWithCustomerExcludingAssessedTax')
    || fact('Revenues') || fact('SalesRevenueNet')
  const operating = fact('OperatingIncomeLoss')
  const dividends = fact('CommonStockDividendsPerShareDeclared', 'USD/shares')
    || fact('CommonStockDividendsPerShareCashPaid', 'USD/shares')
  if (!income || requireDiluted && !diluted || !sharesFact) return null
  const factor = shareAdjustment(ticker, sharesFact.end, splitOverride, context)
  const shares = Number(sharesFact.val) / factor
  const eps = diluted ? ratio(income.val, diluted.val) : null
  const adjustedEps = eps === null ? null : eps * factor
  const fcf = ocf && capex ? (Number(ocf.val) - Number(capex.val)) / shares : null
  const yearSources = [income, diluted, sharesFact, equity, goodwill, intangibles, ocf, capex, revenue, operating, dividends].filter(Boolean).map((fact) => source(fact, cik))
  return {
    fy: year,
    periodStart: income.start,
    periodEnd: income.end,
    availableAt: income.filed,
    outcomeVersion,
    source: source(income, cik),
    sources: [...new Set(yearSources)],
    income: income.val,
    nonoperatingGain: nonoperatingGain?.val ?? 0,
    dilutedShares: diluted?.val ?? null,
    shares,
    openingEquity: opening?.val ?? null,
    equity: equity?.val ?? null,
    ocf: ocf?.val ?? null,
    capex: capex?.val ?? null,
    depreciation: depreciation?.val ?? null,
    sbc: sbc?.val ?? null,
    revenue: revenue?.val ?? null,
    operatingIncome: operating?.val ?? null,
    eps: adjustedEps,
    fcf,
    revenuePerShare: revenue ? Number(revenue.val) / shares : null,
    operatingPerShare: operating ? Number(operating.val) / shares : null,
    bookPerShare: tangibleEquity ? tangibleEquity / shares : null,
    dividendsPerShare: dividends ? Number(dividends.val) * factor : null,
  }
}

function panelCompany (ticker, cik, { context, financialSet, nasdaqSet, changedSet, historyStart, historyEnd, splitOverride, classificationSource }) {
  const bytes = readFileSync(resolve(root, cache, cik + '.json'))
  const raw = JSON.parse(bytes)
  if (Number(raw.cik) !== cik) throw Error('Unexpected CIK for ' + ticker)
  const history = []
  for (let year = historyStart; year <= historyEnd; year++) {
    const row = yearRow(raw, cik, ticker, year, { visibleOnly: true }, splitOverride, context)
    if (row) history.push(row)
  }
  const latest = history.at(-1)
  if (!latest) return { ticker, cik, status: 'refused', reasons: ['NO_PIT_ANNUAL_DATA'] }
  const entryFy = latest.fy
  const outcomes = []
  for (let year = entryFy + 1; year <= entryFy + 10; year++) {
    const row = yearRow(raw, cik, ticker, year, { visibleOnly: false }, splitOverride, context)
    if (row) outcomes.push(row)
  }
  const reasons = []
  const changed = changedSet.has(ticker)
  if (changed) reasons.push('ISSUER_OR_CLAIM_CHANGED')
  if (outcomes.length !== 10) reasons.push('INCOMPLETE_TEN_YEAR_OUTCOME')
  const shareRows = [latest, ...outcomes]
  for (let index = 1; index < shareRows.length; index++) {
    const change = shareRows[index].shares / shareRows[index - 1].shares
    if (change > 1.25 || change < 0.75) reasons.push('UNRESOLVED_SHARE_BASIS_CHANGE')
  }
  const company = {
    ticker, cik, exchange_: (nasdaqSet.has(ticker)) ? 'NASDAQ' : 'NYSE', entryYear: entryFy, industry: (financialSet.has(ticker)) ? 'Financial' : null,
    financialInstitution: financialSet.has(ticker), classificationSource,
    tangibleBook: latest.bookPerShare,
    factsSha256: raw.sourceFactsSha256 || createHash('sha256').update(bytes).digest('hex'),
    status: reasons.length ? 'excluded' : 'eligible', reasons: [...new Set(reasons)],
    breakFrom: changed ? 'issuerOrClaimChanged' : null,
    epsSeries: history.map((row) => ({ fy: row.fy, val: row.eps, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, source: row.source })),
    baseYears: history.slice(-3).map((row) => ({
      fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt,
      income: row.income, openingEquity: row.openingEquity, ocf: row.ocf, capex: row.capex, shares: row.shares,
      depreciation: row.depreciation, sbc: row.sbc, nonoperatingGain: row.nonoperatingGain, operatingIncome: row.operatingIncome,
      dividendsPerShare: row.dividendsPerShare,
      source: row.source,
    })),
    revenueChecks: history.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, revenue: row.revenue, shares: row.shares, source: row.source })),
    observations: outcomes.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, ocf: row.ocf, capex: row.capex, shares: row.shares, source: row.source })),
    epsObservations: outcomes.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, eps: row.eps, source: row.source })),
    outcomeAudit: outcomes.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, shares: row.shares, eps: row.eps, fcf: row.fcf, sources: row.sources })),
  }
  if (company.status === 'eligible' && (!(latest.eps > 0) || company.baseYears.some((row) => !(row.openingEquity > 0)))) {
    company.status = 'refused'
    company.reasons.push('NON_POSITIVE_ENTRY_EARNINGS_OR_BOOK')
  }
  return company
}

export function buildFrozenPanel ({
  roster, asOf: panelAsOf, cutoff: panelCutoff = panelAsOf + 'T23:59:59Z', yieldPct,
  selectionSource = null, role = 'frozen-issuer-cohort', methodology,
  historyStart = Number(panelAsOf.slice(0, 4)) - 11,
  financial: financialRoster = [], nasdaq: nasdaqRoster = [],
  changedClaims = [], splitOverrides = {}, source, classificationSource = 'frozen-sector-review',
}) {
  const context = { asOf: panelAsOf, cutoff: panelCutoff }
  const financialSet = new Set(financialRoster)
  const nasdaqSet = new Set(nasdaqRoster)
  const changedSet = new Set(changedClaims)
  const companies = Object.entries(roster).map(([ticker, cik]) => panelCompany(ticker, cik, {
    context, financialSet, nasdaqSet, changedSet, historyStart,
    historyEnd: Number(panelAsOf.slice(0, 4)),
    splitOverride: splitOverrides[ticker] || null, classificationSource,
  }))
  return {
    kind: 'frozen-pit-annual-panel', source, asOf: panelAsOf, yieldPct,
    selectionSource, role, methodology, companies,
  }
}

export function buildPitPanel2015 ({ roster = JSON.parse(readFileSync(resolve(root, 'scripts/research/dia-2015.json'), 'utf8')), extraChangedClaims = [], extraFinancial = [], extraNasdaq = [], extraSplits = {}, source = 'scripts/research/pit-panel-2015.json' } = {}) {
  return buildFrozenPanel({
    roster, asOf, cutoff, yieldPct: Number(entry.dgs10), selectionSource: entry.secReport,
    role: 'frozen-pit', source, historyStart: 2004,
    financial: [...financial, ...extraFinancial], nasdaq: [...nasdaq, ...extraNasdaq],
    changedClaims: [...changedClaim, ...extraChangedClaims], splitOverrides: extraSplits,
    classificationSource: 'frozen-2015-DIA-sector-review',
    methodology: '2015 DIA constituents; only 10-K facts filed by 2015-10-30 enter the forecast. Per-share flows are rebuilt from absolute amounts and shares, then later known splits are restated to the entry share basis. Outcomes are FY+1..FY+10. Known issuer/claim changes and unresolved share-basis jumps are excluded.',
  })
}

export function runPitPanel2015 ({ check = false, out = 'scripts/research/pit-panel-2015.json' } = {}) {
  const report = buildPitPanel2015()
  const body = JSON.stringify(report, null, 2) + '\n'
  const path = resolve(root, out)
  if (check) {
    if (readFileSync(path, 'utf8') !== body) throw Error('PIT panel differs from committed artifact')
  } else {
    mkdirSync(resolve(root, 'scripts/research'), { recursive: true })
    writeFileSync(path, body)
  }
  const counts = {}
  for (const company of report.companies) counts[company.status] = (counts[company.status] || 0) + 1
  console.log(JSON.stringify({ asOf: report.asOf, counts, excluded: report.companies.filter((row) => row.status !== 'eligible').map((row) => ({ ticker: row.ticker, reasons: row.reasons })) }, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runPitPanel2015({ check: process.argv.includes('--check') })
}
