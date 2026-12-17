import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { filingAvailability, loadFilingTimes } from './filing-availability.mjs'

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
  EarningsPerShareDiluted: 'USD/shares',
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
// 52/53-week fiscal years often close in the first days of January; that annual period belongs to the prior fiscal year.
const fiscalYear = (end) => Number(end?.slice(0, 4)) - (Number(end?.slice(5, 7)) <= 2 ? 1 : 0)
const latest = (rows) => [...rows].sort((a, b) => a.filed.localeCompare(b.filed) || a.accn.localeCompare(b.accn)).at(-1)
const source = (fact, cik) => fact ? `https://www.sec.gov/Archives/edgar/data/${cik}/${fact.accn.replaceAll('-', '')}/${fact.accn}-index.htm` : null
const sameFiling = (fact, filing) => !filing || fact.accn === filing.accn && fact.filed === filing.filed

function units (raw, namespace, concept, unit) {
  return raw.facts?.[namespace]?.[concept]?.units?.[unit] || []
}

function annual (raw, concept, year, unit = 'USD', visibleOnly = false, context = { asOf, cutoff }, filing = null, outcomeVersion = 'latest-as-filed', income = null) {
  const rows = units(raw, 'us-gaap', concept, unit).filter((fact) =>
    fact.form === '10-K' && sameFiling(fact, filing) && fact.end && fiscalYear(fact.end) === year && fact.start &&
    days(fact.end, fact.start) >= 350 && days(fact.end, fact.start) <= 380 &&
    (!income || fact.start === income.start && fact.end === income.end) &&
    (!visibleOnly || visibleFact(fact, context)))
  if (outcomeVersion === 'first-as-filed') return [...rows].sort((a, b) => a.filed.localeCompare(b.filed) || a.accn.localeCompare(b.accn))[0] || null
  return latest(rows) || null
}

function coverShares (raw, periodEnd, visibleOnly = false, context = { asOf, cutoff }, filing = null) {
  const rows = units(raw, 'dei', 'EntityCommonStockSharesOutstanding', 'shares').filter((fact) =>
    fact.form === '10-K' && sameFiling(fact, filing) && days(fact.end, periodEnd) >= 0 && days(fact.end, periodEnd) <= 100 &&
    (!visibleOnly || visibleFact(fact, context)))
  return [...rows].sort((a, b) => a.end.localeCompare(b.end) || a.filed.localeCompare(b.filed) || a.accn.localeCompare(b.accn))[0] || null
}

function visibleFact (fact, context) {
  if (!fact || fact.end > context.asOf) return false
  const availability = filingAvailability(fact, context.exchange, context.filingTimes)
  return availability.effectiveDate !== null && availability.effectiveDate <= context.asOf
}

// Float noise can make two equally valid scale options differ in the last digits; one scale unit decides.
const closeness = (left, right) => Math.round(Math.log(left) * 1e6) - Math.round(Math.log(right) * 1e6)

function reconcileShareScale ({ income, diluted, eps, cover, dilutedFactor = 1, coverFactor = 1, epsRoundingTolerance = 0 }) {
  const issues = []
  let weightedScale = 1
  let coverScale = 1
  const reportedEps = eps ? Number(eps.val) : null
  const rawWeighted = diluted ? Number(diluted.val) : reportedEps ? Number(income.val) / reportedEps : null
  const rawCover = cover ? Number(cover.val) : null
  if (diluted && reportedEps) {
    const options = [1, 1000].map((scale) => {
      const reconstructed = Number(income.val) / (Number(diluted.val) * scale)
      return { scale, error: Math.abs(reconstructed - reportedEps) / Math.max(Math.abs(reportedEps), 1e-9) }
    }).sort((left, right) => left.error - right.error)
    weightedScale = options[0].scale
    const reconstructed = Number(income.val) / (Number(diluted.val) * weightedScale)
    if (Math.abs(reconstructed - reportedEps) > Math.max(Math.abs(reportedEps) * 0.02, epsRoundingTolerance)) {
      issues.push('V4_RESEARCH_UNIT_UNRECONCILED')
    }
  } else if (rawWeighted !== null && rawCover !== null) {
    const options = [1, 1000].flatMap((weighted) => [1, 1000].map((coverScale) => ({ weighted, coverScale, ratio: rawCover * coverScale * coverFactor / (rawWeighted * weighted * dilutedFactor) })))
      .filter((option) => option.ratio >= 0.2 && option.ratio <= 5)
      .sort((left, right) => Math.abs(closeness(left.ratio, 1)) - Math.abs(closeness(right.ratio, 1)) || left.weighted + left.coverScale - right.weighted - right.coverScale)
    if (!options.length) issues.push('V4_RESEARCH_UNIT_UNRECONCILED')
    else {
      weightedScale = options[0].weighted
      coverScale = options[0].coverScale
    }
  } else if (rawCover !== null) {
    coverScale = 1
  } else if (rawWeighted === null) {
    issues.push('V4_RESEARCH_UNIT_UNRECONCILED')
  }
  if (rawWeighted !== null && rawCover !== null) {
    const options = [1, 1000].map((scale) => ({ scale, ratio: rawCover * scale * coverFactor / (rawWeighted * weightedScale * dilutedFactor) }))
      .filter((option) => option.ratio >= 0.2 && option.ratio <= 5)
      .sort((left, right) => Math.abs(closeness(left.ratio, 1)) - Math.abs(closeness(right.ratio, 1)) || left.scale - right.scale)
    if (!options.length) issues.push('V4_RESEARCH_UNIT_UNRECONCILED')
    else coverScale = options[0].scale
  }
  return { weightedScale, coverScale, issues: [...new Set(issues)] }
}

