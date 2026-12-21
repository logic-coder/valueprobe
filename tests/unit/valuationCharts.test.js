import { describe, expect, it } from 'vitest'
import { buildAnnualComparison, seriesSegments, valueAxis } from '../../src/lib/valuationCharts'

describe('valuation chart annual comparison', () => {
  it('aligns both series by fiscal year and leaves missing observations as holes', () => {
    const eps = [['2025-12-31', '1.00'], ['2024-12-31', '0.98'], ['2022-12-31', '0.96'], ['bad-date', 9], ['2023-12-31', '']]
    const cash = [{ date: '2025-12', value: '5.03' }, { date: '2023-12', value: 1.5 }, { date: '2021-12', value: 4 }, { date: '2024-12', value: null }]
    expect(buildAnnualComparison(eps, cash, 4)).toEqual([
      { year: 2022, period: '2022-12-31', eps: 0.96, cash: null },
      { year: 2023, period: '2023-12', eps: null, cash: 1.5 },
      { year: 2024, period: '2024-12-31', eps: 0.98, cash: null },
      { year: 2025, period: '2025-12-31', eps: 1, cash: 5.03 },
    ])
  })

  it('returns no rows for empty or unusable input and accepts numeric strings', () => {
    expect(buildAnnualComparison([], null, 10)).toEqual([])
    expect(buildAnnualComparison([['2024', '1.2'], ['2023', 'x']], [], 10)).toEqual([
      { year: 2024, period: '2024', eps: 1.2, cash: null },
    ])
  })

  it('splits series segments at missing years and keeps zero as an observation', () => {
    const rows = buildAnnualComparison([['2020', 1], ['2021', 0], ['2023', 3], ['2024', null], ['2025', 5]], [], 10)
    expect(seriesSegments(rows, 'eps')).toEqual([
      [{ index: 0, value: 1 }, { index: 1, value: 0 }],
      [{ index: 3, value: 3 }],
      [{ index: 5, value: 5 }],
    ])
    expect(seriesSegments([{ eps: 1 }, { eps: null }, { eps: 2 }], 'eps')).toEqual([
      [{ index: 0, value: 1 }], [{ index: 2, value: 2 }],
    ])
  })
})

describe('valuation chart value axis', () => {
  it('always includes a labelled zero and gives evenly rounded ticks', () => {
    expect(valueAxis([8.93, 10.72, 9.95, 9.57, 0])).toEqual({ min: 0, max: 15, step: 5, ticks: [0, 5, 10, 15] })
    expect(valueAxis([-12, -3, 4])).toEqual({ min: -15, max: 5, step: 5, ticks: [-15, -10, -5, 0, 5] })
  })

  it('handles a zero-only or empty series without dividing by zero', () => {
    expect(valueAxis([0, 0])).toEqual({ min: 0, max: 1, step: 1, ticks: [0, 1] })
    expect(valueAxis([null, '', Number.NaN])).toBeNull()
  })

  it('keeps small per-share values exact enough for their axis labels', () => {
    const axis = valueAxis([0.96, 5.03])
    expect(axis.ticks[0]).toBe(0)
    expect(axis.ticks.at(-1)).toBeGreaterThanOrEqual(5.03)
    expect(axis.ticks.length).toBeGreaterThanOrEqual(3)
    expect(axis.ticks.every((value) => Number.isFinite(value))).toBe(true)
  })
})
