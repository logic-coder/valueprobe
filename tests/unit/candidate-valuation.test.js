import { describe, expect, it } from 'vitest'
import { candidateGrowth } from '../../src/lib/candidateValuation.js'
import { randomOrder } from '../../scripts/research/valuation-diagnostics-lib.mjs'

const input = { growth10: 20, growth5: 25, hasPositiveBase: true, sustainableGrowth: 12 }

describe('candidateGrowth', () => {
  it('selects reproducible random samples', () => {
    const symbols = ['A', 'B', 'C', 'D', 'E']
    expect(randomOrder(symbols, '766f29')).toEqual(randomOrder(symbols, '766f29'))
    expect([...randomOrder(symbols, '766f29')].sort()).toEqual(symbols)
  })

  it('stress-caps growth when payout is unknown', () => {
    expect(candidateGrowth(input).adopted).toBe(4)
    expect(candidateGrowth(input).stressOnly).toBe(true)
  })

  it('does not raise an already slower official rate', () => {
    expect(candidateGrowth({ ...input, growth10: 1, growth5: 2, sustainableGrowth: 12 }).adopted).toBe(1)
  })

  it('keeps observed-payout and financial rules unchanged', () => {
    expect(candidateGrowth({ ...input, payoutRatio: 0.5 }).adopted).toBe(12)
    expect(candidateGrowth({ ...input, financial: true }).adopted).toBe(15)
  })
})
