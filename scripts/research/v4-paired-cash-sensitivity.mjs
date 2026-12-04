import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { classifyContinuationOutcome, CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'
import { cashRowsForEntry, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const cohorts = [
  ['select-sector-expanded-entry-replay-2015', 'select-sector-ownership-cash-evidence-2015'],
  ['select-sector-supplemental-entry-replay-2015', 'select-sector-supplemental-ownership-cash-2015'],
  ['midcap-400-entry-replay-2013', 'midcap-400-ownership-cash-2013'],
]
const scenarios = {
  fiscalWindowReported: { withinAnniversary: false, deduct: false },
  fiscalWindowLessDisclosedCashCosts: { withinAnniversary: false, deduct: true },
  fullPeriodsInsideAnniversaryReported: { withinAnniversary: true, deduct: false },
  fullPeriodsInsideAnniversaryLessDisclosedCashCosts: { withinAnniversary: true, deduct: true },
}
const inputSha256 = {}
const upstreamOutflows = process.argv.includes('--upstream-outflows')
function read (name) {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url))
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}

const scopeRepairs = upstreamOutflows ? read('upstream-investment-scope-repairs-2015') : null
if (scopeRepairs) {
  assert.equal(scopeRepairs.role, 'upstream-investment-cash-scope-repairs')
  read('select-sector-fsds-cash-scope-2015')
  assert.equal(scopeRepairs.frozenScopeSha256, inputSha256['select-sector-fsds-cash-scope-2015'])
}
const matchedRepairs = new Map((scopeRepairs?.filings ?? []).filter(row => row.status === 'matched-reported-cash-lines')
  .map(row => [row.accession, row]))

function repairedWindow (filings, entry, decisionAt) {
  const revised = []
  const adjusted = filings.map(row => {
    const repair = matchedRepairs.get(row.accession)
    if (!repair) return row
    assert.equal(repair.cik, entry.cik)
    assert.equal(row.cashScope, repair.priorStatus)
    assert.equal(row.cfoUSD, repair.cfoUSD)
    assert.equal(row.periodEnd.slice(0, 7), repair.roundedPeriodEnd.slice(0, 7))
    revised.push(row.accession)
    return { ...row, cashScope: repair.status, capexUSD: repair.capexUSD, separateAcreageCashUSD: repair.separateAcreageCashUSD }
  })
  if (!revised.length) return null
  const periods = fullTenYearPeriods(adjusted, decisionAt)
  const complete = periods.filter(row => row.cashDurationQuarters == null).length >= 10 && periods.every((row, index) =>
    row.cashScope === 'matched-reported-cash-lines' && row.alignedFacts?.WeightedAverageNumberOfSharesOutstandingBasic > 0 &&
    row.periodStart && (index === 0 ? row.periodStart <= decisionAt :
      Date.parse(row.periodStart) - Date.parse(periods[index - 1].periodEnd) === 86_400_000))
  return complete ? { periods, revised } : null
}

function reviewedFiling (filings, event, entry) {
  const index = filings.findIndex((row) => row.accession === event.firstFiling)
  assert.ok(index >= 0 && entry.ticker === event.ticker && entry.decisionAt < event.effectiveAt)
  const current = filings[index]
  assert.equal(current.source, event.source)
  assert.ok(current.filed >= event.effectiveAt && (index === 0 || filings[index - 1].filed < event.effectiveAt))
  return index
}

