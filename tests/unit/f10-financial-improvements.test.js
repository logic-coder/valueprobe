import { describe, expect, it } from 'vitest'
import { evaluateV4 } from '../../src/lib/valuationV4.js'

// Helper: build annual rows for a bank.
const bankRows = (data) => data.map(([date, eps, bvps]) => ({
  date, eps_without_nri: eps, book_value_per_share: bvps,
}))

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

describe('F10: Financial institution residual income improvements', () => {
  // When the latest year ROE is below cost of equity, no extra fade years.
  it('does not grant excess ROE years when latest year is below cost of equity', () => {
    const stock = { financial_institution: true, classification_basis: 'industry' }
    // Bank with ROE declining below 10% in the latest year.
    // r = 10% (from risk-free + 6% premium, clamped to floor).
    const annual = bankRows([
      ['2019', 3.0, 20],   // ROE = 15%
      ['2020', 2.5, 22],   // ROE = 11.4%
      ['2021', 2.0, 24],   // ROE = 8.3% < r
      ['2022', 1.8, 25],   // ROE = 7.2% < r
      ['2023', 1.5, 26],   // ROE = 5.8% < r (latest)
    ])
    const result = evaluateV4(stock, annual, { v3: v3Base() })
    // The latest ROE is below r, so excessRoeYears should be 0.
    expect(result.inputs.excessRoeYears).toBe(0)
    expect(result.inputs.residualFadeYears).toBe(10) // default years, no extension
  })

  // When ROE has been consistently above cost, excess years are granted.
  it('grants excess ROE years when latest ROE is above cost of equity', () => {
    const stock = { financial_institution: true, classification_basis: 'industry' }
    const annual = bankRows([
      ['2019', 3.0, 20],   // ROE = 15%
      ['2020', 3.2, 22],   // ROE = 14.5%
      ['2021', 3.4, 24],   // ROE = 14.2%
      ['2022', 3.5, 26],   // ROE = 13.5%
      ['2023', 3.6, 28],   // ROE = 12.9% > r=10%
    ])
    const result = evaluateV4(stock, annual, { v3: v3Base() })
    expect(result.inputs.excessRoeYears).toBeGreaterThan(0)
    expect(result.inputs.residualFadeYears).toBeGreaterThan(10)
  })

  // Fiscal-year gaps break the excess ROE streak.
  it('breaks excess ROE streak on fiscal-year gaps > 2 years', () => {
    const stock = { financial_institution: true, classification_basis: 'industry' }
    const annual = bankRows([
      ['2015', 3.0, 20],   // ROE = 15% — old history with a gap
      ['2016', 3.1, 22],   // ROE = 14.1%
      // Gap: 2017-2020 missing (4-year gap)
      ['2021', 3.4, 28],   // ROE = 12.1%
      ['2022', 3.5, 30],   // ROE = 11.7%
      ['2023', 3.6, 32],   // ROE = 11.3% > r=10% (latest is above)
    ])
    const result = evaluateV4(stock, annual, { v3: v3Base() })
    // The latest is above r, but the gap breaks the streak.
    // Only 3 consecutive years (2021-2023) should count.
    expect(result.inputs.excessRoeYears).toBeLessThanOrEqual(3)
  })
})

describe('F09: Cross-listing consistency', () => {
  // Same issuer, same financials → same per-share value after FX conversion.
  // The v4ReportingCurrency function ensures both listings use the same
  // discount rate derived from the reporting currency, not the trading currency.
  it('uses reporting currency (not trading currency) for discount rate', () => {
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
    const resultA = evaluateV4(stockA, annual, { v3 })
    const resultH = evaluateV4(stockH, annual, { v3 })
    // Both should produce the same value because they share financials.
    expect(resultA.value).toBe(resultH.value)
    expect(resultA.status).toBe('ok')
    expect(resultH.status).toBe('ok')
  })
})
