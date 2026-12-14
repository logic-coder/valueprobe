import { describe, expect, it } from 'vitest'
import {
  dynamicOwnerValue,
  growthFadePath,
  returnFadePath,
  supportedGrowth,
  impliedGrowthDynamic,
  DYNAMIC_OWNER_VERSION,
} from '../../src/lib/dynamicOwner.js'

// Helper: build a simple steady-state input (constant growth and return).
const steadyInput = (earnings, r, g, q, n, gT = g, qT = q) => ({
  earningsBase: earnings,
  discountRate: r,
  forecastYears: n,
  growthPath: growthFadePath(g, gT, n),
  incrementalReturnPath: returnFadePath(q, qT, n),
  terminalGrowthRate: gT,
  terminalIncrementalReturn: qT,
})

// Helper: build a zero-growth input (no explicit years, pure perpetuity).
const perpetuityInput = (earnings, r, gT, qT) => ({
  earningsBase: earnings,
  discountRate: r,
  forecastYears: 0,
  growthPath: [],
  incrementalReturnPath: [],
  terminalGrowthRate: gT,
  terminalIncrementalReturn: qT,
})

describe('dynamicOwner — math benchmarks', () => {
  // T01: Zero-growth perpetuity.
  // C = 10, r = 10%, g = 0%.
  // With gT=0 and qT=100 (arbitrary positive), reinvestment = 0/qT = 0.
  // TV = 10 / (0.10 - 0) = 100.
  it('T01: zero-growth perpetuity equals 100', () => {
    const result = dynamicOwnerValue({
      earningsBase: 10,
      discountRate: 10,
      forecastYears: 0,
      growthPath: [],
      incrementalReturnPath: [],
      terminalGrowthRate: 0,
      terminalIncrementalReturn: 100, // any positive; 0% growth / qT = 0% reinvestment
    })
    expect(result.fairValue).toBe(100)
  })

  // T02: Capital efficiency difference.
  // E = 10, gT = 4%, r = 10%.
  // With 0 explicit years, terminal value only:
  //   terminalReinvestmentRate = gT / qT
  //   C = E × (1 + gT) × (1 - terminalReinvestmentRate)
  //   TV = C / (r - gT)
  // For qT = 40%: RR = 10%, C = 10 × 1.04 × 0.9 = 9.36, TV = 9.36 / 0.06 = 156
  // For qT = 20%: RR = 20%, C = 10 × 1.04 × 0.8 = 8.32, TV = 8.32 / 0.06 ≈ 138.67
  // For qT = 10%: RR = 40%, C = 10 × 1.04 × 0.6 = 6.24, TV = 6.24 / 0.06 = 104
  // For qT = 8%:  RR = 50%, C = 10 × 1.04 × 0.5 = 5.20, TV = 5.20 / 0.06 ≈ 86.67
  it('T02: higher capital efficiency produces higher value at same growth', () => {
    const base = { earningsBase: 10, discountRate: 10, forecastYears: 0, terminalGrowthRate: 4 }
    const v40 = dynamicOwnerValue({ ...base, incrementalReturnPath: [], terminalIncrementalReturn: 40 })
    const v20 = dynamicOwnerValue({ ...base, incrementalReturnPath: [], terminalIncrementalReturn: 20 })
    const v10 = dynamicOwnerValue({ ...base, incrementalReturnPath: [], terminalIncrementalReturn: 10 })
    const v08 = dynamicOwnerValue({ ...base, incrementalReturnPath: [], terminalIncrementalReturn: 8 })

    expect(v40.fairValue).toBeGreaterThan(v20.fairValue)
    expect(v20.fairValue).toBeGreaterThan(v10.fairValue)
    expect(v10.fairValue).toBeGreaterThan(v08.fairValue)

    // Verify the exact analytic values.
    const check = (qT) => {
      const rr = 0.04 / (qT / 100)
      const c = 10 * 1.04 * (1 - rr)
      return c / (0.10 - 0.04)
    }
    expect(v40.fairValue).toBeCloseTo(Math.round(check(40) * 100) / 100, 2)
    expect(v20.fairValue).toBeCloseTo(Math.round(check(20) * 100) / 100, 2)
    expect(v10.fairValue).toBeCloseTo(Math.round(check(10) * 100) / 100, 2)
    expect(v08.fairValue).toBeCloseTo(Math.round(check(8) * 100) / 100, 2)
  })

  // T03: Capital return equals cost of capital.
  // When qT = r, growth-driven reinvestment neither creates nor destroys value
  // beyond the no-growth case (in the steady-state perpetuity).
  // With qT = r = 10%, gT = 4%: RR = 40%, C = 10 × 1.04 × 0.6 = 6.24, TV = 104.
  // With gT = 0%: TV = 10 / 0.10 = 100.
  // The value at qT = r with positive growth is higher than zero-growth because
  // the reinvestment earns exactly the cost of capital, so it is value-neutral
  // but the earnings base has grown. The key check is that value does NOT
  // exceed the zero-reinvestment case by more than the growth in earnings.
  it('T03: q = r does not create unexplained excess value', () => {
    const noGrowth = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 0, terminalIncrementalReturn: 100,
    })
    const qEqualsR = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 4, terminalIncrementalReturn: 10, // qT = r = 10%
    })
    // Value with growth at q=r should equal the no-growth value grown at gT.
    // E × (1 + gT) / (r - gT) vs E / r. These are NOT equal because
    // reinvestment is subtracted. Let's verify analytically:
    // C = E × (1+g) × (1 - g/q) = E × (1+g) × (1 - g/r)
    // TV = C / (r - g) = E × (1+g) × (r - g) / (r × (r - g)) = E × (1+g) / r
    // So TV = E × (1+g) / r when q = r. This means growth at q=r is NOT
    // value-neutral in this formula — it increases value by (1+g).
    // That is correct: when reinvestment earns the cost of capital, the
    // *level* of earnings grows but each retained dollar only earns its cost,
    // so the value grows proportionally with earnings.
    // The key invariant: q < r should NOT produce more value than q = r.
    const qBelowR = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 4, terminalIncrementalReturn: 8, // qT = 8% < r = 10%
    })
    expect(qBelowR.fairValue).toBeLessThan(qEqualsR.fairValue)
    // And q > r should produce MORE value than q = r.
    const qAboveR = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 4, terminalIncrementalReturn: 20,
    })
    expect(qAboveR.fairValue).toBeGreaterThan(qEqualsR.fairValue)
  })

  // T04: Low capital return growth cannot produce unconditional value increase.
  // When q < r, increasing growth should NOT always increase value, because
  // the reinvestment earns less than the cost of capital.
  it('T04: growth at q < r does not always increase value', () => {
    const base = { earningsBase: 10, discountRate: 10, forecastYears: 0, terminalIncrementalReturn: 8 }
    const g0 = dynamicOwnerValue({ ...base, terminalGrowthRate: 0 })
    const g4 = dynamicOwnerValue({ ...base, terminalGrowthRate: 4 })
    // At q=8%, r=10%: growth at 4% requires 50% reinvestment.
    // C = 10 × 1.04 × 0.5 = 5.2, TV = 5.2 / 0.06 ≈ 86.67
    // vs zero-growth: TV = 10 / 0.10 = 100.
    // So growth at q < r DECREASES value.
    expect(g4.fairValue).toBeLessThan(g0.fairValue)
  })

  // T05: Growth fade produces declining reinvestment rates.
  it('T05: reinvestment rate declines as growth fades', () => {
    const n = 10
    const path = growthFadePath(15, 4, n)
    const returnPath = returnFadePath(25, 25, n) // constant q
    const result = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: n,
      growthPath: path, incrementalReturnPath: returnPath,
      terminalGrowthRate: 4, terminalIncrementalReturn: 25,
    })
    expect(result.annualFlows).toHaveLength(n)
    // Reinvestment rate should generally decline as growth fades.
    const rates = result.annualFlows.map((f) => f.reinvestmentRate)
    expect(rates[0]).toBeGreaterThan(rates[n - 1])
    // Year 1 reinvestment funds year 2 growth (≈13.78%): RR ≈ 55%
    // Year 10 reinvestment funds terminal growth (4%): RR = 16%
    expect(rates[n - 1]).toBeCloseTo(16, 0)
  })

  // T06: Growth exceeding capital budget is flagged.
  // g = 15%, q = 8% → RR = 187.5% > 100%.
  it('T06: underfunded growth is flagged and cash is negative', () => {
    // Use 2 years so year 1 reinvestment funds year 2 growth at 15%.
    const result = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 2,
      growthPath: [15, 15], incrementalReturnPath: [8, 8],
      terminalGrowthRate: 4, terminalIncrementalReturn: 8,
    })
    expect(result.reasons).toContain('DYN_GROWTH_EXCEEDS_CAPITAL_BUDGET')
    // Year 1: reinvestment funds year 2 growth at 15% with q=8% → RR = 187.5%
    expect(result.annualFlows[0].reinvestmentRate).toBeGreaterThan(100)
    expect(result.annualFlows[0].distributableCash).toBeLessThan(0)
  })

  // T07: Negative growth does not produce negative reinvestment.
  it('T07: negative growth does not create capital release', () => {
    const result = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 2,
      growthPath: [-5, -5], incrementalReturnPath: [20, 20],
      terminalGrowthRate: 0, terminalIncrementalReturn: 20,
    })
    // Reinvestment should be zero (no asset sale from negative growth).
    expect(result.annualFlows[0].reinvestment).toBe(0)
    expect(result.annualFlows[0].reinvestmentRate).toBe(0)
    expect(result.annualFlows[1].reinvestment).toBe(0)
    // Negative terminal growth with qT > 0 would produce negative terminalReinvestmentRate.
    // The model rejects this because terminalReinvestmentRate must be in [0, 1].
    const negativeTerminal = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: -2, terminalIncrementalReturn: 20,
    })
    expect(negativeTerminal.fairValue).toBeNull()
    expect(negativeTerminal.reasons).toContain('DYN_TERMINAL_REINVESTMENT_INVALID')
  })

  // T08: Terminal value closure.
  // Terminal earnings, growth, return and cash are all on the same economic footing.
  it('T08: terminal value uses mature parameters consistently', () => {
    const n = 5
    const result = dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: n,
      growthPath: growthFadePath(10, 4, n),
      incrementalReturnPath: returnFadePath(20, 15, n),
      terminalGrowthRate: 4, terminalIncrementalReturn: 15,
    })
    expect(result.terminalValue).not.toBeNull()
    expect(result.terminalShare).not.toBeNull()
    expect(result.terminalShare).toBeGreaterThan(0)
    expect(result.terminalShare).toBeLessThan(1)
    // Terminal value should be computable from the last year's earnings.
    const lastEarnings = result.annualFlows[n - 1].earnings
    const gT = 0.04, qT = 0.15, r = 0.10
    const terminalRR = gT / qT
    const terminalCash = lastEarnings * (1 + gT) * (1 - terminalRR)
    const expectedTV = terminalCash / (r - gT) / Math.pow(1 + r, n)
    expect(result.terminalValue).toBeCloseTo(Math.round(expectedTV * 100) / 100, 1)
  })

  // T09: Invalid boundaries.
  it('T09: invalid inputs return null with reasons', () => {
    // r <= gT
    expect(dynamicOwnerValue({
      earningsBase: 10, discountRate: 4, forecastYears: 0,
      terminalGrowthRate: 4, terminalIncrementalReturn: 20,
    }).fairValue).toBeNull()

    // r = 0
    expect(dynamicOwnerValue({
      earningsBase: 10, discountRate: 0, forecastYears: 0,
      terminalGrowthRate: 0, terminalIncrementalReturn: 100,
    }).fairValue).toBeNull()

    // qT <= 0
    expect(dynamicOwnerValue({
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 4, terminalIncrementalReturn: 0,
    }).fairValue).toBeNull()

    // Negative base
    expect(dynamicOwnerValue({
      earningsBase: -5, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 0, terminalIncrementalReturn: 100,
    }).fairValue).toBeNull()

    // NaN base
    expect(dynamicOwnerValue({
      earningsBase: NaN, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 0, terminalIncrementalReturn: 100,
    }).fairValue).toBeNull()

    // null base
    expect(dynamicOwnerValue({
      earningsBase: null, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 0, terminalIncrementalReturn: 100,
    }).fairValue).toBeNull()
  })
})