function sensitivity (rows, entry, decisionAt, { deduct, includeIdentifiedBorrowing = false }) {
  const basicSharesTag = 'WeightedAverageNumberOfSharesOutstandingBasic'
  const cash = rows.map((row) => {
    const shares = row.alignedFacts[basicSharesTag] / (row.reportedSharesPerEntryShare ?? 1)
    assert.ok(shares > 0 && row.cfoUSD != null && row.capexUSD != null)
    const acreageCash = Number(row.separateAcreageCashUSD ?? 0)
    const cashCosts = (row.alignedFacts.PaymentsToAcquireBusinessesNetOfCashAcquired ?? 0) +
      (row.financingCashUSD?.awardTaxWithholding ?? 0) + (row.financingCashUSD?.deferredAcquisitionCash ?? 0) + acreageCash
    const reported = { ...row, availableAt: row.filed, ocf: Number(row.cfoUSD), capex: Number(row.capexUSD) }
    const [unadjusted] = cashRowsForEntry([reported], decisionAt, shares)
    const financing = includeIdentifiedBorrowing ? row.debtCashUSD?.identifiedNetBorrowing ?? 0 : 0
    const explicitAdjustment = financing - (deduct ? cashCosts : 0)
    return { ...unadjusted, transition: row.cashDurationQuarters != null,
      continuationCashPerWeightedShare: unadjusted.cashPerEntryShare - (deduct ? acreageCash / shares : 0),
      explicitCashPerWeightedShare: unadjusted.cashPerEntryShare + explicitAdjustment * unadjusted.postDays / unadjusted.totalDays / shares }
  })
  const end = cash.at(-1)
  const rate = entry.forecast.kernel.discountRatePct
  const values = valueTenYearCash(cash.map((row) => row.explicitCashPerWeightedShare), cash.map((row) => row.years), rate)
  // A stub contributes to the explicit period. Continuation uses three annual cash bases with the actual horizon discount.
  const anchors = cash.filter((row) => !row.transition && row.postDays === row.totalDays).slice(-3)
  const tail = anchors.map((row) => ({ cashPerEntryShare: row.continuationCashPerWeightedShare, years: end.years }))
  return { periodStart: cash[0].periodStart, periodEnd: end.periodEnd,
    explicitCashPresentValue: values.explicitOperatingValue,
    conditionalOutcome: classifyContinuationOutcome(entry.price, { status: 'resolved', discountRatePct: rate, annualRows: tail, values }) }
}

