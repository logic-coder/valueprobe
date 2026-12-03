import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { CONTINUATION_CANDIDATE, CONTINUATION_OUTCOME_GROWTH_PCT, classifyContinuationOutcome } from './v4-continuation-policy.mjs'
import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'
import { cashRowsForEntry, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const cik = 30625
const entryShares = { asOf: '2015-02-11', filed: '2015-02-17', shares: 134_714_114,
  source: 'https://www.sec.gov/Archives/edgar/data/30625/000003062515000021/fls12312014financialstatem.htm' }
const openingQuarter = { acquisitionDate: '2015-01-07', periodEnd: '2015-03-31', ocf: -93_201_000,
  capex: 83_967_000, cashAcquisitions: 341_545_000,
  source: 'https://www.sec.gov/Archives/edgar/data/30625/000003062515000048/fls3-31x15financialstateme.htm' }
const termination = { agreementDate: '2025-07-28', reportedCashFee: 250_000_000, expenseReimbursement: 16_000_000,
  periodEnd: '2025-12-31', source: 'https://www.sec.gov/Archives/edgar/data/30625/000003062526000003/fls-20251231.htm' }
const inputSha256 = {}
function read (name) {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}
const replay = read('select-sector-supplemental-entry-replay-2015')
const evidence = read('select-sector-supplemental-ownership-cash-2015')
const { decisionAt } = replay
const anniversary = '2025-03-03'
assert.equal(decisionAt, '2015-03-03')
assert.equal(evidence.decisionAt, decisionAt)
assert.deepEqual(replay.candidate, CONTINUATION_CANDIDATE)
assert.ok(entryShares.asOf <= entryShares.filed && entryShares.filed < decisionAt)
assert.ok(openingQuarter.acquisitionDate < decisionAt && decisionAt < openingQuarter.periodEnd)
assert.ok(anniversary < termination.agreementDate && termination.agreementDate < termination.periodEnd)
const entry = replay.issuers.find((row) => row.cik === cik)
assert.ok(entry.signals.v3 && !entry.signals[CONTINUATION_CANDIDATE.id])
const history = evidence.issuers.find((row) => row.cik === cik)
assert.ok(history.continuousSourceHorizons.includes(10))
const periods = fullTenYearPeriods(history.filings, decisionAt)
const annual = periods.map(({ periodStart, periodEnd, source, filed, cashScope, cfoUSD, capexUSD, alignedFacts, financingCashUSD }) => {
  assert.equal(cashScope, 'matched-reported-cash-lines')
  assert.ok(cfoUSD != null && capexUSD != null)
  return { periodStart, periodEnd, source, availableAt: filed, ocf: Number(cfoUSD), capex: Number(capexUSD),
    cashAcquisitions: alignedFacts.PaymentsToAcquireBusinessesNetOfCashAcquired ?? null,
    deferredAcquisitionCash: financingCashUSD?.deferredAcquisitionCash ?? null }
})
assert.equal(annual[0].cashAcquisitions, 353_654_000)
assert.equal(annual.at(-2).cashAcquisitions, 305_924_000)
const final = annual.at(-1)
assert.equal(final.periodEnd, termination.periodEnd)
assert.equal(final.source, termination.source)
assert.equal(final.ocf, 505_884_000)
assert.equal(final.deferredAcquisitionCash, 15_000_000)
const { periodEnd: firstAnnualEnd, ocf, capex, cashAcquisitions, availableAt, source } = annual[0]
const afterOpeningQuarter = { periodStart: '2015-04-01', periodEnd: firstAnnualEnd, availableAt, source,
  ocf: ocf - openingQuarter.ocf, capex: capex - openingQuarter.capex,
  cashAcquisitions: cashAcquisitions - openingQuarter.cashAcquisitions }
const rate = entry.forecast.kernel.discountRatePct

const cashRow = (row, ocf = row.ocf) => cashRowsForEntry([{ ...row, ocf }], decisionAt, entryShares.shares)[0]

function scenario (observations, { terminalCashFee = 0, documentedAcquisitions = false, repeatAcquisitions = false } = {}) {
  const cash = observations.map((row) => {
    // Missing deductions stay unknown. The scenario deducts only the amounts in the archived statements.
    const acquisition = documentedAcquisitions ? (row.cashAcquisitions ?? 0) + (row.deferredAcquisitionCash ?? 0) : 0
    return cashRow(row, row.ocf - acquisition)
  })
  const values = valueTenYearCash(cash.map((row) => row.cashPerEntryShare), cash.map((row) => row.years), rate)
  const endingYear = cash.at(-1)
  const recent = documentedAcquisitions && !repeatAcquisitions ? observations.slice(-3).map((row) => cashRow(row)) : cash.slice(-3)
  const last = recent.at(-1)
  const continuationRows = [...recent.slice(0, -1), { ...last,
    cashPerEntryShare: last.cashPerEntryShare - terminalCashFee / entryShares.shares }]
  const lastThree = continuationRows.map((row) => row.cashPerEntryShare)
  const terminalAnchors = { lastFiscalYear: lastThree.at(-1), threeYearMedian: [...lastThree].sort((a, b) => a - b)[1] }
  const valueByAnchorAndGrowthPct = {}
  for (const [name, anchor] of Object.entries(terminalAnchors)) {
    valueByAnchorAndGrowthPct[name] = {}
    for (const growthPct of CONTINUATION_OUTCOME_GROWTH_PCT) {
      const terminalCash = Math.max(anchor, 0) * (1 + growthPct / 100)
      const terminalValue = terminalCash / ((rate - growthPct) / 100)
      const discountedTotal = values.explicitOperatingValue + terminalValue / (1 + rate / 100) ** endingYear.years
      valueByAnchorAndGrowthPct[name][growthPct] = Number(discountedTotal.toFixed(4))
    }
  }
  return { finalStatementEnd: endingYear.periodEnd, explicitOperatingValue: values.explicitOperatingValue,
    terminalAnchors, valueByAnchorAndGrowthPct,
    conditionalClassification: classifyContinuationOutcome(entry.price, { status: 'resolved', annualRows: continuationRows, values, discountRatePct: rate }) }
}

const withinWindow = [afterOpeningQuarter, ...annual.slice(1, -1)]
const report = { schemaVersion: 1, role: 'conditional-cash-event-timing-and-continuation-sensitivity',
  ticker: entry.ticker, decisionAt, anniversary, price: entry.price, forecast: entry.forecast,
  entryShares, openingQuarter, termination, annual, afterOpeningQuarter, inputSha256, scoredIssuers: 0,
  scenarios: { crossingFiscalYearReported: scenario(annual),
    crossingFiscalYearWithoutRepeatingTerminationFee: scenario(annual, { terminalCashFee: termination.reportedCashFee }),
    completePeriodsInsideAnniversary: scenario(withinWindow),
    insideAnniversaryLessDocumentedAcquisitions: scenario(withinWindow, { documentedAcquisitions: true }),
    insideAnniversaryIncludingAcquisitionsInContinuation: scenario(withinWindow, { documentedAcquisitions: true, repeatAcquisitions: true }) },
  unresolved: ['The fixed pre-entry denominator is a sensitivity. Minority cash, financing and claim evolution are unallocated.',
    'The inside-window calculation omits cash within the two partial quarters. It does not certify a matched ten-year outcome.',
    'The continuation test removes the gross termination fee only; tax and any reimbursement effects are not imputed.'] }
const output = new URL('./v4-evidence/select-sector-cash-event-timing-pilot-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ ticker: report.ticker, price: report.price, scenarios: report.scenarios }, null, 2))
