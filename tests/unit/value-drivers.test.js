import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildTrialContext, runValuation } from '../../src/lib/valuationContext.js'
import { ownerValueDrivers, valueDriverImpliedDiscountRate } from '../../src/lib/valueDrivers.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const owner = valued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')

describe('owner value-driver diagnostics', () => {
  it('separates the zero-growth counterfactual from the value attributed to growth', () => {
    const context = buildTrialContext({ valuationPath: 'owner-funding-consistent', base: 10, fundingRoe: 20, growth: 5, discountRate: 10, terminalGrowthRate: 2, years: 10, yearsOfTerminalGrowth: 5 })
    const priced = runValuation(context)
    const drivers = ownerValueDrivers(context, priced.value, priced.rawValue)
    expect(drivers.noGrowthValue).toBe(100)
    expect(drivers.growthValue).toBeCloseTo(priced.value - 100, 2)
    expect(drivers.growthSharePct).toBeCloseTo(24.47 / priced.value * 100, 1)
    expect(drivers.impliedGrowthAtPrice).toMatchObject({ status: 'solved', growthPct: 5 })
    expect(drivers.impliedDiscountRateAtPrice).toEqual({ status: 'solved', pct: 10 })
  })

  it('is present for every owner-funded value and does not feed non-owner paths', () => {
    expect(owner.length).toBe(612)
    expect(owner.every((entry) => entry.inputs.valueDrivers?.schemaVersion === 1)).toBe(true)
    expect(valued.filter((entry) => entry.inputs.valuationPath !== 'owner-funding-consistent' && entry.inputs.valueDrivers).length).toBe(0)
    for (const entry of owner) {
      const d = entry.inputs.valueDrivers
      expect(d.noGrowthValue, entry.symbol).toBeGreaterThan(0)
      expect(Math.abs(entry.value - d.noGrowthValue - d.growthValue), entry.symbol).toBeLessThanOrEqual(0.02)
      expect(d.impliedDiscountRateAtPrice.status, entry.symbol).toMatch(/^(solved|not-bracketed-in-model-domain)$/)
      expect(d.impliedGrowthAtPrice.status, entry.symbol).toMatch(/^(solved|outside)$/)
      if (d.impliedGrowthAtPrice.status === 'outside') expect(d.impliedGrowthAtPrice.side, entry.symbol).toMatch(/^(above-high|below-low)$/)
    }
  })

  it('pins the top-10 value-driver diagnostics that expose the expectation gap', () => {
    const aapl = artifact.entries['NASDAQ:AAPL'].inputs.valueDrivers
    expect(aapl).toMatchObject({ noGrowthValue: 74.32, growthValue: 74.08, growthSharePct: 49.92 })
    expect(aapl.impliedGrowthAtPrice.growthPct).toBe(31.88)
    expect(aapl.impliedDiscountRateAtPrice).toEqual({ status: 'solved', pct: 7.143 })
    const nvda = artifact.entries['NASDAQ:NVDA'].inputs.valueDrivers
    expect(nvda.impliedGrowthAtPrice.growthPct).toBe(26.17)
    expect(nvda.impliedDiscountRateAtPrice.pct).toBe(8.7467)
    const tsla = artifact.entries['NASDAQ:TSLA'].inputs.valueDrivers
    expect(tsla.growthValue).toBeLessThan(0)
    expect(tsla.impliedDiscountRateAtPrice.status).toBe('not-bracketed-in-model-domain')
    expect(artifact.entries['NASDAQ:AVGO'].inputs.valueDrivers).toBeNull()
  })

  it('reflects the same path when converting price into an implied discount rate', () => {
    const context = buildTrialContext({ valuationPath: 'owner-funding-consistent', base: 10, fundingRoe: 20, growth: 5, discountRate: 10, terminalGrowthRate: 2, years: 10, yearsOfTerminalGrowth: 5 })
    const priced = runValuation(context)
    expect(valueDriverImpliedDiscountRate(context, priced.rawValue)).toEqual({ status: 'solved', pct: 10 })
    const expensive = valueDriverImpliedDiscountRate(context, priced.rawValue * 100)
    expect(expensive).toEqual({ status: 'not-bracketed-in-model-domain', pct: null })
    expect(valueDriverImpliedDiscountRate(buildTrialContext({ valuationPath: 'residual-income', base: 1, tbv: 10, growth: 2, discountRate: 10, terminalGrowthRate: 2, years: 5, fadeYears: 10, fundingRoe: 12 }), 10)).toBeNull()
    for (const symbol of ['AAPL', 'GOOGL', 'NVDA', 'MSFT', 'AMZN', 'META', 'WMT', 'MU']) {
      const e = artifact.entries['NASDAQ:' + symbol]
      expect(e.inputs.valueDrivers.impliedDiscountRateAtPrice.status).toBe('solved')
      const pct = e.inputs.valueDrivers.impliedDiscountRateAtPrice.pct
      const context = buildTrialContext({ valuationPath: 'owner-funding-consistent', base: e.inputs.eps, fundingRoe: e.inputs.fundingRoe, growth: e.inputs.growth, discountRate: e.inputs.discountRate, terminalGrowthRate: e.inputs.terminalGrowthRate, years: e.inputs.years, yearsOfTerminalGrowth: e.inputs.yearsOfTerminalGrowth })
      const repriced = runValuation({ ...context, discountRate: pct })
      expect(Math.abs(repriced.rawValue / e.price - 1), symbol).toBeLessThan(0.001)
    }
  })

  it('solves at the exact gT+2 boundary, expands the upper bracket and preserves the path after rounding', () => {
    const context = buildTrialContext({ valuationPath: 'owner-funding-consistent', base: 10, fundingRoe: 20, growth: 5, discountRate: 10, terminalGrowthRate: 2, years: 10, yearsOfTerminalGrowth: 5 })
    const lowValue = runValuation({ ...context, discountRate: 4 }).rawValue
    expect(valueDriverImpliedDiscountRate(context, lowValue)).toEqual({ status: 'solved', pct: 4 })
    expect(valueDriverImpliedDiscountRate(context, 1)).toMatchObject({ status: 'solved' })
    expect(valueDriverImpliedDiscountRate(context, 1).pct).toBeGreaterThan(30)
    const nonint = buildTrialContext({ valuationPath: 'owner-funding-consistent', base: 10, fundingRoe: 20, growth: 5, discountRate: 10, terminalGrowthRate: 2.054, years: 10, yearsOfTerminalGrowth: 5 })
    const lowBoundary = runValuation({ ...nonint, discountRate: 4.054 }).rawValue
    expect(valueDriverImpliedDiscountRate(nonint, lowBoundary)).toEqual({ status: 'solved', pct: 4.054 })
  })

  it('is two-sided for outside growth: 297 above-high and 41 below-low in the current artifact', () => {
    const outside = owner.filter((entry) => entry.inputs.valueDrivers.impliedGrowthAtPrice.status === 'outside')
    expect(outside).toHaveLength(338)
    expect(outside.filter((entry) => entry.inputs.valueDrivers.impliedGrowthAtPrice.side === 'above-high')).toHaveLength(297)
    expect(outside.filter((entry) => entry.inputs.valueDrivers.impliedGrowthAtPrice.side === 'below-low')).toHaveLength(41)
    expect(artifact.entries['HKSE:00175'].inputs.valueDrivers.impliedGrowthAtPrice.side).toBe('below-low')
  })

  it('re-prices every rounded implied discount rate to the quote within 0.1%', () => {
    let checked = 0
    for (const entry of owner) {
      const d = entry.inputs.valueDrivers.impliedDiscountRateAtPrice
      if (d.status !== 'solved') continue
      const context = buildTrialContext({ valuationPath: 'owner-funding-consistent', base: entry.inputs.eps, fundingRoe: entry.inputs.fundingRoe, growth: entry.inputs.growth, discountRate: entry.inputs.discountRate, terminalGrowthRate: entry.inputs.terminalGrowthRate, years: entry.inputs.years, yearsOfTerminalGrowth: entry.inputs.yearsOfTerminalGrowth })
      const repriced = runValuation({ ...context, discountRate: d.pct })
      expect(Math.abs(repriced.rawValue / entry.price - 1), entry.symbol).toBeLessThan(0.001)
      checked++
    }
    expect(checked).toBe(439)
  })

})
