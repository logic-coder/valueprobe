import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { policyDiscountRate } from '../../src/lib/policy.js'
import { selectDecisionDailyClose } from './fetch-v4-decision-market-inputs.mjs'
import { filingAvailability } from './filing-availability.mjs'
import { cashRowsForEntry, classifyTenYearCash, valueTenYearCash } from './v4-ten-year-safety-margin.mjs'

const readEvidence = (name) => JSON.parse(readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url), 'utf8'))
const facts = readEvidence('vlo-ten-year-cash-pilot')
const market = readEvidence('select-sector-market-pilot-2015')
const holdings = readEvidence('select-sector-spdr-holdings-2013-2014')
assert.equal(facts.role, market.role)
assert.equal(facts.role, 'source-probe-only')
assert.equal(facts.currency, market.currency)
assert.equal(facts.statementAmountsIn, 'millions')

const batch = holdings.batches.find((row) => row.observedAt === market.observedAt)
const filing = batch.filing
const { effectiveDate: decisionAt } = filingAvailability({ filed: filing.filingDate, acceptanceDateTime: filing.acceptanceDateTime })
assert.ok(decisionAt)
const series = market.series.find(({ cik, ticker }) => cik === facts.cik && ticker === facts.ticker)
const { selected } = selectDecisionDailyClose(series.rows.map(([asOf, , , , price]) => ({ asOf, price })), {
  decisionAt, selectionMode: 'on-or-after-effective',
})
assert.ok(selected)
const { asOf: entryAt, price } = selected
const rate = readEvidence('decision-market-inputs').rateSeries.find((row) => row.asOf === entryAt)
assert.ok(rate && Number.isFinite(rate.yieldPct))
const discountPct = policyDiscountRate(rate.yieldPct)
assert.ok(discountPct > 0)
const { entryShares } = facts
assert.ok(entryShares.date < entryShares.acceptedAt.slice(0, 10) && entryShares.acceptedAt.slice(0, 10) < entryAt)
assert.ok(Number.isSafeInteger(entryShares.value) && entryShares.value > 0)

assert.equal(facts.annual.length, 11)
const entries = facts.annual.map((row, index) => {
  assert.equal(row.fy, Number(entryAt.slice(0, 4)) + index)
  const periodEnd = `${row.fy}-12-31`
  assert.ok(Number.isFinite(Date.parse(row.acceptedAt)) && row.acceptedAt.slice(0, 10) > periodEnd)
  const source = new URL(row.source)
  const filingIndex = new URL(row.filingIndex)
  assert.ok(source.hostname === 'www.sec.gov' && source.pathname.startsWith(`/Archives/edgar/data/${facts.cik}/`))
  assert.equal(new URL('.', source).href, new URL('.', filingIndex).href)
  assert.ok(filingIndex.pathname.endsWith('-index.htm'))
  assert.ok(Number.isFinite(row.operatingCash))
  assert.ok([row.capexMainLine, row.capexOtherLines, row.turnaroundMainLine, row.turnaroundOtherLines]
    .every((value) => Number.isFinite(value) && value >= 0))
  return { ...row, periodStart: `${row.fy}-01-01`, periodEnd, availableAt: row.acceptedAt, ocf: row.operatingCash * 1e6 }
})
const scenarios = {
  mainCapexLine: (row) => row.capexMainLine,
  allCapexLines: (row) => row.capexMainLine + row.capexOtherLines,
  capexAndTurnaround: (row) => row.capexMainLine + row.capexOtherLines + row.turnaroundMainLine + row.turnaroundOtherLines,
}
const windows = [10, 11].map((fiscalYears) => {
  const outcomes = Object.fromEntries(Object.entries(scenarios).map(([name, capex]) => {
    const rows = cashRowsForEntry(entries.slice(0, fiscalYears).map((row) => ({ ...row, capex: capex(row) * 1e6 })), entryAt, entryShares.value)
    const cash = rows.map((row) => row.cashPerEntryShare)
    const timing = rows.map((row) => row.years)
    const values = valueTenYearCash(cash, timing, discountPct)
    // Normalize the continuation starting amount independently of the explicit cash actually reported.
    const terminalMedian = [...cash.slice(-3)].sort((a, b) => a - b)[1]
    const rateDecimal = discountPct / 100
    const valueWithMedianTerminal = values.explicitOperatingValue + Math.max(terminalMedian, 0) / rateDecimal / (1 + rateDecimal) ** timing.at(-1)
    return [name, { elapsedYears: timing.at(-1), annualCashPerEntryShare: cash, ...values,
      valueWithMedianTerminal: Math.round(valueWithMedianTerminal * 10000) / 10000,
      classification: classifyTenYearCash(price, values) }]
  }))
  return { fiscalYears, periodEnd: entries[fiscalYears - 1].periodEnd, outcomes }
})
assert.ok(windows[0].outcomes.capexAndTurnaround.elapsedYears < 10 && windows[1].outcomes.capexAndTurnaround.elapsedYears >= 10)
console.log(JSON.stringify({ role: facts.role, ticker: facts.ticker, decisionAt, entryAt, price, entryShares: entryShares.value,
  rate, discountPct, windows }, null, 2))