export function shareAdjustment (ticker, end, splitOverride = null, context = { asOf }) {
  const entries = splitOverride || splits[ticker] || []
  const filedAt = context.filed ?? end
  return entries.reduce((factor, split) => {
    if (split.date <= context.asOf && split.date > filedAt) return factor * split.factor
    if (split.date > context.asOf && split.date <= filedAt) return factor / split.factor
    return factor
  }, 1)
}

// epsIncomeBasis defaults to the frozen net-income basis. New samples may opt in
// to reconciling reported EPS against net income available to common, which
// avoids discarding shares and EPS for issuers with preferred dividends or NCI.
export function yearRow (raw, cik, ticker, year, { visibleOnly, outcomeVersion = 'latest-as-filed', requireDiluted: _requireDiluted = true, epsIncomeBasis = 'net-income', capexComponents = false }, splitOverride = null, context = { asOf, cutoff }) {
  const findFact = (concept, unit = 'USD') => annual(raw, concept, year, unit, visibleOnly, context, null, outcomeVersion)
  const firstIncome = findFact('NetIncomeLoss') || findFact('NetIncomeLossAvailableToCommonStockholdersBasic')
  if (!firstIncome) return null
  const filing = outcomeVersion === 'first-as-filed' && firstIncome ? { accn: firstIncome.accn, filed: firstIncome.filed } : null
  const fact = (concept, unit = 'USD') => annual(raw, concept, year, unit, visibleOnly, context, filing, outcomeVersion, firstIncome)
  const income = fact('NetIncomeLoss') || fact('NetIncomeLossAvailableToCommonStockholdersBasic')
  const availableIncome = epsIncomeBasis === 'available-to-common'
    ? fact('NetIncomeLossAvailableToCommonStockholdersBasic')
    : null
  const epsRoundingTolerance = epsIncomeBasis === 'available-to-common' ? 0.0051 : 0
  const diluted = fact('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares')
    || fact('WeightedAverageNumberOfSharesOutstandingBasic', 'shares')
  const epsFact = fact('EarningsPerShareDiluted', 'USD/shares')
  // Some filers omit the dei cover count; a same-filing common-share balance or the weighted count is the same decision-date basis.
  const commonShares = units(raw, 'us-gaap', 'CommonStockSharesOutstanding', 'shares').filter((fact) =>
    fact.form === '10-K' && sameFiling(fact, filing) && !fact.start && fact.end && days(fact.end, income.end) >= 0 && days(fact.end, income.end) <= 100 &&
    (!visibleOnly || visibleFact(fact, context)))
    .sort((a, b) => a.end.localeCompare(b.end) || a.filed.localeCompare(b.filed) || a.accn.localeCompare(b.accn))[0]
  const sharesFact = coverShares(raw, income.end, visibleOnly, context, outcomeVersion === 'first-as-filed' ? filing : null) || commonShares || diluted
  const equityRows = (visible) => units(raw, 'us-gaap', 'StockholdersEquity', 'USD')
    .concat(units(raw, 'us-gaap', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'USD'))
    .filter((fact) => fact.form === '10-K' && sameFiling(fact, filing) && !fact.start && (!visible || visibleFact(fact, context)))
  const equity = latest(equityRows(visibleOnly).filter((fact) => income && fact.end === income.end))
  const nearEquityEnd = (concept) => latest(units(raw, 'us-gaap', concept, 'USD').filter((fact) =>
    fact.form === '10-K' && sameFiling(fact, filing) && !fact.start && equity && Math.abs(days(equity.end, fact.end)) <= 3 &&
    (!visibleOnly || visibleFact(fact, context))))
  const goodwill = nearEquityEnd('Goodwill')
  const intangibles = nearEquityEnd('IntangibleAssetsNetExcludingGoodwill')
  const tangibleEquity = equity ? Number(equity.val) - Number(goodwill?.val || 0) - Number(intangibles?.val || 0) : null
  const openingRows = units(raw, 'us-gaap', 'StockholdersEquity', 'USD')
    .concat(units(raw, 'us-gaap', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'USD'))
    .filter((fact) => fact.form === '10-K' && !fact.start && income && fact.filed <= income.filed && days(income.start, fact.end) >= 1 && days(income.start, fact.end) <= 45
      && (!visibleOnly || visibleFact(fact, context)))
  const opening = latest(openingRows)
  const ocf = fact('NetCashProvidedByUsedInOperatingActivities')
    || fact('NetCashProvidedByUsedInOperatingActivitiesContinuingOperations')
  // Older 10-Ks tag capital spending as additions (negative) or capital improvements instead of payments.
  let capex = fact('PaymentsToAcquirePropertyPlantAndEquipment') || fact('PaymentsToAcquireProductiveAssets')
    || fact('PaymentsForCapitalImprovements') || fact('PropertyPlantAndEquipmentAdditions')
    // Segment notes can be the only place a filer tags cash capital additions (e.g. URI FY2025).
    || fact('SegmentExpenditureAdditionToLongLivedAssets')
  // Some filers never tag the aggregate line and instead split capex into components.
  // Only the new opt-in evidence version sums same-filing components; the frozen
  // default stays bit-for-bit reproducible.
  if (!capex && capexComponents) {
    const components = [
      'PaymentsToAcquireMachineryAndEquipment',
      'PaymentsToAcquireOtherProductiveAssets',
      'PaymentsToAcquireOtherPropertyPlantAndEquipment',
    ].map((concept) => fact(concept)).filter(Boolean)
    if (components.length && components.every((row) => row.accn === income.accn && row.filed === income.filed)) {
      capex = {
        ...components[0],
        val: components.reduce((sum, row) => sum + Math.abs(Number(row.val)), 0),
        componentTags: components.map((row) => [row.accn, row.val]),
      }
    }
  }
  const depreciation = fact('DepreciationDepletionAndAmortization')
    || fact('DepreciationAmortizationAndAccretionNet') || fact('DepreciationAndAmortization')
  const sbc = fact('ShareBasedCompensation')
  const nonoperatingGain = fact('EquitySecuritiesFvNiGainLoss')
  const revenue = fact('RevenueFromContractWithCustomerExcludingAssessedTax')
    || fact('Revenues') || fact('SalesRevenueNet')
  const operating = fact('OperatingIncomeLoss')
  const dividends = fact('CommonStockDividendsPerShareDeclared', 'USD/shares')
    || fact('CommonStockDividendsPerShareCashPaid', 'USD/shares')
  const epsValue = epsFact ? Number(epsFact.val) : null
  if (!income || (!sharesFact && !epsValue)) return null
  const capexValue = capex ? Math.abs(Number(capex.val)) : null
  const epsFactor = shareAdjustment(ticker, epsFact?.end ?? income.end, splitOverride, { ...context, filed: epsFact?.filed ?? income.filed })
  const dilutedFactor = shareAdjustment(ticker, diluted?.end ?? income.end, splitOverride, { ...context, filed: diluted?.filed ?? income.filed })
  const coverFactor = sharesFact ? shareAdjustment(ticker, sharesFact.end, splitOverride, { ...context, filed: sharesFact.filed }) : 1
  // Prefer the available-to-common numerator when it reconciles, but never
  // regress to a worse unit result than the frozen net-income basis.
  let epsIncome = null
  let scale = null
  for (const candidate of [availableIncome, income].filter(Boolean)) {
    const candidateScale = reconcileShareScale({ income: candidate, diluted, eps: epsFact, cover: sharesFact, dilutedFactor, coverFactor, epsRoundingTolerance })
    if (candidateScale.issues.length === 0) {
      epsIncome = candidate
      scale = candidateScale
      break
    }
  }
  if (!epsIncome) {
    epsIncome = income
    scale = reconcileShareScale({ income, diluted, eps: epsFact, cover: sharesFact, dilutedFactor, coverFactor, epsRoundingTolerance })
  }
  const unitReasons = [...scale.issues]
  const weightedShares = diluted && unitReasons.length === 0 ? Number(diluted.val) * scale.weightedScale * dilutedFactor : null
  const derivedWeightedShares = !diluted && epsValue && unitReasons.length === 0 ? Number(epsIncome.val) / epsValue * epsFactor : null
  // Sparse facts can omit every share count; income over reported EPS gives the same weighted basis.
  const shares = unitReasons.length === 0
    ? sharesFact ? Number(sharesFact.val) * scale.coverScale * coverFactor : Number(epsIncome.val) / epsValue * epsFactor
    : null
  const eps = unitReasons.length === 0
    ? epsFact ? Number(epsFact.val) / epsFactor : weightedShares ? Number(epsIncome.val) / weightedShares : Number(epsIncome.val) / shares
    : null
  const fcf = ocf && capexValue !== null && shares > 0 ? (Number(ocf.val) - capexValue) / shares : null
  const dividendsPerShare = dividends && unitReasons.length === 0 ? Number(dividends.val) / epsFactor : null
  const inputFacts = [
    ['net-income', income, 'USD', income?.val ?? null],
    ['earnings-per-share', epsFact, 'USD/share', eps],
    ['weighted-shares', diluted, 'shares', weightedShares ?? derivedWeightedShares],
    ['ending-shares', sharesFact, 'shares', shares],
    ['book-value', equity, 'USD', equity?.val ?? null],
    ['goodwill', goodwill, 'USD', goodwill?.val ?? null],
    ['intangibles', intangibles, 'USD', intangibles?.val ?? null],
    ['opening-book-value', opening, 'USD', opening?.val ?? null],
    ['operating-cash-flow', ocf, 'USD', ocf?.val ?? null],
    ['capital-expenditure', capex, 'USD', capexValue],
    ['depreciation', depreciation, 'USD', depreciation?.val ?? null],
    ['share-based-compensation', sbc, 'USD', sbc?.val ?? null],
    ['nonoperating-gain', nonoperatingGain, 'USD', nonoperatingGain?.val ?? null],
    ['revenue', revenue, 'USD', revenue?.val ?? null],
    ['operating-income', operating, 'USD', operating?.val ?? null],
    ['dividends-per-share', dividends, 'USD/share', dividendsPerShare],
  ]
  const inputEvidence = inputFacts.map(([inputRole, fact, targetUnit, targetValue]) => {
    const derived = !fact && targetValue !== null ? income : null
    const availabilityRow = filingAvailability(fact ?? derived, context.exchange, context.filingTimes)
    return {
      inputRole,
      status: fact ? 'reported' : derived ? 'derived' : 'missing',
      rawUnit: targetUnit,
      targetUnit,
      shareBasis: 'decision-date-common-share',
      rawValue: fact?.val ?? null,
      value: fact?.val ?? targetValue,
      targetValue,
      source: source(fact ?? derived, cik),
      periodStart: (fact ?? derived)?.start ?? null,
      periodEnd: (fact ?? derived)?.end ?? null,
      acceptedAt: fact || derived ? availabilityRow.acceptedAt : null,
      effectiveAt: fact || derived ? availabilityRow.effectiveDate : null,
      availabilityReasons: fact || derived ? availabilityRow.reason ? [availabilityRow.reason] : [] : [],
    }
  })
  const availability = filingAvailability(income, context.exchange, context.filingTimes)
  const effectiveDates = inputEvidence.map((input) => input.effectiveAt).filter(Boolean).sort()
  const availabilityReasons = [...new Set(inputEvidence.flatMap((input) => input.availabilityReasons))]
  const yearSources = inputEvidence.map((input) => input.source).filter(Boolean)
  const unitAudit = {
    currency: 'USD',
    targetBasis: 'decision-date-common-share',
    eps: { rawUnit: 'USD/shares', targetUnit: 'USD/share', rawValue: epsFact?.val ?? null, filed: epsFact?.filed ?? income.filed, targetSharesPerRawShare: epsFactor, value: eps },
    weightedShares: { rawUnit: 'shares', targetUnit: 'shares', rawValue: diluted?.val ?? null, filed: diluted?.filed ?? income.filed, scaleFactor: scale.weightedScale, targetSharesPerRawShare: dilutedFactor, value: weightedShares ?? derivedWeightedShares },
    endingShares: { rawUnit: 'shares', targetUnit: 'shares', rawValue: sharesFact?.val ?? null, filed: sharesFact?.filed ?? income.filed, scaleFactor: scale.coverScale, targetSharesPerRawShare: coverFactor, value: shares },
  }
  return {
    fy: year,
    periodStart: income.start,
    periodEnd: income.end,
    availableAt: inputEvidence.map((input) => input.acceptedAt).filter(Boolean).sort().at(-1) ?? income.filed,
    effectiveAt: effectiveDates.at(-1) ?? null,
    availabilityReasons,
    availability,
    inputEvidence,
    unitReconciled: unitReasons.length === 0,
    unitReasons,
    unitAudit,
    outcomeVersion,
    source: source(income, cik),
    sharesSource: source(sharesFact, cik),
    sources: [...new Set(yearSources)],
    income: income.val,
    nonoperatingGain: nonoperatingGain?.val ?? null,
    dilutedShares: weightedShares ?? derivedWeightedShares,
    shares,
    openingEquity: opening?.val ?? null,
    equity: equity?.val ?? null,
    ocf: ocf?.val ?? null,
    capex: capexValue,
    depreciation: depreciation?.val ?? null,
    sbc: sbc?.val ?? null,
    revenue: revenue?.val ?? null,
    operatingIncome: operating?.val ?? null,
    eps,
    fcf,
    revenuePerShare: revenue && shares > 0 ? Number(revenue.val) / shares : null,
    operatingPerShare: operating && shares > 0 ? Number(operating.val) / shares : null,
    bookPerShare: tangibleEquity && shares > 0 ? tangibleEquity / shares : null,
    dividendsPerShare,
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
  for (const row of [latest, ...outcomes]) {
    if (!row.unitReconciled) reasons.push(...row.unitReasons)
    if (!row.effectiveAt) reasons.push('V4_RESEARCH_FILING_TIME_MISSING')
  }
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
    epsSeries: history.map((row) => ({ fy: row.fy, val: row.eps, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, effectiveAt: row.effectiveAt, availability: row.availability, availabilityReasons: row.availabilityReasons, unitReconciled: row.unitReconciled, unitReasons: row.unitReasons, unitAudit: row.unitAudit, source: row.source })),
    baseYears: history.slice(-3).map((row) => ({
      fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, effectiveAt: row.effectiveAt,
      availabilityReasons: row.availabilityReasons, availability: row.availability, unitReconciled: row.unitReconciled, unitReasons: row.unitReasons, unitAudit: row.unitAudit,
      income: row.income, openingEquity: row.openingEquity, ocf: row.ocf, capex: row.capex, shares: row.shares,
      depreciation: row.depreciation, sbc: row.sbc, nonoperatingGain: row.nonoperatingGain, operatingIncome: row.operatingIncome,
      dividendsPerShare: row.dividendsPerShare,
      source: row.source,
    })),
    revenueChecks: history.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, effectiveAt: row.effectiveAt, revenue: row.revenue, shares: row.shares, source: row.source })),
    observations: outcomes.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, effectiveAt: row.effectiveAt, ocf: row.ocf, capex: row.capex, shares: row.shares, unitReconciled: row.unitReconciled, unitReasons: row.unitReasons, unitAudit: row.unitAudit, source: row.source })),
    epsObservations: outcomes.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, effectiveAt: row.effectiveAt, eps: row.eps, unitReconciled: row.unitReconciled, unitReasons: row.unitReasons, source: row.source })),
    outcomeAudit: outcomes.map((row) => ({ fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, effectiveAt: row.effectiveAt, shares: row.shares, eps: row.eps, fcf: row.fcf, unitAudit: row.unitAudit, sources: row.sources })),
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
  const context = { asOf: panelAsOf, cutoff: panelCutoff, filingTimes: loadFilingTimes() }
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
