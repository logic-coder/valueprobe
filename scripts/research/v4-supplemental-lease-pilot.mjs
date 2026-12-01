import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { classifyContinuationOutcome, CONTINUATION_CANDIDATE, CONTINUATION_OUTCOME_GROWTH_PCT } from './v4-continuation-policy.mjs'
import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'
import { cashRowsForEntry, requiredContinuationGrowth, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

// Combined capital-lease and property-financing repayments before ASC 842.
// Later notes separate finance lease principal from other property-financing repayments.
const caseEvidence = {
  cik: 885639,
  sources: [
    'https://www.sec.gov/Archives/edgar/data/885639/000088563916000033/kohls_10kx2015.htm',
    'https://www.sec.gov/Archives/edgar/data/885639/000156459019009005/kss-10k_20190202.htm',
    'https://www.sec.gov/Archives/edgar/data/885639/000095017022004076/kss-20220129.htm',
    'https://www.sec.gov/Archives/edgar/data/885639/000095017023008444/kss-20230128.htm',
    'https://www.sec.gov/Archives/edgar/data/885639/000119312526115982/kss-20260131.htm',
  ],
  columns: ['periodEnd', 'financeLeasePrincipalMillion', 'otherOrCombinedRepaymentsMillion', 'financingProceedsMillion', 'sourceIndex'],
  rows: [
    ['2016-01-30', null, 114, 1, 0], ['2017-01-28', null, 127, 11, 1], ['2018-02-03', null, 138, 0, 1], ['2019-02-02', null, 126, 0, 1],
    ['2020-02-01', 76, 37, 11, 2], ['2021-01-30', 69, 36, 9, 2], ['2022-01-29', 93, 32, 15, 2], ['2023-01-28', 86, 20, 11, 3],
    ['2024-02-03', 78, 15, 21, 4], ['2025-02-01', 74, 5, 1, 4], ['2026-01-31', 75, 8, 10, 4],
  ],
}

const inputSha256 = {}
function read (name) {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}
const cash = read('select-sector-supplemental-ownership-cash-2015')
const replay = read('select-sector-supplemental-entry-replay-2015')
const { cik } = caseEvidence
const { decisionAt } = replay
assert.equal(cash.decisionAt, decisionAt)
assert.deepEqual(replay.candidate, CONTINUATION_CANDIDATE)
const forecast = replay.issuers.find((row) => row.cik === cik)
const price = forecast.price
const rate = forecast.forecast.kernel.discountRatePct
const issuerCash = cash.issuers.find((row) => row.cik === cik)
assert.ok(issuerCash.continuousSourceHorizons.includes(10))
const periods = fullTenYearPeriods(issuerCash.filings, decisionAt)
assert.deepEqual(periods.map(({ periodEnd }) => periodEnd), caseEvidence.rows.map(([periodEnd]) => periodEnd))
const inputs = periods.map(({ cfoUSD, capexUSD, filed, periodEnd, ...row }) => {
  assert.equal(row.cashScope, 'matched-reported-cash-lines')
  assert.ok(cfoUSD !== null && capexUSD !== null && Number.isFinite(Number(cfoUSD)) && Number(capexUSD) >= 0)
  return { ...row, periodEnd, availableAt: filed, fy: Number(periodEnd.slice(0, 4)), ocf: Number(cfoUSD), capex: Number(capexUSD) }
})
const annual = inputs.map((period, i) => {
  const [, principal, otherOrCombined, proceeds, sourceIndex] = caseEvidence.rows[i]
  const shares = period.alignedFacts.WeightedAverageNumberOfSharesOutstandingBasic
  assert.ok(shares > 0 && caseEvidence.sources[sourceIndex])
  if (principal !== null) assert.equal(period.alignedFacts.FinanceLeasePrincipalPayments, principal * 1_000_000)
  const row = cashRowsForEntry([period], decisionAt, shares)[0]
  return { ...row, basicWeightedShares: shares, propertyFinancingOutflowUSD: ((principal ?? 0) + otherOrCombined) * 1_000_000,
    propertyFinancingProceedsUSD: proceeds * 1_000_000, sourceOfPropertyFinancing: caseEvidence.sources[sourceIndex] }
})

const rounded = (number) => Number.isFinite(number) ? Number(number.toFixed(4)) : null
const timing = annual.map((row) => row.years)
function scenario (adjustment) {
  const flows = annual.map((row) => ((row.ocf - row.capex - adjustment(row)) * row.postDays / row.totalDays) / row.basicWeightedShares)
  const values = valueTenYearCash(flows, timing, rate)
  const annualRows = annual.map(({ years }, i) => ({ years, cashPerEntryShare: flows[i] }))
  const lastYearCash = flows.at(-1)
  const lastYearValueAt = (growthPct) => {
    const growth = growthPct / 100
    return rounded(values.explicitOperatingValue + lastYearCash * (1 + growth) / (rate / 100 - growth) / (1 + rate / 100) ** timing.at(-1))
  }
  return { ...values, classification: classifyContinuationOutcome(price, { status: 'resolved', values, annualRows, discountRatePct: rate }),
    requiredGrowthAtLastYearCashPct: rounded(requiredContinuationGrowth(price, values.explicitOperatingValue, lastYearCash, timing.at(-1), rate)),
    lastYearValuesAtGrowthPct: Object.fromEntries([...CONTINUATION_OUTCOME_GROWTH_PCT, 4].map((growthPct) => [growthPct, lastYearValueAt(growthPct)])) }
}
const report = { schemaVersion: 1, role: 'conditional-property-financing-cash-attribution', decisionAt, ticker: forecast.ticker,
  price, discountRatePct: rate, scoredIssuers: 0, inputSha256, caseEvidence, annual,
  scenarios: { reportedOperatingCashLessCapex: scenario(() => 0), lessPropertyFinancingPayments: scenario((row) => row.propertyFinancingOutflowUSD),
    lessPaymentsPlusProceeds: scenario((row) => row.propertyFinancingOutflowUSD - row.propertyFinancingProceedsUSD) } }
const output = new URL('./v4-evidence/select-sector-supplemental-lease-pilot-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ ticker: report.ticker, price, scenarios: report.scenarios }, null, 2))
