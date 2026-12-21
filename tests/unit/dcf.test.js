import { describe, expect, it } from 'vitest'
import { buildDefaults, calGr2fv, calculateReverse, impliedGrowth, marginOfSafety, normalizedEarningsBase, normalizedEpsBase, presentValue, residualIncomeValue, round2, sustainableCashBase } from '../../src/lib/dcf'
import { impliedResidualGrowth } from '../../src/lib/impliedResidualGrowth'

// Locked reference numbers for the 601398 payload:
// eps 1.08, fcf 6.64, tbv 11.24, price 8.85, indicator 5.14, growth 5, terminal 4.
const DEFAULT_ARGS = [11.24, 10, 12, 5, 1.08, 4, 10, false]

describe('calGr2fv', () => {
  it('reproduces the frozen fair value / growth / terminal split', () => {
    const result = calGr2fv(...DEFAULT_ARGS)
    expect(result.fairValue).toBe(11.56)
    expect(result.growthValue).toBe(7.7)
    expect(result.terminalValue).toBe(3.85)
  })

  it('adds tangible book value only when the checkbox is set', () => {
    expect(calGr2fv(...DEFAULT_ARGS).fairValue).toBe(11.56)
    expect(calGr2fv(11.24, 10, 12, 5, 1.08, 4, 10, true).fairValue).toBe(22.8)
  })

  it('uses the annuity shortcut when growth equals the discount rate', () => {
    const result = calGr2fv(0, 5, 10, 10, 1, 0, 1, false)
    // m === 1 -> c = years, terminal factor g = 1 / 1.1
    expect(result.growthValue).toBe(5)
    expect(result.terminalValue).toBe(round2(1 * Math.pow(1, 5) * (1 / 1.1) / (1 - 1 / 1.1) * (1 - Math.pow(1 / 1.1, 1))))
  })

  it('handles zero fast-growth years without NaN', () => {
    const result = calGr2fv(0, 0, 12, 5, 2, 4, 10, false)
    expect(Number.isFinite(result.fairValue)).toBe(true)
    expect(result.growthValue).toBe(0)
  })
})

