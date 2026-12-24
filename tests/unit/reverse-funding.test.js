import { describe, expect, it } from 'vitest'
import { fundingConsistentOwnerEarnings, impliedOwnerGrowth } from '../../src/lib/dcf.js'

const counterexample = { base: 10, fundingRoe: 3.9, discountRate: 10, terminalGrowthRate: 4, years: 10, yearsOfTerminalGrowth: 10 }

describe('owner reverse solver — forward funding check (W5)', () => {
  it('rejects the review counterexample instead of reporting a solved growth', () => {
    const forward = fundingConsistentOwnerEarnings({ ...counterexample, growth: 1 })
    expect(forward.externalFunding).toBe(true)
    expect(forward.externalEquityPv).toBeCloseTo(2.45, 2)
    const reverse = impliedOwnerGrowth({ ...counterexample, price: forward.rawFairValue })
    expect(reverse.status).toBe('funding-required')
    expect(reverse.growth).toBeNull()
    expect(reverse.candidateGrowth).toBe('1.00')
    expect(reverse.externalEquityPv).toBeCloseTo(forward.externalEquityPv, 2)
    expect(reverse.externalEquityPv).toBeGreaterThan(0)
  })

  it('keeps a feasible root solved and proves its forward round-trip', () => {
    const common = { base: 10, fundingRoe: 20, discountRate: 10, terminalGrowthRate: 3, years: 10, yearsOfTerminalGrowth: 10 }
    for (const growth of [0, 2, 5, 10, 15, 19]) {
      const target = fundingConsistentOwnerEarnings({ ...common, growth }).rawFairValue
      const reverse = impliedOwnerGrowth({ ...common, price: target })
      expect(reverse.status).toBe('solved')
      const forward = fundingConsistentOwnerEarnings({ ...common, growth: Number(reverse.growth) })
      expect(forward.externalFunding).toBe(false)
      expect(Math.abs(forward.rawFairValue - target)).toBeLessThan(Math.max(0.01, target * 1e-8))
    }
  })

  it('reserves existing non-solved statuses', () => {
    const common = { base: 10, fundingRoe: 20, discountRate: 10, terminalGrowthRate: 3, years: 10, yearsOfTerminalGrowth: 10 }
    const target = fundingConsistentOwnerEarnings({ ...common, growth: 10 }).rawFairValue
    expect(impliedOwnerGrowth({ ...common, price: target * 100 }).status).toBe('outside')
    expect(impliedOwnerGrowth({ ...common, price: target, years: 0, yearsOfTerminalGrowth: 0 }).status).toBe('flat')
  })
})
