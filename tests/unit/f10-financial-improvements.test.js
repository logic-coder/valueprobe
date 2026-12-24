import { describe, expect, it } from 'vitest'
import { evaluateV4 as evaluateV4Raw } from '../../src/lib/valuationV4.js'
import { syntheticPrepared } from './helpers/prepared.js'

const evaluateV4 = (stock, annual, options, units = {}) => evaluateV4Raw(syntheticPrepared(stock, annual, units), options)

// Helper: build a minimal v3 result matching the expected input shape.
const v3Base = (overrides = {}) => ({
  status: 'ok',
  value: 10,
  band: { low: 8, mid: 10, high: 12 },
  inputs: {
    base: 2,
    tangibleBook: 20,
    discountRate: 10,
    growth: 5,
    terminalGrowthRate: 2,
    years: 10,
    yearsOfTerminalGrowth: 5,
    ...overrides,
  },
  reasons: [],
  price: 5,
})

describe('F09: Cross-listing consistency', () => {
  // Same issuer, same standardized currency → same per-share value. The reporting
  // label and the listing venue do not change the currency of the amounts discounted.
  it('uses standardized amount currency, not listing venue or reporting label', () => {
    // A mainland issuer listed in both Shanghai and Hong Kong reports in CNY.
    // Both listings should use the same CNY-based discount rate.
    const stockA = {
      financial_institution: false,
      classification_basis: 'industry',
      exchange_: 'SZSE',
      reporting_currency: 'CNY',
    }
    const stockH = {
      financial_institution: false,
      classification_basis: 'industry',
      exchange_: 'HKSE',
      reporting_currency: 'CNY',
    }
    const annual = [
      { date: '2021-12', eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: 2, book_value_per_share: 20 },
      { date: '2022-12', eps_without_nri: 2.2, revenue_per_share: 11, free_cash_flow_per_share: 2.2, book_value_per_share: 22 },
      { date: '2023-12', eps_without_nri: 2.4, revenue_per_share: 12, free_cash_flow_per_share: 2.4, book_value_per_share: 24 },
    ]
    const v3 = v3Base({ growth: 5, eps: 2.4, tangibleBook: 24, years: 10 })
    const resultA = evaluateV4(stockA, annual, { v3 }, { perShareCurrency: 'CNY' })
    const resultH = evaluateV4(stockH, annual, { v3 }, { perShareCurrency: 'CNY' })
    // Both should produce the same value because they share financials.
    expect(resultA.value).toBe(resultH.value)
    expect(resultA.status).toBe('ok')
    expect(resultH.status).toBe('ok')
  })
})