describe('presentValue', () => {
  it('fades a high historical rate instead of holding it above the discount rate', () => {
    // Tencent: EPS 25.9021, 10y CAGR 21.05%, discount 10%, terminal 4% for 10 years,
    // then capitalized at 4%. The faded path is 574.99 of explicit years plus
    // 317.76 of continuing value.
    expect(presentValue(0, 10, 10, 21.05, 25.9021, 4, 10, false).fairValue).toBe(892.75)
    expect(presentValue(0, 10, 10, 40.71, 17.95, 4, 10, false).fairValue).toBe(1290.55)
  })

  it('values the ICBC defaults with the continuing value', () => {
    // 10.45 of finite annuity plus 3.04 for the years after the second stage.
    expect(presentValue(11.24, 10, 12, 3, 1.08, 4, 10, false)).toMatchObject({ fairValue: 13.49, growthValue: 7.11, terminalValue: 6.38 })
  })

  it('adds the capitalized year after the second stage when discount exceeds terminal growth', () => {
    const flow = 1.04
    const finite = flow / 1.1
    const continuing = (flow * 1.04) / (0.10 - 0.04) / 1.1
    const result = presentValue(0, 0, 10, 20, 1, 4, 1, false)
    expect(result.terminalValue).toBe(round2(finite + continuing))
    expect(result.fairValue).toBeGreaterThan(round2(finite))
  })

  const finiteAnnuity = (r, g0, gT, base) => {
    let flow = base
    let sum = 0
    for (let t = 1; t <= 10; t++) {
      flow *= 1 + g0 + (gT - g0) * (t - 1) / 9
      sum += flow / Math.pow(1 + r, t)
    }
    for (let k = 1; k <= 10; k++) {
      flow *= 1 + gT
      sum += flow / Math.pow(1 + r, 10 + k)
    }
    return { sum, flow }
  }

  it('is above the finite annuity alone for a positive base', () => {
    const { sum, flow } = finiteAnnuity(0.10, 0.08, 0.04, 2)
    const continuing = (flow * 1.04) / 0.06 / Math.pow(1.1, 20)
    const fair = presentValue(0, 10, 10, 8, 2, 4, 10, false).fairValue
    expect(fair).toBeGreaterThan(round2(sum))
    expect(fair).toBe(round2(sum + continuing))
  })

  it('capitalizes at two points under the rate instead of dropping the continuation there', () => {
    const result = presentValue(0, 10, 10, 8, 2, 10, 10, false)
    const below = presentValue(0, 10, 10, 8, 2, 4, 10, false)
    expect(result.fairValue).toBeGreaterThan(below.fairValue)
    expect(result.effectiveTerminalGrowth).toBe(8)
    expect(result.continuationValue).toBeGreaterThan(0)
    expect(result.terminalValue).toBe(round2(result.finiteTerminalValue + result.continuationValue))
  })

  it('keeps one value when terminal growth crosses the discount rate', () => {
    const at = presentValue(0, 10, 5, 5, 1, 5, 10, false)
    const above = presentValue(0, 10, 5, 5, 1, 6, 10, false)
    expect(Number.isFinite(at.fairValue)).toBe(true)
    expect(at.fairValue).toBe(above.fairValue)
    expect(at.effectiveTerminalGrowth).toBeCloseTo(3, 10)
    expect(at.fairValue).toBeLessThan(60)
  })

  it('caps the capitalization growth two points under the discount rate', () => {
    // Terminal 4, discount 5: capitalized at 3%, a multiple of 1.03 / 0.02, not 1.04 / 0.01.
    const result = presentValue(0, 0, 5, 0, 1, 4, 0, false)
    expect(result.terminalValue).toBe(round2(1.03 / 0.02))
  })

  it('grows year one at the entered rate and the last fast year at the terminal rate', () => {
    // Two fast years, no terminal years: year 1 at 20%, year 2 at 4%.
    const expected = 1.2 / 1.1 + (1.2 * 1.04) / (1.1 * 1.1)
    expect(presentValue(0, 2, 10, 20, 1, 4, 0, false).growthValue).toBe(round2(expected))
  })

  it('uses the entered rate, not the terminal rate, for a single fast year', () => {
    expect(presentValue(0, 1, 10, 20, 1, 4, 0, false).growthValue).toBe(round2(1.2 / 1.1))
  })

  it('skips the fast loop for zero fast years and grows the base at the terminal rate', () => {
    const result = presentValue(0, 0, 10, 20, 1, 4, 1, false)
    expect(result.growthValue).toBe(0)
    expect(result.terminalValue).toBe(round2(1.04 / 1.1 + (1.04 * 1.04) / 0.06 / 1.1))
  })

  it('solves the starting growth that the fading path needs to match a price', () => {
    expect(impliedGrowth(11.24, 10, 12, 1.08, 8.85, 4, 8.85, 10, false)).toBe('-7.34')
  })

  it('inverts the fair value the page shows', () => {
    const fair = presentValue(0, 10, 10, 15, 10.81, 4, 10, false).fairValue
    expect(parseFloat(impliedGrowth(0, 10, 10, 10.81, fair, 4, null, 10, false))).toBeCloseTo(15, 1)
  })

  it('reprices to the target at the solved growth', () => {
    const solved = parseFloat(impliedGrowth(0, 10, 10, 25.9021, 600, 4, null, 10, false))
    expect(presentValue(0, 10, 10, solved, 25.9021, 4, 10, false).fairValue).toBeCloseTo(600, 0)
  })

  it('returns null at once when book value alone is above the price', () => {
    const started = Date.now()
    expect(impliedGrowth(50, 10, 12, 1, 20, 4, 20, 10, true)).toBeNull()
    expect(Date.now() - started).toBeLessThan(50)
  })

  it('returns null when even the top of the range cannot reach the price', () => {
    expect(impliedGrowth(0, 10, 12, 0.01, 1e9, 4, null, 10, false)).toBeNull()
  })

  it('returns null when the base or price is not positive', () => {
    expect(impliedGrowth(0, 10, 12, 0, 10, 4, null, 10, false)).toBeNull()
    expect(impliedGrowth(0, 10, 12, 1, 0, 4, null, 10, false)).toBeNull()
  })
})