const shareEvents = read('paired-reviewed-share-events-2013-2015')
assert.equal(shareEvents.role, 'reviewed-statement-ordinary-share-basis-events')
assert.equal(new Set(shareEvents.splits.map(({ cik, effectiveAt }) => `${cik}/${effectiveAt}`)).size, shareEvents.splits.length)
const settlement = read('select-sector-settlement-identity-audit-2015')
const originalSectors = new Map(settlement.securities.map(({ cik, holding }) => [cik, holding.sector]))
const sample = cohorts.flatMap(([entryFile, cashFile]) => {
  const replay = read(entryFile)
  const basis = read(cashFile)
  assert.deepEqual(replay.candidate, CONTINUATION_CANDIDATE)
  assert.equal(basis.role, 'first-annual-filing-cash-and-share-claim-inputs')
  const { decisionAt } = replay
  assert.equal(basis.decisionAt, decisionAt)
  const date = new Date(`${decisionAt}T00:00:00Z`)
  date.setUTCFullYear(date.getUTCFullYear() + 10)
  const anniversary = date.toISOString().slice(0, 10)
  const cashByCik = new Map(basis.issuers.map((row) => [row.cik, row]))
  return replay.issuers.filter(({ signals }) => signals).map((entry) => {
    const candidate = entry.signals[CONTINUATION_CANDIDATE.id]
    const group = entry.signals.v3 ? (candidate ? 'retainedPositive' : 'removedPositive') : (candidate ? 'addedPositive' : 'neitherPositive')
    const sector = entry.sector ?? (decisionAt === settlement.decisionAt ? originalSectors.get(entry.cik) : null) ?? null
    const row = { cik: entry.cik, ticker: entry.ticker, decisionAt, anniversary, group, sector, price: entry.price,
      model: entry.forecast.kernel.model, v3: entry.forecast.v3, candidate: entry.forecast[CONTINUATION_CANDIDATE.id] }
    const cash = cashByCik.get(entry.cik)
    const repaired = scopeRepairs && cash && decisionAt === scopeRepairs.decisionAt ? repairedWindow(cash.filings, entry, decisionAt) : null
    if (!cash?.continuousSourceHorizons.includes(10) && !repaired) return { ...row, status: 'continuous-source-fields-missing' }
    if (row.model !== 'owner') return { ...row, status: 'other-valuation-model' }
    const full = repaired?.periods ?? fullTenYearPeriods(cash.filings, decisionAt)
    assert.ok(full.length >= 10 && full.at(-1).periodEnd >= anniversary)
    const predecessorChange = shareEvents.accountingPredecessorChanges.find(({ cik }) => cik === row.cik)
    if (predecessorChange) {
      reviewedFiling(full, predecessorChange, row)
      return { ...row, status: 'accounting-predecessor-bridge-needed', predecessorChange }
    }
    const splits = shareEvents.splits.filter(({ cik }) => cik === row.cik).map((event) => {
      assert.ok(Number.isSafeInteger(event.newShares) && Number.isSafeInteger(event.oldShares) && event.newShares > 0 && event.oldShares > 0)
      return { index: reviewedFiling(full, event, row), factor: event.newShares / event.oldShares }
    })
    const adjusted = full.map((filing, index) => ({ ...filing,
      reportedSharesPerEntryShare: splits.reduce((factor, event) => event.index <= index ? factor * event.factor : factor, 1) }))
    const sourcePeriods = (filings, options) => options.withinAnniversary
      ? filings.filter(({ periodStart, periodEnd }) => periodStart > decisionAt && periodEnd <= anniversary) : filings
    const calculate = (filings) => Object.fromEntries(Object.entries(scenarios).map(([name, options]) => [name,
      sensitivity(sourcePeriods(filings, options), entry, decisionAt, options)]))
    const cashScenarios = calculate(adjusted)
    const withDebtRows = adjusted.filter(({ debtCashUSD }) => debtCashUSD)
    let borrowingSensitivity = null
    if (withDebtRows.length) {
      const adjustedCash = sensitivity(adjusted, entry, decisionAt, { deduct: true, includeIdentifiedBorrowing: true })
      const comparableCash = cashScenarios.fiscalWindowLessDisclosedCashCosts
      const fullyClassified = withDebtRows.filter(({ debtCashUSD }) => debtCashUSD.unclassifiedGrossCash === 0).length
      borrowingSensitivity = { matchedStatementPeriods: withDebtRows.length, totalPeriods: adjusted.length,
        periodsWithoutUnclassifiedFinancingCash: fullyClassified,
        explicitCashDelta: Number((adjustedCash.explicitCashPresentValue - comparableCash.explicitCashPresentValue).toFixed(4)),
        ...adjustedCash, conditionalOutcome: fullyClassified === adjusted.length ? adjustedCash.conditionalOutcome : null }
    }
    return { ...row, status: 'conditional-cash-only', inputAccessions: full.map(({ accession }) => accession),
      ...(repaired ? { revisedUpstreamScopeAccessions: repaired.revised } : {}),
      hasUnresolvedFinancingLines: full.some(({ disputedFinancingCash }) => disputedFinancingCash?.length > 0),
      ...(splits.length ? { shareBasisComparison: { lastFilingSharesPerEntryShare: adjusted.at(-1).reportedSharesPerEntryShare,
        priorUnadjustedScenarios: calculate(full) } } : {}),
      scenarios: cashScenarios, borrowingSensitivity }
  })
})
assert.equal(sample.length, new Set(sample.map(({ cik }) => cik)).size)
assert.equal(sample.filter((row) => row.shareBasisComparison).length, new Set(shareEvents.splits.map(({ cik }) => cik)).size)
assert.equal(sample.filter((row) => row.predecessorChange).length, shareEvents.accountingPredecessorChanges.length)
const outcomes = ['supported', 'continuation-dependent', 'overturned', 'insufficient-evidence']
const summary = Object.fromEntries(['retainedPositive', 'removedPositive', 'addedPositive', 'neitherPositive'].map((group) => {
  const entries = sample.filter((row) => row.group === group)
  const conditional = entries.filter((row) => row.status === 'conditional-cash-only')
  const tables = Object.fromEntries(Object.keys(scenarios).map((name) => [name, Object.fromEntries(outcomes.map((outcome) => [outcome,
    conditional.filter((row) => row.scenarios[name].conditionalOutcome === outcome).length]))]))
  const outcomeChanges = conditional.filter((row) => new Set(Object.values(row.scenarios).map(({ conditionalOutcome }) => conditionalOutcome)).size > 1)
  return [group, { comparable: entries.length, conditional: conditional.length,
    sourceFieldsMissing: entries.filter((row) => row.status === 'continuous-source-fields-missing').length,
    otherValuationModel: entries.filter((row) => row.status === 'other-valuation-model').length,
    accountingPredecessorBridgeNeeded: entries.filter((row) => row.status === 'accounting-predecessor-bridge-needed').length,
    withSomeIdentifiedBorrowing: conditional.filter((row) => row.borrowingSensitivity).length,
    withIdentifiedBorrowingEveryPeriod: conditional.filter(({ borrowingSensitivity: debt }) => debt && debt.matchedStatementPeriods === debt.totalPeriods).length,
    classificationChanges: outcomeChanges.map(({ ticker }) => ticker), scenarios: tables }]
}))
const observedSignalRates = Object.fromEntries(Object.keys(scenarios).map((name) => {
  const usable = sample.filter((row) => row.status === 'conditional-cash-only' && row.scenarios[name].conditionalOutcome !== 'insufficient-evidence')
  const counts = (positiveGroups) => {
    const signals = usable.filter((row) => positiveGroups.includes(row.group))
    const overturned = signals.filter((row) => row.scenarios[name].conditionalOutcome === 'overturned').length
    return { signals: signals.length, overturned, observedRate: signals.length ? overturned / signals.length : null }
  }
  const removedSupported = usable.filter((row) => row.group === 'removedPositive' && row.scenarios[name].conditionalOutcome === 'supported').length
  return [name, { v3: counts(['retainedPositive', 'removedPositive']), candidate: counts(['retainedPositive', 'addedPositive']), removedSupported }]
}))
const report = { schemaVersion: 1, role: upstreamOutflows ? 'paired-cash-sensitivity-with-repaired-upstream-scope'
  : 'paired-cash-sensitivity-before-entry-share-attribution', scoredIssuers: 0,
  interpretation: { denominator: 'Fiscal weighted basic share proxy adjusted only for reviewed split reporting bases; other claim changes remain unverified.',
    cashCosts: upstreamOutflows ? 'Deduct disclosed cash acquisitions, financing-section stock-award taxes, cash earn-outs and separate acreage purchases in the explicit period. Missing deductions remain unknown.'
      : 'Deduct disclosed cash acquisitions, financing-section stock-award taxes and cash earn-outs in the explicit period only. Missing deductions remain unknown.',
    borrowing: 'Add only reconciled, identified cash issuance and repayments in the explicit period. Periods without matching evidence and cash lines with undisclosed economic scope remain unknown.',
    chronology: 'Compare the registered fiscal window with complete reported periods inside the anniversary. The latter omits boundary cash without assigning it a value.',
    renewal: upstreamOutflows ? 'Use only full fiscal years for continuation. In the deducted scenarios keep separately paid acreage in the cash anchor and exclude discrete acquisition and financing costs.'
      : 'Use only full fiscal years for continuation, without repeating separately disclosed acquisition or financing cash costs.' },
  inputSha256, summary, observedSignalRates, sample: upstreamOutflows ? sample.filter(row => row.revisedUpstreamScopeAccessions) : sample }
const file = new URL(upstreamOutflows ? './v4-evidence/paired-cash-upstream-scope-2013-2015.json'
  : './v4-evidence/paired-cash-sensitivity-2013-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(file, 'utf8'), body)
else {
  const temporary = new URL(`${file.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, file)
}
console.log(JSON.stringify({ summary, observedSignalRates }, null, 2))
