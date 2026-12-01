import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { presentValue, stressPostHorizonValue } from '../../src/lib/dcf.js'
import { continuationStress } from '../../src/lib/marginStress.js'
import { buildTenYearOutcome, classifyTenYearCash, continuationFairValue, requiredContinuationGrowth } from './v4-ten-year-safety-margin.mjs'

// Post-hoc analysis. Read the frozen inputs and write the comparison to stdout.
const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'))
const panel = read('v4-diagnostic-panel-2016.json')
const report = read('v4-diagnostic-effectiveness-2016.json')
const round = (value) => Math.round(value * 100) / 100
const continuation = report.securities.map(({ ticker, price, outcome, discountRatePct }) => {
  if (outcome.status !== 'resolved' || !(price > 0)) return { ticker, status: 'insufficient-evidence' }
  const explicitPV = outcome.values.explicitOperatingValue
  if (price <= explicitPV) return { ticker, status: 'covered-by-explicit-cash' }
  const last = outcome.annualRows.at(-1)
  const recent = outcome.annualRows.slice(-3).map((year) => year.cashPerEntryShare).sort((a, b) => a - b)
  const implied = (cash) => {
    const result = requiredContinuationGrowth(price, explicitPV, cash, last.years, discountRatePct)
    return result === null ? null : round(result)
  }
  return { ticker, status: 'requires-continuation', discountRatePct, terminalCash: last.cashPerEntryShare,
    threeYearMedianCash: recent[1], requiredGrowthPct: implied(last.cashPerEntryShare),
    requiredGrowthFromMedianPct: implied(recent[1]) }
})
const cases = []
for (const row of report.securities) {
  if (!row.v3.signal || row.outcome.classification !== 'overturned') continue
  const company = panel.companies.find((item) => item.cik === row.cik)
  const kernel = company.v3Forecasts.find((item) => item.decisionAt === row.decisionAt).kernel
  assert.equal(kernel.model, 'owner')
  assert.equal(kernel.years, row.outcome.annualRows.length)
  const replay = presentValue(kernel.tangibleBook, kernel.years, kernel.discountRatePct, kernel.growthPct,
    kernel.base, kernel.terminalGrowthRatePct, kernel.yearsOfTerminalGrowth, false)
  assert.ok(Math.abs(replay.fairValue - row.v3.fairValue) <= 0.02, 'Published v3 must reconcile before attribution')
  const actual = row.outcome.values
  cases.push({
    ticker: row.ticker, price: row.price, v3: replay.fairValue, normalizedBaseOnly: row.v3NormalizedEarnings.fairValue,
    explicitGap: round(replay.growthValue - actual.explicitOperatingValue),
    postHorizonGap: round(replay.terminalValue - actual.continuationValue),
    valueWithObservedCashAndV3Terminal: round(actual.explicitOperatingValue + replay.terminalValue),
    valueWithV3ExplicitAndObservedZeroGrowthTerminal: round(replay.growthValue + actual.continuationValue),
    observedCashWithZeroGrowthTerminal: actual.totalOperatingValue,
  })
}

// Evidence correction for a single filing in a separate sensitivity run.
// Deere's FY2016 10-K, Note 1 reports consecutive year ends of Nov 1, 2015 and Oct 30, 2016.
const filing = 'https://www.sec.gov/Archives/edgar/data/315189/000104746916017244/R8.htm'
const deere = panel.companies.find((item) => item.cik === 315189)
const observations = deere.observations.map((row) => {
  if (row.fy !== 2016) return row
  assert.ok(row.source.includes('000104746916017244'))
  assert.equal(row.periodStart, '2015-11-01')
  assert.equal(row.periodEnd, '2016-10-31')
  return { ...row, periodStart: '2015-11-02', periodEnd: '2016-10-30' }
})
const deereRow = report.securities.find((row) => row.cik === deere.cik)
const outcome = buildTenYearOutcome(deere, observations, deereRow.discountRatePct)
assert.equal(outcome.status, 'resolved')
const entryStress = [2, 0].map((growthPct) => {
  const signals = []
  let comparable = 0
  for (const company of panel.companies) {
    const forecast = company.v3Forecasts.find((row) => row.decisionAt === company.decisionAt)
    if (!forecast?.marginAssessable) continue
    const scenario = stressPostHorizonValue(forecast.kernel, growthPct)
    if (!scenario) continue
    assert.ok(Math.abs(scenario.baseline - forecast.value) <= 0.02, 'Stress baseline differs from v3')
    comparable++
    if (forecast.marginOfSafety <= 0) continue
    const price = forecast.quote.price
    const retained = scenario.stressedValue > price
    const scored = report.securities.find((row) => row.cik === company.cik)
    signals.push({ ticker: company.ticker, price, v3: forecast.value, stressedValue: scenario.stressedValue,
      retained, frozenOutcome: scored.outcome.classification })
  }
  return { growthPct, universe: panel.companies.length, comparable, signals }
})

