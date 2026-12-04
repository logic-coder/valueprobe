import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { bridgeOneForOneAnnualCash } from './v4-entry-cash-transition.mjs'
import { classifyContinuationOutcome } from './v4-continuation-policy.mjs'
import { cashRowsForEntry, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const input = new URL('./v4-evidence/distressed-shareholder-claims-2013-2015.json', import.meta.url)
const bytes = readFileSync(input)
const entry = JSON.parse(bytes).cases.find(({ ticker }) => ticker === 'ENDP')
const { decisionAt, anniversary, endoExchange } = entry
const transitionSource = 'https://www.sec.gov/Archives/edgar/data/1593034/000159303415000005/endp-12312014x10k.htm'
const lastSource = 'https://www.sec.gov/Archives/edgar/data/1593034/000159303424000007/endp-20231231.htm'
const basis = { fromCik: 1100962, toCik: 1593034, accountingPredecessorCik: 1100962, transitionPeriodEnd: '2014-12-31',
  effectiveAt: '2014-02-28', acquireeIncludedFrom: '2014-02-28', financialSource: transitionSource,
  accountingSource: 'https://www.sec.gov/Archives/edgar/data/1593034/000119312515014120/d853837dex991.htm' }

// Headline and separately presented cash in USD thousands; shares in thousands.
const sourceRows = [
  // Year, accession, filed, CFO, PP&E, basic shares, license cash, capitalized interest, acquisitions, disposals, protection payments.
  [2013, '0001445305-14-000793', '2014-03-03', 298517, 96483, 113295, 12000, null, 3645, 8150, null],
  [2014, '0001593034-15-000005', '2015-03-02', 337776, 80425, 146896, 5000, null, 1086510, 54521, null],
  [2015, '0001593034-16-000051', '2016-02-29', 62026, 81774, 197100, 43968, null, 7650404, 1588779, null],
  [2016, '0001593034-17-000009', '2017-03-01', 524439, 138856, 222651, 19206, null, 30394, 4108, null],
  [2017, '0001593034-18-000010', '2018-02-27', 553985, 125654, 223198, 0, null, 0, 223237, null],
  [2018, '0001593034-19-000009', '2019-02-28', 267270, 83398, 223960, 3000, 3549, 0, 70369, null],
  [2019, '0001593034-20-000019', '2020-02-26', 98052, 63854, 226050, 0, 3833, null, 6577, null],
  [2020, '0001593034-21-000012', '2021-02-26', 397392, 69971, 229314, null, 2892, null, 6737, null],
  [2021, '0001593034-22-000012', '2022-03-01', 411050, 77929, 232785, null, 2721, null, 30283, null],
  [2022, '0001593034-23-000007', '2023-03-06', 269193, 99722, 234840, null, 3140, null, 41400, 313109],
  [2023, '0001593034-24-000007', '2024-03-06', 435098, 94325, 235219, null, 0, null, 5134, 592759],
]
const usd = (thousands) => thousands === null ? null : thousands * 1_000
const annual = sourceRows.map(([year, accession, availableAt, cfo, property, shares, license, interest, acquired, disposed, protection]) => {
  const reportingCik = year === 2013 ? basis.fromCik : basis.toCik
  const path = `https://www.sec.gov/Archives/edgar/data/${reportingCik}/${accession.replaceAll('-', '')}`
  const reviewed = { 2013: `${path}/endp-12312013x10k.htm`, 2014: transitionSource, 2023: lastSource }
  return { reportingCik, accession, source: reviewed[year] ?? `${path}/${accession}.txt`, availableAt,
    periodStart: `${year}-01-01`, periodEnd: `${year}-12-31`, ocf: usd(cfo), capex: usd(property), weightedShares: usd(shares),
    licenseCashUSD: usd(license), capitalizedInterestCashUSD: usd(interest), cashAcquisitionUSD: usd(acquired),
    disposalProceedsUSD: usd(disposed), protectionCashUSD: usd(protection) }
})
const bridge = bridgeOneForOneAnnualCash({ entryAt: decisionAt, event: endoExchange, basis, statements: annual })
assert.equal(bridge.status, 'continuous-reported-periods')
assert.equal(bridge.rows.length, 11)
const inWindow = bridge.rows.filter((row) => row.periodStart > decisionAt && row.periodEnd <= anniversary)
assert.equal(inWindow.at(-1).periodEnd, '2022-12-31')
const contractualInterestUnrecognizedUSD = 638_000_000
const reorganizationOperatingCashPaymentsUSD = 261_300_000
const { discountRatePct } = entry

function replay (rows, variant) {
  const cashRow = (row, ocf) => cashRowsForEntry([{ ...row, ocf }], decisionAt, row.weightedShares)[0]
  const cash = []
  const recurring = []
  for (const row of rows) {
    const knownCapitalCash = variant === 'reported' ? 0 : (row.licenseCashUSD ?? 0) + (row.capitalizedInterestCashUSD ?? 0)
    const periodProtection = variant === 'reported' ? 0 : (row.protectionCashUSD ?? 0)
    const periodAcquisition = variant === 'net-acquisitions' ? (row.cashAcquisitionUSD ?? 0) - row.disposalProceedsUSD : 0
    const preFinancingCash = row.ocf - knownCapitalCash
    cash.push(cashRow(row, preFinancingCash - periodProtection - periodAcquisition))
    recurring.push(cashRow(row, preFinancingCash))
  }
  const value = (cashRows) => valueTenYearCash(cashRows.map((row) => row.cashPerEntryShare), cashRows.map((row) => row.years), discountRatePct)
  const { explicitOperatingValue } = value(cash)
  const { continuationValue } = value(recurring)
  const values = { explicitOperatingValue, continuationValue, totalOperatingValue: Number((explicitOperatingValue + continuationValue).toFixed(4)) }
  return { fiscalRows: cash.length, firstPeriod: cash[0].postStart, lastPeriod: cash.at(-1).periodEnd,
    ...values, conditionalOutcome: classifyContinuationOutcome(entry.priceUSD, { status: 'resolved', annualRows: recurring, values, discountRatePct }) }
}

const final = bridge.rows.at(-1)
assert.ok(anniversary < final.periodEnd && final.periodEnd < entry.endoCancellation.effectiveAt)
const finalResidual = final.ocf - final.capex
const report = { schemaVersion: 1, role: 'conditional-cross-issuer-cash-replay-before-shareholder-attribution',
  scoredIssuers: 0, ticker: entry.ticker, decisionAt, anniversary, priceUSD: entry.priceUSD,
  inputSha256: createHash('sha256').update(bytes).digest('hex'), basis, periods: bridge.rows,
  cashScopeAtFinalFiling: { source: final.source, reportedCashLessPropertyUSD: finalResidual,
    separatelyPresentedProtectionCashUSD: final.protectionCashUSD, afterActualProtectionCashUSD: finalResidual - final.protectionCashUSD,
    contractualInterestUnrecognizedUSD, reorganizationOperatingCashPaymentsUSD,
    annualCashAtContractualInterestAndWithoutReorganizationPaymentsUSD: finalResidual - contractualInterestUnrecognizedUSD + reorganizationOperatingCashPaymentsUSD },
  scenarios: { completeFiscalBridgeReported: replay(bridge.rows, 'reported'),
    completeFiscalBridgeSeparateCash: replay(bridge.rows, 'separate'),
    insideAnniversaryReported: replay(inWindow, 'reported'), insideAnniversarySeparateCash: replay(inWindow, 'separate'),
    completeFiscalBridgeWithNamedAcquisitionsAndProceeds: replay(bridge.rows, 'net-acquisitions') },
  unresolved: ['Amounts are statement cash per fiscal weighted basic share, before full debt, minority, post-entry capital and boundary reconciliation.',
    'The 2023 counterfactual interest and reorganization amounts are annual operating cash sensitivities, not extra cash payments. They are never combined with the actual protection cash deduction.',
    'Reported continuation cash does not repeat court payments or acquisitions. The separate interest sensitivity does not establish a sustainable continuation for the old common stock.',
    'Crossing fiscal-year sensitivity includes the fiscal year ending after the ten-year date. The old share cancellation is a later legal event.'] }
const output = new URL('./v4-evidence/midcap-endo-claim-cash-2013.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ ticker: report.ticker, priceUSD: report.priceUSD, cashScopeAtFinalFiling: report.cashScopeAtFinalFiling, scenarios: report.scenarios }, null, 2))
