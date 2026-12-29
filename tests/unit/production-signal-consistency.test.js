import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { policyDelivery } from '../../scripts/lib/policy-delivery.mjs'
import { PRODUCTION_SIGNAL_RULE, meetsMarginThreshold } from '../../src/lib/comparisonEligibility'

const root = process.cwd()
const read = (path) => JSON.parse(readFileSync(root + '/' + path, 'utf8'))
const v3 = read('public/data/intrinsic/v3-current.json').entries
const v4 = read('public/data/intrinsic/v4.json').entries
const signals = read('public/data/signals.json')
const qualifiedArtifact = signals.state === 'paused' ? signals.lastQualified : signals
const qualifiedRows = qualifiedArtifact.rows
const baselineSignals = read('scripts/research/baseline-2026-12-20/files/public/data/signals.json')

// Independent implementation of the production rule (not calling the shared
// eligibility helpers) so a missed or extra row shows up as a set difference.
const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0
const currency = /^[A-Z]{3}$/
function armComparable (entry, arm) {
  if (!entry || entry.status !== 'ok') return false
  if (!positive(entry.value) || !positive(entry.price)) return false
  if (entry.comparisonStatus) return false
  if (typeof entry.priceDate !== 'string' || !entry.priceDate) return false
  if (typeof entry.asOf !== 'string' || !entry.asOf || typeof entry.ratesAsOf !== 'string' || !entry.ratesAsOf) return false
  if (!(typeof entry.marginOfSafety === 'number' && Number.isFinite(entry.marginOfSafety))) return false
  const inputs = entry.inputs || {}
  if (!currency.test(inputs.currency || '') || !currency.test(inputs.reportingCurrency || '') || !currency.test(inputs.perShareCurrency || '')) return false
  if (inputs.perShareCurrency !== inputs.currency) return false
  if (arm === 'v4') {
    if (inputs.pointEstimateAllowed !== true) return false
    if (inputs.comparability != null && inputs.comparability !== 'comparable') return false
  }
  return true
}
function independentlyEligible (symbol) {
  const a = v3[symbol]
  const b = v4[symbol]
  if (!a || !b) return false
  if (!armComparable(a, 'v3') || !armComparable(b, 'v4')) return false
  if (a.price !== b.price || a.priceDate !== b.priceDate || a.inputs.currency !== b.inputs.currency) return false
  if (a.inputs.perShareCurrency !== b.inputs.perShareCurrency) return false
  if (!meetsMarginThreshold(a.value, a.price, 0.1) || !meetsMarginThreshold(b.value, b.price, 0.1)) return false
  return true
}

describe('production signals match delivery and the independent rule', () => {
  let handler
  policyDelivery().configureServer({ config: { base: '/' }, middlewares: { use: (callback) => { handler = callback } } })
  const request = (path) => {
    let body
    handler({ url: '/data/valuation/' + path }, { setHeader: () => {}, end: (value) => { body = JSON.parse(value) } })
    return body
  }
  const { release } = request('meta.json')
  const { entries: summary } = request(release + '/summary.json')
  const detailOf = (symbol) => request(release + '/' + symbol.replace(':', '-') + '.json').entry

  it('agrees with an independent full-universe qualification scan in both directions', () => {
    const expected = Object.keys(v4).filter(independentlyEligible).sort()
    const actual = qualifiedRows.map((row) => row.symbol).sort()
    expect(actual).toEqual(expected)
    const legacy = new Set(baselineSignals.rows.map((row) => row.symbol))
    const current = new Set(expected)
    const added = expected.filter((symbol) => !legacy.has(symbol))
    const removed = [...legacy].filter((symbol) => !current.has(symbol)).sort()
    expect([...qualifiedArtifact.legacyAccounting.added].sort()).toEqual(added)
    expect(qualifiedArtifact.legacyAccounting.removed.map((row) => row.symbol).sort()).toEqual(removed)
    expect(qualifiedArtifact.summary.signals).toBe(expected.length)
    expect(signals.summary.signals).toBe(signals.state === 'paused' ? 0 : expected.length)
    expect(signals.summary.retainedSignals ?? expected.length).toBe(expected.length)
  })

  it('keeps summary, detail and signal rows numerically identical', () => {
    const details = qualifiedRows.map((row) => detailOf(row.symbol))
    for (let index = 0; index < qualifiedRows.length; index++) {
      const row = qualifiedRows[index]
      const entry = v4[row.symbol]
      const summaryRow = summary[row.symbol]
      const detail = details[index]
      expect(summaryRow.comparisonEligible).toBe(true)
      expect(summaryRow.marginOfSafety).toBe(entry.marginOfSafety)
      expect(detail.comparisonEligible).toBe(true)
      expect(detail.marginOfSafety).toBe(entry.marginOfSafety)
      expect(detail.value).toBe(summaryRow.value)
      expect(detail.value).toBe(row.v4Value)
      expect(detail.price).toBe(row.price)
      expect(detail.priceDate).toBe(row.priceDate)
      expect(row.marginOfSafetyPct).toBe(entry.marginOfSafety)
      expect(row.anchoredMargin).toBe(row.v4Margin)
      expect(row.anchorValue).toBe(row.v4Value)
      expect(row.anchorSource).toBe('v4')
      expect(entry.status).toBe('ok')
      expect(entry.comparisonStatus).toBeUndefined()
      expect(entry.inputs.pointEstimateAllowed).toBe(true)
    }
  })

  it('shows a margin in delivery exactly for each individually comparable v4 quote', () => {
    let comparable = 0
    let hidden = 0
    for (const [symbol, row] of Object.entries(summary)) {
      const expected = armComparable(v4[symbol], 'v4')
      expect(row.comparisonEligible, symbol).toBe(expected)
      if (expected) {
        expect(row.marginOfSafety, symbol).toBe(v4[symbol].marginOfSafety)
        comparable += 1
      } else {
        expect(row.marginOfSafety, symbol).toBeNull()
        hidden += 1
      }
    }
    expect(comparable + hidden).toBe(Object.keys(summary).length)
    expect(Object.keys(summary).sort()).toEqual(Object.keys(v4).sort())
  })

  it('pins the named samples from the remediation handoff', () => {
    expect(qualifiedRows.find((row) => row.symbol === 'NASDAQ:CMCSA')).toBeDefined()
    expect(summary['NASDAQ:CMCSA']).toMatchObject({ comparisonEligible: true, marginOfSafety: v4['NASDAQ:CMCSA'].marginOfSafety })
    expect(summary['HKSE:01109']).toMatchObject({ comparisonEligible: false, marginOfSafety: null })
    expect(summary['HKSE:01211']).toMatchObject({ comparisonEligible: false, marginOfSafety: null })
    expect(summary['NASDAQ:MSFT']).toMatchObject({ comparisonEligible: false, marginOfSafety: null })
    expect(summary['HKSE:00001'].comparisonEligible).toBe(false)
    expect(summary['HKSE:00001'].marginOfSafety).toBeNull()
    expect(PRODUCTION_SIGNAL_RULE.thresholds.v4Margin).toBe(0.1)
  })
})