describe('calculateReverse', () => {
  it('solves the growth rate that justifies the market price', () => {
    expect(calculateReverse(11.24, 10, 12, 1.08, 8.85, 4, 8.85, 10, false)).toBe('0.71')
  })

  it('returns null instead of an astronomical rate when the base is not positive', () => {
    expect(calculateReverse(0, 10, 10, 0, 8.85, 4, 8.85, 10, false)).toBeNull()
    expect(calculateReverse(0, 10, 12, -1, 8.85, 4, null, 10, false)).toBeNull()
  })

  it('returns a larger rate for a larger price', () => {
    const low = parseFloat(calculateReverse(11.24, 10, 12, 1.08, 11.56, 4, 11.56, 10, false))
    const high = parseFloat(calculateReverse(11.24, 10, 12, 1.08, 30, 4, 30, 10, false))
    expect(high).toBeGreaterThan(low)
  })
})

describe('marginOfSafety', () => {
  it('is the discount of price to fair value', () => {
    expect(marginOfSafety(8.85, 11.56)).toBe('23.44')
  })

  it('is n/a above 100 percent or when undefined', () => {
    expect(marginOfSafety(-1, 11.56)).toBe('n/a')
    expect(marginOfSafety(0, 11.56)).toBe('n/a')
    expect(marginOfSafety(8.85, 0)).toBe('n/a')
    expect(marginOfSafety('', 11.56)).toBe('n/a')
    expect(marginOfSafety(null, 11.56)).toBe('n/a')
    expect(marginOfSafety(Infinity, 11.56)).toBe('n/a')
  })
})

describe('sustainableCashBase', () => {
  it('takes the median of the latest three positive fiscal years only', () => {
    const stock = { financials: { annual: [1, 10, 2, 9, 3].map((free_cash_flow_per_share) => ({ free_cash_flow_per_share })) } }
    expect(sustainableCashBase(stock)).toBe(3)
  })

  it('is null unless all three latest years are reported and positive', () => {
    const row = (free_cash_flow_per_share) => ({ free_cash_flow_per_share })
    expect(sustainableCashBase({ financials: { annual: [row(1), row(2)] } })).toBeNull()
    expect(sustainableCashBase({ financials: { annual: [row(1), row(null), row(3)] } })).toBeNull()
    expect(sustainableCashBase({ financials: { annual: [row(1), row(0), row(3)] } })).toBeNull()
    expect(sustainableCashBase({})).toBeNull()
  })
})

describe('buildDefaults', () => {
  it('derives the discount rate from the ceiling of the indicator plus six', () => {
    const { dcfForm } = buildDefaults(5.14, { ttm_eps: 1.08, ttm_eps_nri: 1.08, earning_growth_10y: 3, cashflow_growth_10y: -4.8, tangible_book: 11.24, price: '¥8.85' }, 6.64)
    expect(dcfForm.discountRate).toBe(12)
    expect(dcfForm.growthRate).toBe(3)
    expect(dcfForm.freecashflowGrowthRate).toBe(-4.8)
    expect(dcfForm.years).toBe(10)
    expect(dcfForm.terminalGrowthRate).toBe(4)
    expect(dcfForm.yearsOfTerminalGrowth).toBe(10)
  })

  it('uses the 10% floor for a Chinese ten-year yield below four', () => {
    const { dcfForm } = buildDefaults(1.5892, { ttm_eps: 1.08, price: '¥8.85' }, 6.64)
    expect(dcfForm.discountRate).toBe(10)
  })

  it('caps a high reported growth rate at fifteen and uses ten percent without an indicator', () => {
    const { dcfForm } = buildDefaults(null, { ttm_eps: 1, earning_growth_10y: 44, cashflow_growth_10y: 30, price: '1' }, 1)
    expect(dcfForm.discountRate).toBe(10)
    expect(dcfForm.growthRate).toBe(15)
    expect(dcfForm.freecashflowGrowthRate).toBe(15)
  })

  it('seeds a 0% start when a positive official base exists but history is missing', () => {
    const { dcfForm } = buildDefaults(4, { earnings_base: 1, ttm_eps: 1, price: '1' }, 1)
    expect(dcfForm.growthRate).toBe(0)
    expect(dcfForm.eps).toBe(1)
    expect(dcfForm.terminalGrowthRate).toBe(4)
    expect(dcfForm.freecashflowGrowthRate).toBeNull()
  })

  it('leaves growth empty when both earnings and history are missing', () => {
    const { dcfForm } = buildDefaults(4, { price: '1' }, 1)
    expect(dcfForm.growthRate).toBeNull()
    expect(dcfForm.freecashflowGrowthRate).toBeNull()
  })

  it('leaves missing earnings and free cash flow empty instead of zero', () => {
    const { dcfForm } = buildDefaults(4, { ttm_eps: null, ttm_eps_nri: undefined, price: '1' }, null)
    expect(dcfForm.eps).toBeNull()
    expect(dcfForm.freecashflow).toBeNull()
    expect(buildDefaults(4, { price: '1' }, undefined).dcfForm.freecashflow).toBeNull()
  })

  it('keeps an official zero base and does not replace it with trailing earnings', () => {
    const { dcfForm } = buildDefaults(4, { earnings_base: 0, ttm_eps: 2, ttm_eps_nri: null, price: '1' }, 0)
    expect(dcfForm.eps).toBe(0)
    expect(dcfForm.freecashflow).toBe(0)
  })
})


