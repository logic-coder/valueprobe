import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'
import { cashRowsForEntry, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const cik = 910521
const openingQuarter = {
  periodStart: '2013-01-01', periodEnd: '2013-03-31', shares: 34_404_000,
  ocf: 15_767_000, capex: 12_104_000, withheldTax: 1_804_000, deferredAcquisitionCash: 22_628_000,
  source: 'https://www.sec.gov/Archives/edgar/data/910521/000110465913040207/a13-8405_110q.htm',
}
const closingNineMonths = {
  periodStart: '2022-04-01', periodEnd: '2022-12-31', availableAt: '2023-02-06', shares: 26_570_000,
  ocf: 477_883_000, capex: 56_059_000, withheldTax: 5_414_000, deferredAcquisitionCash: 0,
  source: 'https://www.sec.gov/Archives/edgar/data/910521/000091052123000005/deck-20221231.htm',
}
const financingCashThousandUSD = {
  '2013-12-31': [6736, 22628], '2014-03-31': [3752, 15852], '2015-03-31': [5674, 115],
  '2016-03-31': [3691, 445], '2017-03-31': [7865, 20058], '2018-03-31': [8105, 0],
  '2019-03-31': [5328, 0], '2020-03-31': [6148, 0], '2021-03-31': [7432, 0],
  '2022-03-31': [14024, 0], '2023-03-31': [16688, 0],
}
const inputSha256 = {}
function read (name) {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}
const replay = read('midcap-400-entry-replay-2013')
const cashEvidence = read('midcap-400-ownership-cash-2013')
const { decisionAt } = replay
const anniversary = '2023-01-30'
assert.equal(decisionAt, '2013-01-30')
assert.equal(decisionAt, cashEvidence.decisionAt)
assert.deepEqual(replay.candidate, CONTINUATION_CANDIDATE)
const entry = replay.issuers.find((row) => row.cik === cik)
const history = cashEvidence.issuers.find((row) => row.cik === cik)
assert.ok(entry.signals.v3 && entry.signals[CONTINUATION_CANDIDATE.id])
assert.ok(history.continuousSourceHorizons.includes(10))
const periods = fullTenYearPeriods(history.filings, decisionAt)
assert.deepEqual(periods.map(({ periodEnd }) => periodEnd), Object.keys(financingCashThousandUSD))
const annual = periods.map(({ periodStart, periodEnd, filed, source, cashScope, cfoUSD, capexUSD, alignedFacts, financingCashUSD, disputedFinancingCash }) => {
  const [withheldTax, deferredAcquisitionCash] = financingCashThousandUSD[periodEnd].map((cash) => cash * 1_000)
  const shares = alignedFacts.WeightedAverageNumberOfSharesOutstandingBasic
  assert.equal(cashScope, 'matched-reported-cash-lines')
  assert.ok(cfoUSD != null && capexUSD != null && shares > 0)
  assert.equal(financingCashUSD?.awardTaxWithholding, withheldTax)
  if (periodEnd === '2013-12-31') assert.ok(disputedFinancingCash?.includes('deferredAcquisitionCash'))
  else assert.equal(financingCashUSD?.deferredAcquisitionCash ?? 0, deferredAcquisitionCash)
  return { periodStart, periodEnd, availableAt: filed, source, shares, ocf: Number(cfoUSD), capex: Number(capexUSD), withheldTax, deferredAcquisitionCash }
})

const first = annual[0]
const last = annual.at(-1)
const day = 86_400_000
const days = (start, end) => (Date.parse(end) - Date.parse(start)) / day + 1
const firstDays = days(first.periodStart, first.periodEnd)
const quarterDays = days(openingQuarter.periodStart, openingQuarter.periodEnd)
const firstAfterMarch = {
  ...first, periodStart: '2013-04-01',
  sources: [first.source, openingQuarter.source],
  shares: (first.shares * firstDays - openingQuarter.shares * quarterDays) / (firstDays - quarterDays),
  ocf: first.ocf - openingQuarter.ocf, capex: first.capex - openingQuarter.capex,
  withheldTax: first.withheldTax - openingQuarter.withheldTax,
  deferredAcquisitionCash: first.deferredAcquisitionCash - openingQuarter.deferredAcquisitionCash,
}
assert.equal(first.periodStart, openingQuarter.periodStart)
assert.equal(last.periodStart, closingNineMonths.periodStart)
assert.ok(first.periodStart < decisionAt && decisionAt < openingQuarter.periodEnd)
assert.ok(closingNineMonths.periodEnd < anniversary && last.periodEnd > anniversary)
const withinHorizon = [firstAfterMarch, ...annual.slice(1, -1), closingNineMonths]
const discountRatePct = entry.forecast.kernel.discountRatePct
function explicit (rows, subtractFinancing = false) {
  const cash = rows.map((row) => {
    const ocf = row.ocf - (subtractFinancing ? row.withheldTax + row.deferredAcquisitionCash : 0)
    return cashRowsForEntry([{ ...row, ocf }], decisionAt, row.shares)[0]
  })
  // Only the explicit value is comparable when the last observation is a stub.
  return valueTenYearCash(cash.map((row) => row.cashPerEntryShare), cash.map((row) => row.years), discountRatePct).explicitOperatingValue
}
const report = { schemaVersion: 1, role: 'conditional-cash-timing-and-financing-sensitivity', ticker: entry.ticker,
  decisionAt, anniversary, discountRatePct, price: entry.price, forecasts: entry.forecast, inputSha256,
  scoredIssuers: 0, openingQuarter, closingNineMonths, annual, firstAfterMarch,
  scenarios: { proratedOpeningAndWholeClosingFiscalPeriod: explicit(annual),
    completeReportedPeriodsInsideHorizon: explicit(withinHorizon),
    insideHorizonLessSeparateFinancingCash: explicit(withinHorizon, true) },
  unresolved: ['Cash within quarters containing entry and anniversary cannot be identified at day resolution.',
    'Period-weighted shares and selected financing deductions are not a completed path of cash attributable to the entry share.'] }
const file = new URL('./v4-evidence/midcap-400-cash-boundary-pilot-2013.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(file, 'utf8'), body)
else {
  const temporary = new URL(`${file.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, file)
}
console.log(JSON.stringify({ ticker: report.ticker, price: report.price, scenarios: report.scenarios }, null, 2))
