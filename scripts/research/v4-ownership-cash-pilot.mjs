import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { classifyContinuationOutcome, CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'
import { cashRowsForEntry, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const DAY = 86400000
const BASIC = 'WeightedAverageNumberOfSharesOutstandingBasic'
const DIVIDENDS = 'CommonStockDividendsPerShareCashPaid'
const MINORITY_DISTRIBUTIONS = 'PaymentsOfDividendsMinorityInterest'
const ACQUISITIONS = 'PaymentsToAcquireBusinessesNetOfCashAcquired'
const basis = {
  BLL: { splitFactor: 2, firstSplitBasisPeriod: '2017-12-31', source: 'https://www.sec.gov/Archives/edgar/data/9389/000155837018001345/bll-20171231ex3i62e3398.htm' },
  NTAP: { splitFactor: 1, firstSplitBasisPeriod: null, source: 'https://investors.netapp.com/resources/investor-faqs/default.aspx' },
  CF: { splitFactor: 5, firstSplitBasisPeriod: '2015-12-31', source: 'https://www.sec.gov/Archives/edgar/data/1324404/000132440416000019/cf-12312015x10k.htm' },
}
const inputs = {}
const read = (name) => {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  inputs[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}

const source = read('select-sector-ownership-cash-evidence-2015')
const replay = read('select-sector-entry-replay-2015')
const quotes = read('select-sector-historical-quote-audit-2015')
assert.equal(source.role, 'first-annual-filing-cash-and-share-claim-inputs')
assert.equal(quotes.role, 'retrospective-price-unit-audit-before-cash-outcomes')
assert.equal(quotes.source.coverage, 'full-archive')
assert.equal(source.decisionAt, replay.decisionAt)
assert.equal(source.decisionAt, quotes.decisionAt)
assert.equal(quotes.inputSha256['select-sector-entry-replay-2015.json'], inputs['select-sector-entry-replay-2015'])
assert.deepEqual(replay.candidate, CONTINUATION_CANDIDATE)
const entryAt = replay.decisionAt
const discountRatePct = replay.rate.discountRatePct
assert.ok(discountRatePct > 2)

const exactPositiveAmount = (raw) => typeof raw === 'number' && Number.isFinite(raw) && raw > 0
const confirmedCash = (raw) => raw !== null && raw !== undefined && raw !== '' && Number.isFinite(Number(raw))
const nextDay = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + DAY).toISOString().slice(0, 10)

const securities = Object.entries(basis).map(([ticker, shareBasis]) => {
  const filings = source.issuers.find((row) => row.ticker === ticker)
  const forecast = replay.securities.find(({ cik }) => cik === filings.cik)
  const quote = quotes.securities.find(({ cik }) => cik === filings.cik)
  assert.equal(forecast.ticker, ticker)
  assert.equal(quote.ticker, ticker)
  const price = quote.reconciledQuote
  const base = { ticker, cik: filings.cik, quoteStatus: quote.status, price, shareBasis }
  if (!exactPositiveAmount(price) || !quote.reviewedPreEntryShareCount || forecast.status !== 'ok') {
    return { ...base, status: 'entry-evidence-incomplete' }
  }
  const cover = quote.reviewedPreEntryShareCount
  assert.equal(cover.shareClass, 'ordinary-common')
  assert.equal(cover.cik, filings.cik)
  assert.equal(forecast.v3.discountRate, discountRatePct)
  const periods = fullTenYearPeriods(filings.filings, entryAt)
  const ready = periods.length >= 10 && periods.every((row, index) => row.cashScope === 'matched-reported-cash-lines' &&
    row.periodStart && row.periodStart <= row.periodEnd && row.filed > row.periodEnd &&
    (index === 0 ? row.periodStart <= entryAt : row.periodStart === nextDay(periods[index - 1].periodEnd)) &&
    confirmedCash(row.cfoUSD) && confirmedCash(row.capexUSD) && Number(row.capexUSD) >= 0 && exactPositiveAmount(row.alignedFacts[BASIC]))
  if (!ready) return { ...base, status: 'cash-evidence-incomplete', fiscalPeriodsFound: periods.length }

  const reported = cashRowsForEntry(periods.map((row) => ({ ...row, fy: Number(row.periodEnd.slice(0, 4)),
    availableAt: row.filed, ocf: Number(row.cfoUSD), capex: Number(row.capexUSD) })), entryAt, cover.shares)
  const annual = reported.map((row, index) => {
    const facts = periods[index].alignedFacts
    const splitMultiplier = shareBasis.firstSplitBasisPeriod && row.periodEnd >= shareBasis.firstSplitBasisPeriod ? shareBasis.splitFactor : 1
    return { ...row, reportedWeightedBasicShares: facts[BASIC], splitMultiplier,
      entryEquivalentWeightedShares: facts[BASIC] / splitMultiplier, minorityDistributionsUSD: facts[MINORITY_DISTRIBUTIONS] ?? null,
      financingFromMinorityShareholdersUSD: facts.ProceedsFromMinorityShareholders ?? null,
      netAcquisitionsUSD: facts[ACQUISITIONS] ?? null, reportedPaidDividendsPerShare: facts[DIVIDENDS] ?? null }
  })
  const snapshot = (flows) => {
    if (!flows.every(Number.isFinite)) return null
    const annualRows = annual.map((row, index) => ({ years: row.years, cashPerEntryShare: flows[index] }))
    const values = valueTenYearCash(flows, annual.map(({ years }) => years), discountRatePct)
    const conditionalClassification = classifyContinuationOutcome(price, { status: 'resolved', values, annualRows, discountRatePct })
    return { ...values, conditionalClassification }
  }
  const amountsAfterReportedPayments = (row, taggedAmount) => Number.isFinite(taggedAmount)
    ? ((row.ocf - row.capex - taggedAmount) * row.postDays / row.totalDays) / row.entryEquivalentWeightedShares
    : null
  const dividends = annual.filter((row) => row.periodStart > entryAt)
  const completePaidDividendSeries = dividends.every(({ reportedPaidDividendsPerShare }) =>
    Number.isFinite(reportedPaidDividendsPerShare) && reportedPaidDividendsPerShare >= 0)
  const dividendsForFullFiscalYearsOnly = completePaidDividendSeries ? valueTenYearCash(
    dividends.map((row) => row.reportedPaidDividendsPerShare * row.splitMultiplier), dividends.map(({ years }) => years), discountRatePct,
  ).explicitOperatingValue : null
  return { ...base, status: 'conditional-only', entryCover: cover, elapsedYears: annual.at(-1).years,
    forecasts: { v3: forecast.v3.value, [CONTINUATION_CANDIDATE.id]: forecast[CONTINUATION_CANDIDATE.id] },
    scenarios: { fixedPreEntryShares: snapshot(annual.map(({ cashPerEntryShare }) => cashPerEntryShare)),
      byFiscalWeightedShare: snapshot(annual.map((row) => amountsAfterReportedPayments(row, 0))),
      lessReportedMinorityDistributions: snapshot(annual.map((row) => amountsAfterReportedPayments(row, row.minorityDistributionsUSD))),
      lessReportedCashAcquisitions: snapshot(annual.map((row) => amountsAfterReportedPayments(row, row.netAcquisitionsUSD))) },
    dividendsForFullFiscalYearsOnly, annual }
})
assert.ok(securities.some(({ status }) => status === 'conditional-only'))
const report = { schemaVersion: 1, role: 'cash-attribution-sensitivity-before-fair-value-outcome-scoring',
  entryAt, discountRatePct, inputSha256: inputs, scoredIssuers: 0, securities }
const output = new URL('./v4-evidence/select-sector-ownership-cash-pilot-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify(securities.map(({ ticker, status, price, elapsedYears, scenarios, dividendsForFullFiscalYearsOnly }) =>
  ({ ticker, status, price, elapsedYears, scenarios, dividendsForFullFiscalYearsOnly })), null, 2))
