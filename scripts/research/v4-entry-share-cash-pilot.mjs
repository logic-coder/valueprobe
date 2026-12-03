import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { filingAvailability } from './filing-availability.mjs'
import { classifyContinuationOutcome, CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'
import { cashRowsForEntry, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const caseEvidence = {
  cik: 814547,
  entryShareDisclosures: [
    { asOf: '2012-10-31', filed: '2012-11-16', accepted: '2012-11-16T10:32:42-05:00', shares: 34915741,
      source: 'https://www.sec.gov/Archives/edgar/data/814547/000119312512473516/d411764d10k.htm' },
    { asOf: '2013-01-18', filed: '2013-01-30', accepted: '2013-01-30T16:08:25-05:00', shares: 35493648,
      source: 'https://www.sec.gov/Archives/edgar/data/814547/000119312513029957/d453682d10q.htm' },
  ],
  noSeparateCashAcquisitionLine: {
    '2022-09-30': 'https://www.sec.gov/Archives/edgar/data/814547/000081454723000022/fico-20230930.htm',
    '2023-09-30': 'https://www.sec.gov/Archives/edgar/data/814547/000081454723000022/fico-20230930.htm',
  },
  // Financing cash outflows, not the income statement expense. The first two
  // amounts are separately presented in the 2015 comparative statement.
  awardSettlementTaxThousandUSD: {
    '2013-09-30': 9851, '2014-09-30': 12297, '2015-09-30': 19461, '2016-09-30': 29955,
    '2017-09-30': 40232, '2018-09-30': 44205, '2019-09-30': 52996, '2020-09-30': 102903,
    '2021-09-30': 91609, '2022-09-30': 50942, '2023-09-30': 76673,
  },
  earlyAwardSettlementTaxSource: 'https://www.sec.gov/Archives/edgar/data/814547/000081454715000019/fico10-k2015.htm',
  taxFinancingClassificationSource: 'https://www.sec.gov/Archives/edgar/data/814547/000081454717000014/fico10-k2017.htm',
}

const inputSha256 = {}
function read (name) {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}
const replay = read('midcap-400-entry-replay-2013')
const evidence = read('midcap-400-ownership-cash-2013')
assert.deepEqual(replay.candidate, CONTINUATION_CANDIDATE)
const { decisionAt } = replay
assert.equal(evidence.decisionAt, decisionAt)
const forecast = replay.issuers.find(({ cik }) => cik === caseEvidence.cik)
assert.ok(forecast.signals.v3 && !forecast.signals[CONTINUATION_CANDIDATE.id])
const disclosed = caseEvidence.entryShareDisclosures.map(({ filed, accepted, ...proof }) => ({
  ...proof, filed, accepted, availableAt: filingAvailability({ filed, acceptanceDateTime: accepted }, forecast.exchange).effectiveDate,
}))
const [cover] = disclosed.filter((item) => item.asOf <= decisionAt && item.availableAt <= decisionAt)
  .sort((a, b) => b.asOf.localeCompare(a.asOf))
assert.ok(Number.isSafeInteger(cover.shares) && cover.shares > 0)
const source = evidence.issuers.find(({ cik }) => cik === caseEvidence.cik)
assert.ok(source.continuousSourceHorizons.includes(10))
const periods = fullTenYearPeriods(source.filings, decisionAt)
assert.deepEqual(periods.map(({ periodEnd }) => periodEnd), Object.keys(caseEvidence.awardSettlementTaxThousandUSD))
const annual = periods.map((row) => {
  const weightedShares = row.alignedFacts.WeightedAverageNumberOfSharesOutstandingBasic
  const reportedAcquisitions = row.alignedFacts.PaymentsToAcquireBusinessesNetOfCashAcquired
  const acquisitionCheck = caseEvidence.noSeparateCashAcquisitionLine[row.periodEnd] ?? null
  const acquisitions = reportedAcquisitions ?? (acquisitionCheck ? 0 : null)
  const stockCompensation = row.alignedFacts.ShareBasedCompensation
  const reviewedAwardTax = caseEvidence.awardSettlementTaxThousandUSD[row.periodEnd] * 1_000
  const earlyComparative = row.periodEnd < '2015-09-30'
  const awardSettlementTaxPaid = earlyComparative ? reviewedAwardTax : row.financingCashUSD?.awardTaxWithholding
  assert.equal(awardSettlementTaxPaid, reviewedAwardTax)
  assert.equal(row.cashScope, 'matched-reported-cash-lines')
  assert.ok(row.cfoUSD != null && row.capexUSD != null && Number(row.capexUSD) >= 0)
  assert.ok([Number(row.cfoUSD), weightedShares, acquisitions, stockCompensation, awardSettlementTaxPaid].every(Number.isFinite) && weightedShares > 0)
  const [cashRow] = cashRowsForEntry([{ ...row, fy: Number(row.periodEnd.slice(0, 4)), availableAt: row.filed,
    ocf: Number(row.cfoUSD), capex: Number(row.capexUSD) }], decisionAt, weightedShares)
  return { ...cashRow, weightedShares, acquisitions, acquisitionCheck, stockCompensation, awardSettlementTaxPaid,
    awardSettlementTaxSource: earlyComparative ? caseEvidence.earlyAwardSettlementTaxSource : row.source,
    repurchases: row.alignedFacts.PaymentsForRepurchaseOfCommonStock ?? null }
})
const discountRatePct = forecast.forecast.kernel.discountRatePct
function scenario ({ fixedShares = false, subtractAcquisitions = false, equityCost = null } = {}) {
  const annualRows = annual.map((row) => {
    const cash = row.ocf - row.capex - (subtractAcquisitions ? row.acquisitions : 0) - (equityCost ? row[equityCost] : 0)
    const shares = fixedShares ? cover.shares : row.weightedShares
    return { years: row.years, cashPerEntryShare: (cash * row.postDays / row.totalDays) / shares }
  })
  const value = (rows) => valueTenYearCash(rows.map(({ cashPerEntryShare }) => cashPerEntryShare), rows.map(({ years }) => years), discountRatePct)
  const values = value(annualRows)
  return { ...values, explicitPresentValueExcludingFirstFiscalPeriod: value(annualRows.slice(1)).explicitOperatingValue,
    conditionalClassification: classifyContinuationOutcome(forecast.price, { status: 'resolved', values, annualRows, discountRatePct }) }
}

const report = { schemaVersion: 1, role: 'conditional-entry-share-denominator-and-reinvestment-sensitivity',
  decisionAt, ticker: forecast.ticker, price: forecast.price, discountRatePct,
  forecast: { v3: forecast.forecast.v3, candidate: forecast.forecast[CONTINUATION_CANDIDATE.id] },
  caseEvidence, disclosed, entryShareBasis: cover, inputSha256, scoredIssuers: 0, annual,
  scenarios: { reportedPropertyCashWithAnnualShares: scenario(), reportedPropertyCashWithFixedEntryShares: scenario({ fixedShares: true }),
    lessAcquisitionsWithAnnualShares: scenario({ subtractAcquisitions: true }),
    lessAcquisitionsAndAwardSettlementTaxPaid: scenario({ subtractAcquisitions: true, equityCost: 'awardSettlementTaxPaid' }),
    lessAcquisitionsAndCashReplacementOfStockCompensation: scenario({ subtractAcquisitions: true, equityCost: 'stockCompensation' }) } }
const output = new URL('./v4-evidence/midcap-400-entry-share-cash-pilot-2013.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ ticker: report.ticker, price: report.price, entryShareBasis: cover, scenarios: report.scenarios }, null, 2))