describe('normalized earnings base', () => {
  const searched = (row) => ({ quality_facts_searched: true, equity_securities_fv_ni_gain_loss: 0, ...row })
  const annual = (rows) => ({ financials: { annual: rows.map(searched) }, ttm_eps: rows.at(-1)?.eps_without_nri ?? null })
  const weighted = (values) => values.reduce((sum, value, index) => sum + value * (index + 1), 0)
    / (values.length * (values.length + 1) / 2)

  it('uses recency-weighted fiscal years instead of a 40% latest-vs-median cliff', () => {
    const stock = annual([
      { eps_without_nri: 6.23 }, { eps_without_nri: 8.31 }, { eps_without_nri: 9.33 },
      { eps_without_nri: 6.47 }, { eps_without_nri: 0.47 },
    ])
    expect(normalizedEpsBase(stock)).toBeCloseTo(weighted([6.23, 8.31, 9.33, 6.47, 0.47]), 4)
    expect(normalizedEpsBase(stock)).not.toBe(6.47)
    expect(normalizedEpsBase(stock)).not.toBe(0.47)
  })

  it('does not snap to the latest year just because it is close to the median', () => {
    const stock = annual([
      { eps_without_nri: 6 }, { eps_without_nri: 7 }, { eps_without_nri: 8 },
      { eps_without_nri: 9 }, { eps_without_nri: 8.5 },
    ])
    expect(normalizedEpsBase(stock)).toBeCloseTo(weighted([6, 7, 8, 9, 8.5]), 4)
  })

  it('uses normalised earnings as the official base and does not average in cash', () => {
    const stock = annual([
      { eps_without_nri: 6.23, free_cash_flow_per_share: 6.8794 },
      { eps_without_nri: 8.31, free_cash_flow_per_share: 7.921 },
      { eps_without_nri: 9.33, free_cash_flow_per_share: 6.5441 },
      { eps_without_nri: 6.47, free_cash_flow_per_share: 4.8966 },
      { eps_without_nri: 0.47, free_cash_flow_per_share: 3.0228 },
    ])
    const expected = Number(weighted([6.23, 8.31, 9.33, 6.47, 0.47]).toFixed(4))
    expect(normalizedEarningsBase(stock)).toBe(expected)
    expect(normalizedEarningsBase(stock, { midpointCash: true })).toBe(expected)
  })

  it('does not average two cash years into a fake median and falls back to earnings', () => {
    const stock = annual([
      { eps_without_nri: 6, free_cash_flow_per_share: 5 },
      { eps_without_nri: 7, free_cash_flow_per_share: null },
      { eps_without_nri: 8, free_cash_flow_per_share: 6 },
    ])
    expect(sustainableCashBase(stock)).toBeNull()
    expect(normalizedEarningsBase(stock)).toBe(Number(weighted([6, 7, 8]).toFixed(4)))
  })

  it('uses normalised earnings for a financial institution as well, without averaging cash', () => {
    const stock = annual([
      { eps_without_nri: 1.0, free_cash_flow_per_share: 5 },
      { eps_without_nri: 1.1, free_cash_flow_per_share: 6 },
      { eps_without_nri: 1.2, free_cash_flow_per_share: 7 },
    ])
    const expected = Number(weighted([1.0, 1.1, 1.2]).toFixed(4))
    expect(normalizedEarningsBase(stock, { midpointCash: false })).toBe(expected)
    expect(normalizedEarningsBase(stock, { midpointCash: true })).toBe(expected)
  })

  it('skips a missing year in the five-year window instead of treating it as zero', () => {
    const rows = [
      { eps_without_nri: 5.66 }, { eps_without_nri: null }, { eps_without_nri: 6.58 },
      { eps_without_nri: 14.4 }, { eps_without_nri: 19.23 },
    ]
    expect(normalizedEpsBase(annual(rows))).toBeCloseTo(weighted([5.66, 6.58, 14.4, 19.23]), 4)
    rows[1] = { eps_without_nri: '' }
    expect(normalizedEpsBase(annual(rows))).toBeCloseTo(weighted([5.66, 6.58, 14.4, 19.23]), 4)
  })

  it('still treats an explicit zero as a real observation in the weighted window', () => {
    const stock = annual([
      { eps_without_nri: 5.66 }, { eps_without_nri: 0 }, { eps_without_nri: 6.58 },
      { eps_without_nri: 14.4 }, { eps_without_nri: 19.23 },
    ])
    expect(normalizedEpsBase(stock)).toBeCloseTo(weighted([5.66, 0, 6.58, 14.4, 19.23]), 4)
    const asString = annual([
      { eps_without_nri: 5.66 }, { eps_without_nri: '0' }, { eps_without_nri: 6.58 },
      { eps_without_nri: 14.4 }, { eps_without_nri: 19.23 },
    ])
    expect(normalizedEpsBase(asString)).toBeCloseTo(weighted([5.66, 0, 6.58, 14.4, 19.23]), 4)
  })

  it('does not fall back to trailing twelve-month earnings', () => {
    const stock = annual([
      { eps_without_nri: -1 }, { eps_without_nri: -2 }, { eps_without_nri: -3 },
    ])
    stock.ttm_eps = 9
    expect(normalizedEpsBase(stock)).toBeNull()
  })
})

