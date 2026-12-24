import { describe, expect, it } from 'vitest'
import { evaluateV4 as evaluateV4Raw } from '../../src/lib/valuationV4.js'
import { syntheticPrepared } from './helpers/prepared.js'
import { presentValue, fundingConsistentOwnerEarnings } from '../../src/lib/dcf.js'
import { dynamicOwnerValue, impliedGrowthDynamic } from '../../scripts/research/candidates/dynamicOwner.mjs'
import { earningsPathValue, cashPathValue, gapPct } from '../../scripts/research/candidates/earningsCashPaths.mjs'
import { assessIncrementalReturn, EVIDENCE_TIER } from '../../scripts/research/candidates/incrementalReturn.mjs'

// P3: Calculation consistency per section 16.2 of the design document.

const evaluateV4 = (stock, annual, options, units = {}) => evaluateV4Raw(syntheticPrepared(stock, annual, units), options)

const v3 = {
  status: 'ok', value: 30, price: 20,
  inputs: { base: 2, tangibleBook: 20, discountRate: 10, growth: 8, terminalGrowthRate: 2, years: 10, yearsOfTerminalGrowth: 5 },
}

const annual = [2, 4, 6].map((fcf, index) => ({
  date: `${2013 + index}-12-31`, eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: fcf,
  book_value_per_share: 20 + index * 2,
}))

describe('P3: 16.2 Calculation consistency', () => {
  // 1. Official valuation matches kernel recomputation with same parameters.
  it('official valuation matches kernel recomputation with same parameters', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const result = evaluateV4(stock, annual, { v3 })
    expect(result.status).toBe('ok')
    // Recompute with the same inputs from the result.
    const r = result.inputs.discountRate ?? 10
    const g = result.growth.start
    const base = result.inputs.base
    const terminal = v3.inputs.terminalGrowthRate
    const years = v3.inputs.years
    const expected = result.inputs.valuationPath === 'owner-funding-consistent'
      ? fundingConsistentOwnerEarnings({ base, fundingRoe: result.inputs.fundingRoe, growth: g, terminalGrowthRate: terminal, discountRate: r, years, yearsOfTerminalGrowth: v3.inputs.yearsOfTerminalGrowth }).fairValue
      : presentValue(0, years, r, g, base, terminal, v3.inputs.yearsOfTerminalGrowth, false).fairValue
    expect(result.value).toBeCloseTo(expected, 2)
  })

  // 2. Changing the quote does not change the intrinsic value.
  it('changing the quote does not change the intrinsic value', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const result1 = evaluateV4(stock, annual, { v3: { ...v3, price: 20 } })
    const result2 = evaluateV4(stock, annual, { v3: { ...v3, price: 100 } })
    expect(result1.value).toBe(result2.value)
  })

  // 3. Changing the quote does not change financial evidence quality.
  it('changing the quote does not change financial evidence quality', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const result1 = evaluateV4(stock, annual, { v3: { ...v3, price: 20 } })
    const result2 = evaluateV4(stock, annual, { v3: { ...v3, price: 100 } })
    expect(result1.route).toEqual(result2.route)
    expect(result1.reasons).toEqual(result2.reasons)
  })

  // 4. Reverse solver identifies no-solution cases.
  it('reverse solver identifies no-solution cases', () => {
    const input = {
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 0, terminalIncrementalReturn: 20,
    }
    // Target way too high — no growth rate can produce this.
    expect(impliedGrowthDynamic(input, 10000, 0, 20, 20)).toBeNull()
    // Negative target.
    expect(impliedGrowthDynamic(input, -1, 0, 20, 20)).toBeNull()
  })

  // 5. Every scenario in the value band uses valid economic parameters.
  it('value band scenarios all use valid economic parameters', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const result = evaluateV4(stock, annual, { v3 })
    expect(result.band.low).not.toBeNull()
    expect(result.band.mid).not.toBeNull()
    expect(result.band.high).not.toBeNull()
    expect(result.band.low).toBeLessThanOrEqual(result.band.mid)
    expect(result.band.mid).toBeLessThanOrEqual(result.band.high)
    expect(result.band.low).toBeGreaterThan(0)
  })

  // 6. Same economic interest produces consistent value after FX conversion.
  it('same economic interest produces consistent value regardless of listing venue', () => {
    const stockA = {
      financial_institution: false, classification_basis: 'industry',
      exchange_: 'SZSE', reporting_currency: 'CNY',
    }
    const stockH = {
      financial_institution: false, classification_basis: 'industry',
      exchange_: 'HKSE', reporting_currency: 'CNY',
    }
    const resultA = evaluateV4(stockA, annual, { v3 })
    const resultH = evaluateV4(stockH, annual, { v3 })
    expect(resultA.value).toBe(resultH.value)
  })

  // 7. dynamicOwner kernel T01-T09 math benchmarks are valid.
  it('dynamicOwner zero-growth perpetuity equals 100', () => {
    const result = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      growthPath: [], incrementalReturnPath: [],
      terminalGrowthRate: 0, terminalIncrementalReturn: 100,
    })
    expect(result.fairValue).toBe(100)
  })

  // 8. Earnings and cash paths produce computable divergence.
  it('earnings and cash paths produce computable divergence', () => {
    const earningsResult = earningsPathValue({
      earningsBase: 10, discountRate: 10, growth: 8, terminalGrowth: 2,
      years: 10, fundingRoe: 10,
    })
    const cashResult = cashPathValue({
      cashBase: 5, discountRate: 10, growth: 8, terminalGrowth: 2, years: 10,
    })
    expect(earningsResult.value).not.toBeNull()
    expect(cashResult.value).not.toBeNull()
    const gap = gapPct(earningsResult.value, cashResult.value)
    expect(gap).not.toBeNull()
    expect(gap).toBeGreaterThan(0)
  })

  // 9. Incremental return evidence tiering classifies correctly.
  it('incremental return evidence tiering produces valid tiers', () => {
    const cleanData = [
      { date: '2020', eps_without_nri: 5.0, book_value_per_share: 50 },
      { date: '2021', eps_without_nri: 5.5, book_value_per_share: 55 },
      { date: '2022', eps_without_nri: 6.0, book_value_per_share: 60 },
      { date: '2023', eps_without_nri: 6.5, book_value_per_share: 65 },
    ]
    const result = assessIncrementalReturn(cleanData)
    expect(Object.values(EVIDENCE_TIER)).toContain(result.tier)
    expect(result.tier).toBe(EVIDENCE_TIER.A)
  })
})