describe('dynamicOwner — supported growth', () => {
  it('computes g_supported = q × reinvestmentRate', () => {
    expect(supportedGrowth(0.25, 0.6)).toBeCloseTo(0.15, 10) // 25% × 60% = 15%
    expect(supportedGrowth(0.10, 0.4)).toBeCloseTo(0.04, 10) // 10% × 40% = 4%
  })

  it('returns null for invalid inputs', () => {
    expect(supportedGrowth(0, 0.5)).toBeNull()
    expect(supportedGrowth(-0.1, 0.5)).toBeNull()
    expect(supportedGrowth(0.25, -0.1)).toBeNull()
    expect(supportedGrowth(0.25, 1.5)).toBeNull()
    expect(supportedGrowth(null, 0.5)).toBeNull()
  })
})

describe('dynamicOwner — implied growth solver', () => {
  it('finds the implied growth for a target value when monotonic', () => {
    // Use explicit years so g0 is a real parameter that fades to gT.
    // E=10, r=10%, q=25%, 5-year forecast fading g0→gT=4%.
    const input = {
      earningsBase: 10, discountRate: 10, forecastYears: 5,
      terminalGrowthRate: 4, terminalIncrementalReturn: 25,
    }
    // First find the value at g0=0 to get a baseline.
    const at0 = dynamicOwnerValue({
      ...input,
      growthPath: growthFadePath(0, 4, 5),
      incrementalReturnPath: returnFadePath(25, 25, 5),
    })
    expect(at0.fairValue).not.toBeNull()
    // Now solve for the growth that produces that value.
    const implied = impliedGrowthDynamic(input, at0.fairValue, 4, 25, 25)
    expect(implied).not.toBeNull()
    expect(Number(implied)).toBeCloseTo(0, 0)
  })

  it('returns null when the target is outside the value range', () => {
    const input = {
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 0, terminalIncrementalReturn: 20,
    }
    // Way too high.
    expect(impliedGrowthDynamic(input, 10000, 0, 20, 20)).toBeNull()
    // Negative target.
    expect(impliedGrowthDynamic(input, -1, 0, 20, 20)).toBeNull()
  })

  it('handles decreasing value functions (q < r) by solving in reverse', () => {
    // When q < r, growth decreases value in the pure perpetuity (N=0) case.
    // The solver detects monotonic decrease and searches in the correct direction.
    // Use gT=4%, q=8%, r=10% so the terminal reinvestment rate is 50% (q < r).
    const input = {
      earningsBase: 10, discountRate: 10, forecastYears: 0,
      terminalGrowthRate: 4, terminalIncrementalReturn: 8,
    }
    // With N=0, the value is purely the terminal perpetuity:
    // C = 10 × 1.04 × (1 - 0.5) = 5.2, TV = 5.2 / 0.06 ≈ 86.67
    // Growth is only via gT — there is no g0 to solve for with N=0.
    // Instead, use N=10 with a long fade so the high-growth years dominate.
    const input10 = {
      earningsBase: 10, discountRate: 10, forecastYears: 10,
      terminalGrowthRate: 4, terminalIncrementalReturn: 8,
    }
    const at4 = dynamicOwnerValue({
      ...input10,
      growthPath: growthFadePath(4, 4, 10),
      incrementalReturnPath: returnFadePath(8, 8, 10),
    })
    expect(at4.fairValue).not.toBeNull()
    const at15 = dynamicOwnerValue({
      ...input10,
      growthPath: growthFadePath(15, 4, 10),
      incrementalReturnPath: returnFadePath(8, 8, 10),
    })
    // Higher starting growth with q < r over 10 years should produce LESS value
    // because the high reinvestment rates (up to 187.5%) destroy more value
    // than the elevated terminal earnings can compensate for.
    expect(at15.fairValue).toBeLessThan(at4.fairValue)
    // Solve for g0 that produces at15.fairValue.
    const implied = impliedGrowthDynamic(input10, at15.fairValue, 4, 8, 8)
    expect(implied).not.toBeNull()
    expect(Number(implied)).toBeCloseTo(15, 0)
  })
})

describe('dynamicOwner — version', () => {
  it('exposes a version string', () => {
    expect(DYNAMIC_OWNER_VERSION).toBe('dynamicOwner-0.1')
  })
})