describe('impliedResidualGrowth', () => {
  // ICBC's 2026-12-15 assumptions: retained earnings can only raise value until ROE (8.80%).
  const icbc = [11.2394, 0.9888, 10, 3, 10, 10]
  const invert = (price, ...args) => impliedResidualGrowth(...icbc, ...args, price)

  it('inverts the same unrounded residual-income kernel for an interior price', () => {
    const residualAt = (growth) => residualIncomeValue(11.2394, 0.9888, 10, growth, 3, 10, 10)
    expect(residualAt(3).fairValue).toBe(10.72)
    const solved = invert(10.72)
    expect(solved.status).toBe('solved')
    expect(Number(solved.growth)).toBeCloseTo(2.85, 2)
    expect(residualAt(Number(solved.growth)).fairValue).toBeCloseTo(10.72, 2)
  })

  it('explains a quote below the whole retention range instead of returning an edge rate', () => {
    expect(invert(8.93)).toEqual({ status: 'outside', growth: null, low: 10.66, high: 10.75, roe: 8.8 })
    expect(invert(100).status).toBe('outside')
    expect(invert(10.75).status).toBe('solved')
  })

  it('finds the rising side when ROE exceeds the discount rate', () => {
    expect(residualIncomeValue(30, 3.6, 10, 3, 3, 10, 10).fairValue).toBe(32.31)
    const higherRoe = [30, 3.6, 10, 3, 10, 10]
    const solved = impliedResidualGrowth(...higherRoe, 32.31)
    expect(solved.status).toBe('solved')
    expect(Number(solved.growth)).toBeCloseTo(2.93, 2)
    expect(solved.low).toBeLessThan(solved.high)
  })

  it('reports when growth no longer changes value or inputs are unusable', () => {
    expect(impliedResidualGrowth(100, 10, 10, 3, 10, 10, 100)).toEqual({ status: 'flat', growth: null, low: 100, high: 100, roe: 10 })
    expect(impliedResidualGrowth(0, 10, 10, 3, 10, 10, 100)).toEqual({ status: 'invalid', growth: null })
    expect(impliedResidualGrowth(100, 10, 10, 3, 10, 10, null)).toEqual({ status: 'invalid', growth: null })
  })
})
