import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { publishedValue } from '../../src/lib/policy.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { V4_POLICY } from '../../src/lib/valuationV4.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const evidence = JSON.parse(readFileSync('docs/evidence/v4-product-consistency-2026-12-24/hk-reporting-currency-evidence.json', 'utf8'))
const raw = (symbol) => JSON.parse(readFileSync('public/data/' + symbol.replace(':', '-') + '.json', 'utf8'))
const CURRENCY = /^[A-Z]{3}$/

describe('four-layer currency basis (W3)', () => {
  it('derives valuation from the actual per-share amount currency and records the conversion path', () => {
    expect(valued.length).toBeGreaterThan(0)
    for (const entry of valued) {
      const basis = entry.inputs.currencyBasis
      expect(basis, entry.symbol).toBeTruthy()
      for (const layer of ['reporting', 'perShare', 'quote', 'valuation']) expect(CURRENCY.test(basis[layer]?.code), entry.symbol + ':' + layer).toBe(true)
      expect(basis.reporting.source, entry.symbol).toBeTruthy()
      expect(basis.reporting.evidenceStatus, entry.symbol).toBeTruthy()
      expect(entry.inputs.reportingCurrency, entry.symbol).toBe(basis.reporting.code)
      expect(entry.inputs.unitBasis.reportingCurrency, entry.symbol).toBe(basis.reporting.code)
      expect(entry.inputs.rate.currency, entry.symbol).toBe(basis.valuation.code)
      expect(basis.valuation.code, entry.symbol).toBe(entry.inputs.currency)
      expect(basis.valuation.code, entry.symbol).toBe(entry.inputs.unitBasis.perShareCurrency)
      expect(basis.valuation.code, entry.symbol).toBe(basis.perShare.code)
      expect(basis.valuation.source, entry.symbol).toBe('standardized-per-share-currency')
      expect(entry.inputs.valuationCurrency, entry.symbol).toBe(basis.valuation.code)
      expect(entry.inputs.unitBasis.perShareCurrency, entry.symbol).toBe(basis.perShare.code)
      expect(basis.perShare.fxToQuote, entry.symbol).toBeTruthy()
      expect(CURRENCY.test(basis.perShare.originalCode), entry.symbol).toBe(true)
      expect(basis.quote.asOf, entry.symbol).toBeTruthy()
    }
    expect(valued.filter((entry) => entry.inputs.currencyBasis.valuation.code !== entry.inputs.unitBasis.perShareCurrency)).toHaveLength(0)
  })

  it('keeps the actual CNY to HKD conversion instead of relabelling HKD amounts as CNY or USD', () => {
    const hsbc = artifact.entries['HKSE:00005']
    expect(hsbc.status).toBe('ok')
    expect(hsbc.inputs.reportingCurrency).toBe('USD')
    expect(hsbc.inputs.currencyBasis.reporting.code).toBe('USD')
    expect(hsbc.inputs.currencyBasis.reporting.period).toBe('FY2025')
    expect(hsbc.inputs.currencyBasis.valuation.code).toBe('HKD')
    expect(hsbc.inputs.currencyBasis.perShare).toMatchObject({ code: 'HKD', originalCode: 'CNY', fxToQuote: 1.1688 })
    expect(hsbc.inputs.currencyBasis.perShare.conversion.stage).toBe('snapshot-provider')
    expect(hsbc.inputs.currencyBasis.perShare.conversion.appliedByStandardize).toBe(false)
    expect(hsbc.inputs.rate.currency).toBe('HKD')
    expect(hsbc.inputs.rate.source).toBe('usd_proxy')
    expect(hsbc.inputs.rate.proxy).toBe('USD')
    const requiredReturn = hsbc.inputs.rate.yieldPct + hsbc.inputs.rate.equityPremium
    expect(hsbc.inputs.rate.equityPremium).toBe(V4_POLICY.equityPremium)
    expect(hsbc.inputs.discountRate).toBeCloseTo(Math.max(V4_POLICY.discountFloor, Math.min(V4_POLICY.discountMax, requiredReturn)), 4)
    expect(hsbc.inputs.terminalGrowthRate).toBe(4)
    expect(hsbc.value).toBeGreaterThan(0)
    expect(hsbc.inputs.unitBasis.reportingCurrency).toBe('USD')
    const tsm = artifact.entries['NYSE:TSM']
    expect(tsm.inputs.currencyBasis.reporting.code).toBe('TWD')
    expect(tsm.inputs.currencyBasis.valuation.code).toBe('USD')
    expect(tsm.inputs.rate.currency).toBe('USD')
  })

  it('keeps all 45 HK currency conclusions while the v3-facing field remains historical', () => {
    expect(evidence.entries).toHaveLength(45)
    expect(new Set(evidence.entries.map((entry) => entry.symbol)).size).toBe(45)
    const counts = evidence.entries.reduce((acc, entry) => { acc[entry.reportingCurrency] = (acc[entry.reportingCurrency] || 0) + 1; return acc }, {})
    expect(counts).toEqual({ CNY: 33, HKD: 7, USD: 5 })
    for (const item of evidence.entries) {
      const snapshot = raw(item.symbol)
      expect(snapshot.statement_currency, item.symbol).toBe(item.reportingCurrency)
      expect(snapshot.statement_currency_evidence.sourceUrl, item.symbol).toBe(item.sourceUrl)
      expect(snapshot.reporting_currency, item.symbol).toBeNull()
      expect(snapshot.reporting_currency_source, item.symbol).toBeNull()
      expect(item.sourceUrl).toMatch(/^https?:/)
      expect(item.basisNote, item.symbol).toBeTruthy()
      expect(item.sourceType, item.symbol).toBeTruthy()
      expect(item.sourceTier, item.symbol).toBeTruthy()
    }
  })

  it('fails closed when the statement evidence is missing, rather than pretending an amount currency', () => {
    const without = raw('HKSE:00005')
    delete without.statement_currency
    delete without.statement_currency_evidence
    const result = publishedValue(standardizeStock(without), { rates: artifact.rates, generatedAt: artifact.generatedAt })
    expect(result.status).toBe('refused')
    expect(result.reasons).toContain('UNIT_UNRECONCILED')
    expect(result.value).toBeNull()
    expect(result.marginOfSafety).toBeNull()
  })
})
