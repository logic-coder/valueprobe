import { describe, expect, it } from 'vitest'
import {
  earningsPathValue,
  cashPathValue,
  residualIncomePathValue,
  gapPct,
  candidateA,
} from '../../scripts/research/candidates/earningsCashPaths.mjs'
import { presentValue } from '../../src/lib/dcf.js'

describe('earningsPathValue — Path A (F07)', () => {
  it('computes value with derived payout from growth and funding ROE', () => {
    // E=10, r=10%, g=8%, fundingRoe=10% → payout = 1 - 8/10 = 0.2
    // reinvestedBase = 10 × 0.2 = 2
    // PV = presentValue(0, 10, 10, 8, 2, 2, 5, false)
    const result = earningsPathValue({
      earningsBase: 10, discountRate: 10, growth: 8, terminalGrowth: 2,
      years: 10, fundingRoe: 10,
    })
    expect(result.value).not.toBeNull()
    expect(result.payoutRate).toBeCloseTo(0.2, 4)
    expect(result.payoutSource).toBe('derived')
    expect(result.base).toBeCloseTo(2, 4)
    // Verify against direct computation
    const expected = presentValue(0, 10, 10, 8, 2, 2, 5, false).fairValue
    expect(result.value).toBeCloseTo(expected, 2)
  })

  it('assumes full payout when growth is zero', () => {
    const result = earningsPathValue({
      earningsBase: 10, discountRate: 10, growth: 0, terminalGrowth: 0,
      years: 10, fundingRoe: 15,
    })
    expect(result.payoutRate).toBe(1)
    expect(result.payoutSource).toBe('assumed-full')
    // Value = 10 / 0.10 = 100 (perpetuity)
    expect(result.value).toBeCloseTo(100, 0)
  })

  it('uses reported payout ratio when available', () => {
    const result = earningsPathValue({
      earningsBase: 10, discountRate: 10, growth: 5, terminalGrowth: 2,
      years: 10, fundingRoe: 15, payoutRatio: 0.5,
    })
    expect(result.payoutRate).toBeCloseTo(0.5, 4)
    expect(result.payoutSource).toBe('reported')
  })

  it('returns null for invalid inputs', () => {
    expect(earningsPathValue({ earningsBase: -1, discountRate: 10, growth: 5, terminalGrowth: 2, years: 10 }).value).toBeNull()
    expect(earningsPathValue({ earningsBase: 10, discountRate: 0, growth: 5, terminalGrowth: 2, years: 10 }).value).toBeNull()
    expect(earningsPathValue({ earningsBase: 10, discountRate: 10, growth: null, terminalGrowth: 2, years: 10 }).value).toBeNull()
  })
})

describe('cashPathValue — Path B (F07)', () => {
  it('discounts cash base directly without re-deducting reinvestment', () => {
    // cashBase=5, r=10%, g=8%, terminal=2%, years=10
    const result = cashPathValue({
      cashBase: 5, discountRate: 10, growth: 8, terminalGrowth: 2, years: 10,
    })
    expect(result.value).not.toBeNull()
    const expected = presentValue(0, 10, 10, 8, 5, 2, 5, false).fairValue
    expect(result.value).toBeCloseTo(expected, 2)
  })

  it('returns null for invalid inputs', () => {
    expect(cashPathValue({ cashBase: -1, discountRate: 10, growth: 5, terminalGrowth: 2, years: 10 }).value).toBeNull()
    expect(cashPathValue({ cashBase: 5, discountRate: 10, growth: 5, terminalGrowth: 2, years: 0 }).value).toBeNull()
  })
})

describe('residualIncomePathValue — Financial institutions (F07)', () => {
  it('computes residual income value with fade years', () => {
    const result = residualIncomePathValue({
      book: 20, earningsBase: 2, discountRate: 10, growth: 5,
      terminalGrowth: 2, years: 10, fadeYears: 15,
    })
    expect(result.value).not.toBeNull()
    expect(result.roe).not.toBeNull()
  })

  it('returns null for invalid inputs', () => {
    expect(residualIncomePathValue({ book: -1, earningsBase: 2, discountRate: 10, growth: 5, terminalGrowth: 2, years: 10 }).value).toBeNull()
  })
})

describe('gapPct — symmetric divergence (F07)', () => {
  it('computes symmetric percentage gap', () => {
    expect(gapPct(100, 50)).toBeCloseTo(66.6667, 2) // 200×50/150 = 66.67
    expect(gapPct(100, 100)).toBe(0)
    expect(gapPct(50, 100)).toBeCloseTo(66.6667, 2)
  })

  it('returns null for non-positive inputs', () => {
    expect(gapPct(0, 100)).toBeNull()
    expect(gapPct(-1, 100)).toBeNull()
    expect(gapPct(null, 100)).toBeNull()
  })
})

describe('candidateA — earnings primary with cash cross-validation (F07)', () => {
  it('uses earnings path as primary value', () => {
    const result = candidateA({
      earningsBase: 10, discountRate: 10, growth: 8, terminalGrowth: 2,
      years: 10, fundingRoe: 10, cashBase: 3,
    })
    expect(result.value).not.toBeNull()
    expect(result.earningsPath.value).toBe(result.value)
    expect(result.cashPath).not.toBeNull()
    expect(result.crossModelGapPct).not.toBeNull()
  })

  it('allows point estimate when paths agree', () => {
    // Both paths use same discount/growth/terminal; only the base differs.
    // earnings: base=10, payout=0.2 → reinvestedBase=2
    // cash: base=2 → same as reinvestedBase → same value → gap=0
    const result = candidateA({
      earningsBase: 10, discountRate: 10, growth: 8, terminalGrowth: 2,
      years: 10, fundingRoe: 10, cashBase: 2,
    })
    expect(result.crossModelGapPct).toBe(0)
    expect(result.pointEstimateAllowed).toBe(true)
  })

  it('disallows point estimate when paths disagree beyond threshold', () => {
    const result = candidateA({
      earningsBase: 10, discountRate: 10, growth: 8, terminalGrowth: 2,
      years: 10, fundingRoe: 10, cashBase: 20,
    }, 50)
    expect(result.crossModelGapPct).toBeGreaterThan(50)
    expect(result.pointEstimateAllowed).toBe(false)
  })

  it('handles missing cash path', () => {
    const result = candidateA({
      earningsBase: 10, discountRate: 10, growth: 8, terminalGrowth: 2,
      years: 10, fundingRoe: 10,
    })
    expect(result.value).not.toBeNull()
    expect(result.cashPath).toBeNull()
    expect(result.crossModelGapPct).toBeNull()
    // Point estimate allowed when no cash path to disagree with.
    expect(result.pointEstimateAllowed).toBe(true)
  })
})
