import { describe, expect, it } from 'vitest'
import { assessIncrementalReturn, EVIDENCE_TIER } from '../../scripts/research/candidates/incrementalReturn.mjs'

// Helper: build annual rows with eps_without_nri and book_value_per_share.
const rows = (data) => data.map(([date, eps, bvps]) => ({ date, eps_without_nri: eps, book_value_per_share: bvps }))

describe('assessIncrementalReturn — evidence tiering (F06)', () => {
  // Tier A: Clean data — stable book growth, positive earnings growth.
  it('classifies clean stable-growth data as tier A', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 50],
      ['2021', 5.5, 55],
      ['2022', 6.0, 60],
      ['2023', 6.5, 65],
    ]))
    expect(result.tier).toBe(EVIDENCE_TIER.A)
    expect(result.incrementalRoe).not.toBeNull()
    // ΔEPS = 1.5, ΔBook = 15 → 10%
    expect(result.incrementalRoe).toBeCloseTo(10, 2)
    expect(result.reasons).toHaveLength(0)
  })

  // Tier B: One book-value discontinuity.
  it('classifies data with one discontinuity as tier B', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 50],
      ['2021', 5.5, 55],
      ['2022', 6.0, 85],   // >50% jump
      ['2023', 7.0, 90],
    ]))
    expect(result.tier).toBe(EVIDENCE_TIER.B)
    expect(result.incrementalRoe).not.toBeNull()
  })

  // Negative increment preserved (not discarded).
  it('preserves negative earnings increment as tier B', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 6.0, 50],
      ['2021', 5.5, 55],
      ['2022', 5.0, 60],
      ['2023', 4.5, 65],
    ]))
    // Book grew 50→65 = 15, EPS fell 6→4.5 = -1.5 → increment = -10%
    expect(result.tier).toBe(EVIDENCE_TIER.B)
    expect(result.incrementalRoe).not.toBeNull()
    expect(result.incrementalRoe).toBeLessThan(0)
    expect(result.reasons).toContain('INC_NEGATIVE_INCREMENT_PRESERVED')
  })

  // Book decline (buyback) → tier C, fall back to level ROE.
  it('classifies book decline as tier C and returns level ROE', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 50],
      ['2021', 5.5, 45],
      ['2022', 6.0, 40],
      ['2023', 6.5, 35],
    ]), { levelRoe: 20 })
    // Book declined 50→35 (buybacks). Cannot compute meaningful increment.
    expect(result.tier).toBe(EVIDENCE_TIER.C)
    expect(result.incrementalRoe).toBe(20) // falls back to level ROE
    expect(result.reasons).toContain('INC_BOOK_NOT_COMPARABLE')
  })

  // Book stagnation → tier C.
  it('classifies book stagnation as tier C', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 50],
      ['2021', 5.5, 50.5],
      ['2022', 6.0, 51],
      ['2023', 6.5, 51.5],
    ]), { levelRoe: 15 })
    // Book barely changed (50→51.5, <5% of 50)
    expect(result.tier).toBe(EVIDENCE_TIER.C)
    expect(result.reasons).toContain('INC_BOOK_NOT_COMPARABLE')
  })

  // Tier D: Extreme book change.
  it('classifies extreme book change as tier D', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 100],
      ['2021', 5.5, 110],
      ['2022', 6.0, 120],
      ['2023', 6.5, 25],   // 75% drop — likely split/restructuring
    ]))
    expect(result.tier).toBe(EVIDENCE_TIER.D)
    expect(result.incrementalRoe).toBeNull()
  })

  // Tier D: Near-zero book value.
  it('classifies near-zero book as tier D', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 50],
      ['2021', 5.5, 8],
      ['2022', 6.0, 6],
      ['2023', 6.5, 4],   // min book < 10% of first book (50*0.1=5)
    ]))
    expect(result.tier).toBe(EVIDENCE_TIER.D)
    expect(result.incrementalRoe).toBeNull()
  })

  // Tier D: Multiple book-value discontinuities.
  it('classifies multiple discontinuities as tier D', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 50],
      ['2021', 5.5, 90],   // jump
      ['2022', 6.0, 60],
      ['2023', 6.5, 110],  // another jump
    ]))
    expect(result.tier).toBe(EVIDENCE_TIER.D)
    expect(result.incrementalRoe).toBeNull()
  })

  // Tier D: Absurdly high increment (>100%).
  it('caps absurdly high increment and marks as tier D', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 1.0, 100],
      ['2021', 3.0, 105],
      ['2022', 8.0, 110],
      ['2023', 20.0, 115],  // ΔEPS=19, ΔBook=15 → 126.7%
    ]))
    expect(result.tier).toBe(EVIDENCE_TIER.D)
    expect(result.incrementalRoe).toBe(100) // capped
    expect(result.reasons).toContain('INC_ABSURDLY_HIGH')
  })

  // Tier C: Insufficient history.
  it('returns tier C for insufficient history', () => {
    const result = assessIncrementalReturn(rows([
      ['2022', 6.0, 60],
      ['2023', 6.5, 65],
    ]))
    expect(result.tier).toBe(EVIDENCE_TIER.C)
    expect(result.incrementalRoe).toBeNull()
    expect(result.reasons).toContain('INC_INSUFFICIENT_HISTORY')
  })

  // Very low positive increment is preserved.
  it('preserves very low positive increment', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.00, 50],
      ['2021', 5.03, 55],
      ['2022', 5.06, 60],
      ['2023', 5.09, 65],
    ]))
    // ΔEPS = 0.09, ΔBook = 15 → 0.6%
    expect(result.tier).toBe(EVIDENCE_TIER.A)
    expect(result.incrementalRoe).not.toBeNull()
    expect(result.incrementalRoe).toBeCloseTo(0.6, 2)
    expect(result.incrementalRoe).toBeGreaterThanOrEqual(0)
  })

  // Observation: increment below cost of equity.
  it('flags when increment is below cost of equity', () => {
    const result = assessIncrementalReturn(rows([
      ['2020', 5.0, 50],
      ['2021', 5.3, 55],
      ['2022', 5.6, 60],
      ['2023', 5.9, 65],
    ]), { levelRoe: 12, discountRate: 10 })
    // ΔEPS = 0.9, ΔBook = 15 → 6% < r=10%
    expect(result.incrementalRoe).toBeCloseTo(6, 2)
    expect(result.observations.some((o) => o.includes('below cost of equity'))).toBe(true)
  })

  // Empty input.
  it('returns tier C for empty input', () => {
    const result = assessIncrementalReturn([])
    expect(result.tier).toBe(EVIDENCE_TIER.C)
    expect(result.incrementalRoe).toBeNull()
  })

  // Null input.
  it('handles null input gracefully', () => {
    const result = assessIncrementalReturn(null)
    expect(result.tier).toBe(EVIDENCE_TIER.C)
    expect(result.incrementalRoe).toBeNull()
  })
})