const quoteAudit = read('v4-evidence/select-sector-historical-quote-audit-2015.json')
assert.equal(quoteAudit.source.coverage, 'full-archive')
const col = report.securities.find(({ ticker }) => ticker === 'COL')
const colQuote = quoteAudit.legacyInputs['diagnostic-decision-market-inputs.json'].rows.find(({ cik, session }) => cik === col.cik && session === col.entryAt)
const settlementPrice = read('v4-evidence/select-sector-settlement-identity-audit-2015.json').rockwellCollinsControl
const colRange = { low: 76.03, high: 93.2, source: 'https://www.sec.gov/Archives/edgar/data/101829/000119312517307079/d449927ds4.htm' }
assert.equal(col.price, colQuote.sinaRawClose)
assert.equal(settlementPrice.previousCloseUSD, colQuote.wiki.close)
assert.ok(col.price < colRange.low && colQuote.wiki.close >= colRange.low && colQuote.wiki.close <= colRange.high)
assert.equal(col.outcome.status, 'unresolved')
const correctedPriceSensitivity = {
  ticker: col.ticker, date: col.entryAt, frozenQuote: col.price, alternateUnadjustedQuote: colQuote.wiki.close, colRange, settlementPrice,
  models: [['v3', false], ['v3ContinuationCap2', true]].map(([id, cap]) => {
    const priced = report.securities.filter((row) => row.v3.quoteComparable).map((row) => {
      const fellow = panel.companies.find(({ cik }) => cik === row.cik)
      const forecast = fellow.v3Forecasts.find(({ decisionAt }) => decisionAt === row.decisionAt)
      const value = cap ? continuationFairValue(row.v3.fairValue, forecast.kernel) : row.v3.fairValue
      return { old: value > row.price, revised: value > (row.cik === col.cik ? colQuote.wiki.close : row.price),
        resolved: row.outcome.status === 'resolved', fairValue: value, cik: row.cik }
    })
    return { id, colValue: priced.find(({ cik }) => cik === col.cik).fairValue,
      positiveFrozen: priced.filter((row) => row.old).length, positiveRevised: priced.filter((row) => row.revised).length,
      resolvedFrozen: priced.filter((row) => row.old && row.resolved).length, resolvedRevised: priced.filter((row) => row.revised && row.resolved).length }
  }),
}

// Outcome sensitivity is post-hoc. Entry signals above use only published v3 inputs.
const evidenceSensitivity = []
const entrySignals = new Map(entryStress.map((scenario) => [
  scenario.growthPct, new Set(scenario.signals.filter((row) => row.retained).map((row) => row.ticker)),
]))
for (const basis of ['lastYear', 'lastThreeYearMedian']) {
  for (const growthPct of [0, 2, 4]) {
    const outcomes = new Map()
    for (const row of report.securities) {
      if (row.outcome.status !== 'resolved' || !row.v3.quoteComparable) continue
      const annual = row.outcome.annualRows
      const cash = basis === 'lastYear' ? annual.at(-1).cashPerEntryShare
        : annual.slice(-3).map((year) => year.cashPerEntryShare).sort((a, b) => a - b)[1]
      const rate = row.discountRatePct / 100
      const growth = growthPct / 100
      if (rate <= growth) continue
      const terminal = Math.max(0, cash) * (1 + growth) / (rate - growth) / (1 + rate) ** annual.at(-1).years
      const explicitOperatingValue = row.outcome.values.explicitOperatingValue
      const classification = classifyTenYearCash(row.price, { explicitOperatingValue, totalOperatingValue: explicitOperatingValue + terminal })
      outcomes.set(row.ticker, classification)
    }
    const supported = [...outcomes].filter(([, classification]) => classification === 'supported')
    const models = [
      ['v3', new Set(report.securities.filter((row) => row.v3.signal).map((row) => row.ticker))],
      ...[...entrySignals].map(([rate, signals]) => [`v3Continuation${rate}Pct`, signals]),
    ]
    evidenceSensitivity.push({ basis, growthPct, comparableOutcomes: outcomes.size, supportedOpportunities: supported.length,
      models: Object.fromEntries(models.map(([name, signals]) => {
        const resolvedSignals = [...signals].filter((ticker) => outcomes.has(ticker))
        const overturned = resolvedSignals.filter((ticker) => outcomes.get(ticker) === 'overturned')
        return [name, { totalSignals: signals.size, resolvedSignals: resolvedSignals.length, overturned,
          unresolvedSignals: signals.size - resolvedSignals.length,
          missedSupportedOpportunities: supported.length ? supported.filter(([ticker]) => !signals.has(ticker)).length : null }]
      })) })
  }
}
const published = read('../../public/data/intrinsic/v3.json')
const publishedImpact = {}
for (const entry of Object.values(published.entries)) {
  const market = entry.symbol.split(':')[0]
  const counts = publishedImpact[market] ??= { entries: 0, valuations: 0, comparable: 0, positive: 0, losesAt2Pct: 0, losesAt0Pct: 0 }
  counts.entries++
  if (entry.status !== 'ok' || !(entry.value > 0)) continue
  counts.valuations++
  if (entry.comparisonStatus || !Number.isFinite(entry.marginOfSafety) || !(entry.price > 0)) continue
  counts.comparable++
  if (!(entry.marginOfSafety > 0)) continue
  counts.positive++
  for (const row of continuationStress(entry, entry.price)) {
    if (row.margin <= 0) {
      if (row.growth === 2) counts.losesAt2Pct++
      if (row.growth === 0) counts.losesAt0Pct++
    }
  }
}
console.log(JSON.stringify({ cases, continuation, entryStress, evidenceSensitivity, correctedPriceSensitivity,
  publishedImpact: { date: published.generatedAt, markets: publishedImpact }, deereFiscalPeriodSensitivity: {
  filing, original: deereRow.outcome.classification, price: deereRow.price,
  corrected: classifyTenYearCash(deereRow.price, outcome.values), values: outcome.values,
} }, null, 2))
