import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { publishedValue } from '../../src/lib/policy.js'
import { toStock } from '../../src/lib/stockRecord.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const entries = Object.values(artifact.entries)
const refused = entries.filter((entry) => entry.status === 'refused')
const snapshot = (symbol) => JSON.parse(readFileSync('public/data/' + symbol.replace(':', '-') + '.json', 'utf8'))
const NUMERIC_VALUATION_FIELDS = [
  'value', 'band', 'terminalShare', 'cash', 'marginOfSafety',
  'scenarioMarginOfSafety', 'extendedBand', 'reverseGrowthRate', 'reverseLow',
  'reverseHigh', 'reverseRoe',
]

describe('refused published entries have no valuation result', () => {
  it('every refused artifact entry clears all top-level valuation outputs', () => {
    expect(refused.length).toBeGreaterThan(0)
    for (const entry of refused) {
      expect(entry.status, entry.symbol).toBe('refused')
      expect(entry.value, entry.symbol).toBeNull()
      expect(entry.band, entry.symbol).toBeNull()
      expect(entry.terminalShare, entry.symbol).toBeNull()
      expect(entry.cash, entry.symbol).toBeNull()
      expect(entry.marginOfSafety, entry.symbol).toBeNull()
      expect(entry.scenarioMarginOfSafety, entry.symbol).toBeUndefined()
      expect(entry.extendedBand, entry.symbol).toBeUndefined()
      for (const field of NUMERIC_VALUATION_FIELDS) expect(Number.isFinite(entry[field]), entry.symbol + ':' + field).toBe(false)
    }
  })

  it('blocks the former 17 v3-margin leaks at their source', () => {
    const baseline = JSON.parse(readFileSync('docs/evidence/v4-product-consistency-2026-12-24/baseline.json', 'utf8'))
    expect(baseline.metrics.refused.leakedMargin).toBe(17)
    expect(baseline.metrics.refused.leakedSymbols).toContain('HKSE:03690')
    for (const symbol of baseline.metrics.refused.leakedSymbols) {
      const raw = snapshot(symbol)
      const value = publishedValue(toStock(raw), raw.financials?.annual, { rates: artifact.rates, generatedAt: artifact.generatedAt })
      expect(value.status, symbol).toBe('refused')
      for (const field of NUMERIC_VALUATION_FIELDS) expect(Number.isFinite(value[field]), symbol + ':' + field).toBe(false)
      expect(value.reasons.length, symbol).toBeGreaterThan(0)
      expect(value.inputs, symbol).toBeTruthy()
    }
  })
})
