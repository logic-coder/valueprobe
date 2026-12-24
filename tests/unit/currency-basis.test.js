import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { publishedValue } from '../../src/lib/policy.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const evidence = JSON.parse(readFileSync('docs/evidence/v4-product-consistency-2026-12-24/hk-reporting-currency-evidence.json', 'utf8'))
const raw = (symbol) => JSON.parse(readFileSync('public/data/' + symbol.replace(':', '-') + '.json', 'utf8'))
const CURRENCY = /^[A-Z]{3}$/

describe('four-layer currency basis (W3)', () => {
  it('gives every valued entry a sourced basis with one valuation currency and no residual conflict', () => {
    expect(valued.length).toBeGreaterThan(0)
    for (const entry of valued) {
      const basis = entry.inputs.currencyBasis
      expect(basis, entry.symbol).toBeTruthy()
      for (const layer of ['reporting', 'perShare', 'quote', 'valuation']) expect(CURRENCY.test(basis[layer]?.code), entry.symbol + ':' + layer).toBe(true)
      expect(basis.reporting.source, entry.symbol).toBeTruthy()
      expect(entry.inputs.reportingCurrency, entry.symbol).toBe(basis.reporting.code)
      expect(entry.inputs.unitBasis.reportingCurrency, entry.symbol).toBe(basis.reporting.code)
      expect(entry.inputs.rate.currency, entry.symbol).toBe(basis.valuation.code)
      expect(basis.valuation.code, entry.symbol).toBe(basis.reporting.code)
      expect(basis.valuation.source, entry.symbol).toBeTruthy()
      expect(basis.perShare.code, entry.symbol).toBe(entry.inputs.currency)
      expect(basis.perShare.fxToQuote, entry.symbol).toBe(entry.inputs.perShareFxToQuote)
      expect(basis.quote.asOf, entry.symbol).toBeTruthy()
    }
    expect(valued.filter((entry) => entry.inputs.reportingCurrency !== entry.inputs.unitBasis.reportingCurrency)).toHaveLength(0)
  })

  it('records all 44 originally-valued HK conclusions plus the extra refused HK row', () => {
    expect(evidence.entries).toHaveLength(45)
    expect(new Set(evidence.entries.map((entry) => entry.symbol)).size).toBe(45)
    expect(evidence.entries.find((entry) => entry.symbol === 'HKSE:03690').reportingCurrency).toBe('CNY')
    const counts = evidence.entries.reduce((acc, entry) => { acc[entry.reportingCurrency] = (acc[entry.reportingCurrency] || 0) + 1; return acc }, {})
    expect(counts).toEqual({ CNY: 33, HKD: 7, USD: 5 })
    for (const item of evidence.entries) {
      const snapshot = raw(item.symbol)
      expect(snapshot.reporting_currency, item.symbol).toBe(item.reportingCurrency)
      expect(snapshot.reporting_currency_source, item.symbol).toBe(item.sourceUrl)
      expect(item.sourceUrl).toMatch(/^https?:/)
      expect(item.basisNote, item.symbol).toBeTruthy()
    }
  })

  it('prices the verified HSBC USD statement basis instead of the old CNY fallback', () => {
    const hsbc = artifact.entries['HKSE:00005']
    expect(hsbc.status).toBe('ok')
    expect(hsbc.inputs.reportingCurrency).toBe('USD')
    expect(hsbc.inputs.currencyBasis.reporting.code).toBe('USD')
    expect(hsbc.inputs.currencyBasis.valuation.code).toBe('USD')
    expect(hsbc.inputs.rate.currency).toBe('USD')
    expect(hsbc.inputs.discountRate).toBe(10.98)
    expect(hsbc.inputs.terminalGrowthRate).toBe(4)
    expect(hsbc.value).toBe(92.61)
    expect(hsbc.inputs.unitBasis.reportingCurrency).toBe('USD')
  })

  it('fails closed when a HK reporting currency evidence field is missing', () => {
    const without = raw('HKSE:00005')
    delete without.reporting_currency
    delete without.reporting_currency_source
    const result = publishedValue(standardizeStock(without), { rates: artifact.rates, generatedAt: artifact.generatedAt })
    expect(result.status).toBe('refused')
    expect(result.reasons).toContain('UNIT_UNRECONCILED')
    expect(result.value).toBeNull()
    expect(result.marginOfSafety).toBeNull()
  })
})
