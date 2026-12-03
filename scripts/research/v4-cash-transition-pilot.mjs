import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { bridgeOneForOneAnnualCash, nextCashDay } from './v4-entry-cash-transition.mjs'
import { classifyContinuationOutcome, CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { cashRowsForEntry, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const files = {}
function read (name) {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  files[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}
const bridgeNotes = read('select-sector-reviewed-cash-bridges-2015')
const actionTerms = read('select-sector-reviewed-action-terms-2015')
const cash = read('select-sector-supplemental-ownership-cash-2015')
const scopes = read('select-sector-fsds-supplemental-cash-scope-2015')
const forecasts = read('select-sector-supplemental-entry-replay-2015')
const originalForecasts = read('select-sector-expanded-entry-replay-2015')
const { decisionAt } = bridgeNotes
assert.ok([actionTerms, cash, scopes, forecasts, originalForecasts].every((report) => report.decisionAt === decisionAt))
assert.deepEqual(forecasts.candidate, CONTINUATION_CANDIDATE)
const basic = 'WeightedAverageNumberOfSharesOutstandingBasic'
const acquisitions = 'PaymentsToAcquireBusinessesNetOfCashAcquired'
const million = 1_000_000
const basis = bridgeNotes.cigna
const cigna = forecasts.issuers.find((row) => row.cik === basis.fromCik)
const cignaAction = actionTerms.cases.find((row) => row.cik === basis.fromCik).events[0]
assert.ok(cigna.signals.v3 && !cigna.signals[CONTINUATION_CANDIDATE.id])
const scope = new Map(scopes.issuers.find((row) => row.cik === basis.fromCik).filings.map((row) => [row.accession, row]))
const archivedRows = cash.issuers.find((row) => row.cik === basis.fromCik).filings.map((row) => {
  assert.equal(row.cashScope, 'matched-reported-cash-lines')
  assert.ok(row.cfoUSD !== null && row.capexUSD !== null)
  const reported = scope.get(row.accession)
  assert.equal(reported.capexUSD, row.capexUSD)
  return { reportingCik: basis.fromCik, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.filed,
    source: row.source, ocf: Number(row.cfoUSD), capex: Number(row.capexUSD), basicShares: row.alignedFacts[basic],
    cashAcquisitions: row.alignedFacts[acquisitions], capexBasis: reported.capexBasis }
})
const reviewedRows = basis.annual.map(([year, reportingCik, accession, availableAt, document, cfo, capex, netProperty, basicShares, netAcquisitions]) => ({
  reportingCik, periodStart: `${year}-01-01`, periodEnd: `${year}-12-31`, availableAt,
  source: `https://www.sec.gov/Archives/edgar/data/${reportingCik}/${accession.replaceAll('-', '')}/${document}`,
  ocf: cfo * million, capex: capex * million, basicShares, cashAcquisitions: netAcquisitions * million,
  capexBasis: netProperty ? 'reported-net-property-purchases' : 'reported-property-purchases',
}))
const bridge = bridgeOneForOneAnnualCash({ entryAt: decisionAt, event: cignaAction, basis, statements: [...archivedRows, ...reviewedRows] })
assert.equal(bridge.status, 'continuous-reported-periods')
const { initialCfoMillionUSD, employeeTaxCashMovedToFinancingMillionUSD, partnershipEarningsMovedToOperatingMillionUSD, comparableCfoMillionUSD } = basis['2015Reclassification']
assert.equal(bridge.rows[0].ocf, initialCfoMillionUSD * million)
assert.equal(initialCfoMillionUSD + employeeTaxCashMovedToFinancingMillionUSD + partnershipEarningsMovedToOperatingMillionUSD, comparableCfoMillionUSD)
const closing = bridge.rows.find((row) => row.periodEnd === basis.transitionPeriodEnd)
assert.equal(closing.ocf, basis.closingYear.consolidatedOperatingCashMillionUSD * million)
assert.ok(closing.cashAcquisitions >= basis.closingYear.expressScriptsAcquisitionNetCashMillionUSD * million)
const cignaAnnual = bridge.rows.map((row) => {
  assert.ok([row.ocf, row.capex, row.basicShares, row.cashAcquisitions].every(Number.isFinite) && row.basicShares > 0 && row.capex >= 0)
  return { ...cashRowsForEntry([{ ...row, fy: Number(row.periodEnd.slice(0, 4)) }], decisionAt, row.basicShares)[0],
    reportingCik: row.reportingCik, basicShares: row.basicShares, cashAcquisitions: row.cashAcquisitions, capexBasis: row.capexBasis }
})
const rate = cigna.forecast.kernel.discountRatePct
function cignaScenario ({ includeAcquisitions, reclassify2015 }) {
  const annualRows = cignaAnnual.map((row, index) => {
    const cfo = reclassify2015 && index === 0 ? comparableCfoMillionUSD * million : row.ocf
    const cashPerEntryShare = (cfo - row.capex - (includeAcquisitions ? row.cashAcquisitions : 0)) * row.postDays / row.totalDays / row.basicShares
    return { years: row.years, cashPerEntryShare }
  })
  const values = valueTenYearCash(annualRows.map(({ cashPerEntryShare }) => cashPerEntryShare), annualRows.map(({ years }) => years), rate)
  return { ...values, conditionalClassification: classifyContinuationOutcome(cigna.price, { status: 'resolved', annualRows, values, discountRatePct: rate }) }
}

const { tsys } = bridgeNotes
const tsysEntry = originalForecasts.issuers.find((row) => row.cik === tsys.fromCik)
assert.ok(tsysEntry.signals.v3 && !tsysEntry.signals[CONTINUATION_CANDIDATE.id])
const tsysAction = actionTerms.cases.find((row) => row.cik === tsys.fromCik).events[0]
const tsysStatus = bridgeOneForOneAnnualCash({ entryAt: decisionAt, event: tsysAction, basis: null, statements: [] })
assert.equal(tsys.effectiveAt, tsysAction.effectiveAt)
assert.equal(tsys.toCik, tsysAction.terms[0].successors[0].cik)
assert.equal(tsys.successorYear.start, tsys.successorNineMonths.start)
const fullSpend = tsys.predecessorFirstHalf.propertyPurchasesThousandUSD + tsys.predecessorFirstHalf.purchasedSoftwareThousandUSD + tsys.predecessorFirstHalf.developedSoftwareThousandUSD
const gapDays = (Date.parse(tsys.successorNineMonths.end) - Date.parse(tsys.predecessorFirstHalf.end)) / 86400000
const report = { schemaVersion: 1, role: 'conditional-transition-cash-sensitivity', decisionAt, inputSha256: files, scoredIssuers: 0,
  cigna: { price: cigna.price, rate, forecast: { v3: cigna.forecast.v3, candidate: cigna.forecast[CONTINUATION_CANDIDATE.id] },
    status: bridge.status, annual: cignaAnnual, scenarios: {
      reportedPropertyCash: cignaScenario({ includeAcquisitions: false, reclassify2015: false }),
      lessCashAcquisitions: cignaScenario({ includeAcquisitions: true, reclassify2015: false }),
      comparable2015Cash: cignaScenario({ includeAcquisitions: false, reclassify2015: true }),
    } },
  tsys: { status: tsysStatus.status, unresolvedPeriod: { from: nextCashDay(tsys.predecessorFirstHalf.end), through: tsys.successorNineMonths.end, days: gapDays },
    predecessorFirstHalfAfterPropertyThousandUSD: tsys.predecessorFirstHalf.cfoThousandUSD - tsys.predecessorFirstHalf.propertyPurchasesThousandUSD,
    predecessorFirstHalfAfterPropertyAndSoftwareThousandUSD: tsys.predecessorFirstHalf.cfoThousandUSD - fullSpend,
    successorFourthQuarter: { from: nextCashDay(tsys.successorNineMonths.end), through: tsys.successorYear.end,
      cfoThousandUSD: tsys.successorYear.cfoThousandUSD - tsys.successorNineMonths.cfoThousandUSD,
      capexThousandUSD: tsys.successorYear.capexThousandUSD - tsys.successorNineMonths.capexThousandUSD },
  } }
const output = new URL('./v4-evidence/select-sector-cash-transition-pilot-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ cigna: report.cigna.scenarios, tsys: report.tsys }, null, 2))
