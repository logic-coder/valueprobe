import { describe, expect, it } from 'vitest'
import { priceFromMatureCash, requiredMatureCash } from '../../src/lib/quoteReverse'

const SPCX = { price: 132.01, shares: 13581063709, requiredReturn: 11, matureGrowth: 2 }
const ANT = { price: 126, shares: 13366642274, requiredReturn: 11, matureGrowth: 2 }

describe('requiredMatureCash', () => {
  it('reproduces the hand-checked SpaceX and Anthropic cases', () => {
    // 2026-12-06 handoff: 11% required return, 2% mature nominal growth, no
    // extra distributable cash and no transition cash. Year 6 is the first
    // mature year after five transition years.
    const spacex6 = requiredMatureCash({ ...SPCX, years: 5 })
    const spacex11 = requiredMatureCash({ ...SPCX, years: 10 })
    expect(spacex6.requiredCash / 1e9).toBeCloseTo(271.9, 1)
    expect(spacex11.requiredCash / 1e9).toBeCloseTo(458.2, 1)
    const anthropic6 = requiredMatureCash({ ...ANT, years: 5 })
    const anthropic11 = requiredMatureCash({ ...ANT, years: 10 })
    expect(anthropic6.requiredCash / 1e9).toBeCloseTo(255.4, 1)
    expect(anthropic11.requiredCash / 1e9).toBeCloseTo(430.4, 1)
  })

  it('round-trips: discounting the required cash back reproduces the quote', () => {
    for (const years of [0, 3, 5, 10, 20]) {
      const solved = requiredMatureCash({ ...SPCX, years })
      expect(priceFromMatureCash({ ...SPCX, years, requiredCash: solved.requiredCash })).toBeCloseTo(SPCX.price, 6)
    }
  })

  it('raises the requirement when the quote, the share count or the funding need rises', () => {
    const base = requiredMatureCash({ ...SPCX, years: 5 }).requiredCash
    expect(requiredMatureCash({ ...SPCX, years: 5, price: 150 }).requiredCash).toBeGreaterThan(base)
    expect(requiredMatureCash({ ...SPCX, years: 5, shares: SPCX.shares * 1.1 }).requiredCash).toBeGreaterThan(base)
    // Negative transition cash is a funding need borne by existing holders.
    expect(requiredMatureCash({ ...SPCX, years: 5, transitionCashPv: -5e10 }).requiredCash).toBeGreaterThan(base)
    expect(requiredMatureCash({ ...SPCX, years: 5, distributableCashPv: 5e10 }).requiredCash).toBeLessThan(base)
    expect(requiredMatureCash({ ...SPCX, years: 5, transitionCashPv: 5e10 }).requiredCash).toBeLessThan(base)
  })

  it('reports that no positive mature cash is needed once earlier cash covers the quote', () => {
    const covered = requiredMatureCash({ ...SPCX, years: 5, distributableCashPv: 2e12 })
    expect(covered).toMatchObject({ requiredCash: 0, covered: true, reason: null })
    expect(covered.equityValue).toBeCloseTo(SPCX.price * SPCX.shares, 2)
  })

  it('has no solution when the required return does not exceed mature growth', () => {
    expect(requiredMatureCash({ ...SPCX, years: 5, requiredReturn: 2, matureGrowth: 2 })).toMatchObject({ requiredCash: null, reason: 'no-solution' })
    expect(requiredMatureCash({ ...SPCX, years: 5, requiredReturn: 1, matureGrowth: 3 }).reason).toBe('no-solution')
    expect(priceFromMatureCash({ ...SPCX, years: 5, requiredCash: 1e11, requiredReturn: 2, matureGrowth: 2 })).toBeNull()
  })

  it('rejects unusable inputs instead of guessing', () => {
    expect(requiredMatureCash({ ...SPCX, years: 5, price: 0 }).reason).toBe('price')
    expect(requiredMatureCash({ ...SPCX, years: 5, price: null }).reason).toBe('price')
    expect(requiredMatureCash({ ...SPCX, years: 5, shares: 0 }).reason).toBe('shares')
    expect(requiredMatureCash({ ...SPCX, years: -1 }).reason).toBe('years')
    expect(requiredMatureCash({ ...SPCX, years: 2.5 }).reason).toBe('years')
    expect(requiredMatureCash({ ...SPCX, years: 5, requiredReturn: '' }).reason).toBe('rate')
    expect(requiredMatureCash()).toMatchObject({ requiredCash: null, reason: 'price' })
  })

  it('rejects invalid cash assumptions and discount factors outside the usable range', () => {
    const input = { ...SPCX, years: 5 }
    expect(requiredMatureCash({ ...input, requiredReturn: -150, matureGrowth: -200 }).reason).toBe('rate')
    expect(requiredMatureCash({ ...input, transitionCashPv: 'invalid' }).reason).toBe('cash')
    expect(requiredMatureCash({ ...input, distributableCashPv: -1 }).reason).toBe('cash')
    expect(requiredMatureCash({ ...input, years: 100000 }).reason).toBe('range')
    expect(requiredMatureCash({ ...input, transitionCashPv: '' })).toEqual(requiredMatureCash(input))
  })
})
