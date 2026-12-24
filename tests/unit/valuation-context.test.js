import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PUBLISHED_ROUTES, buildPublishedContext, buildTrialContext, runValuation, withOverrides,
} from '../../src/lib/valuationContext.js'
import { buildSensitivityGridFromContext } from '../../src/lib/sensitivity.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const contextOf = (symbol) => buildPublishedContext(artifact.entries[symbol])

describe('ValuationContext W1 contract', () => {
  it('builds one context for every valued entry and reproduces published value and band', () => {
    let contexts = 0
    for (const entry of valued) {
      const context = buildPublishedContext(entry)
      expect(context, entry.symbol).not.toBeNull()
      contexts++
      const result = runValuation(context)
      expect(result.status, entry.symbol).toBe('ok')
      expect(result.value, entry.symbol).toBe(entry.value)
      expect(result.band, entry.symbol).toEqual(entry.band)
      expect(result.terminalShare, entry.symbol).toBe(entry.terminalShare)
      expect(context.valuationPath).toBe(entry.inputs.valuationPath)
      expect(Object.keys(context)).not.toContain('price')
      expect(Object.keys(context)).not.toContain('marginOfSafety')
    }
    expect(contexts).toBe(valued.length)
  })

  it('makes the sensitivity centre exactly the published value with no margin or 10% gate mismatch', () => {
    let centerMismatch = 0
    let marginMismatch = 0
    let directionFlips = 0
    let floorCrossings = 0
    for (const entry of valued) {
      const grid = buildSensitivityGridFromContext(buildPublishedContext(entry))
      const row = grid.discounts.indexOf(grid.center.discountRate)
      const column = grid.growths.indexOf(grid.center.growthRate)
      const center = grid.rows[row][column]
      if (Math.round(center * 100) !== Math.round(entry.value * 100)) centerMismatch++
      if (entry.marginOfSafety != null) {
        const derived = Number(((1 - entry.price / center) * 100).toFixed(2))
        if (Math.abs(derived - entry.marginOfSafety) > 0.005) marginMismatch++
        if (Math.sign(derived) !== Math.sign(entry.marginOfSafety)) directionFlips++
        if ((derived >= 10) !== (entry.marginOfSafety >= 10)) floorCrossings++
      }
    }
    expect({ centerMismatch, marginMismatch, directionFlips, floorCrossings })
      .toEqual({ centerMismatch: 0, marginMismatch: 0, directionFlips: 0, floorCrossings: 0 })
  })

  it('routes all valued entries by valuationPath, not the legacy owner label', () => {
    const routes = new Set(valued.map((entry) => entry.inputs.valuationPath))
    for (const route of routes) expect(PUBLISHED_ROUTES).toContain(route)
    const ownerLabelIncludesProxy = valued.filter((entry) => entry.inputs.model === 'owner' && entry.inputs.valuationPath.includes('proxy'))
    expect(ownerLabelIncludesProxy.length).toBeGreaterThan(0)
    const avgo = contextOf('NASDAQ:AVGO')
    expect(avgo.valuationPath).toBe('cash-conversion-proxy')
    expect(avgo.base).toBe(artifact.entries['NASDAQ:AVGO'].inputs.eps)
    expect(avgo.valuationBase).toBe(artifact.entries['NASDAQ:AVGO'].inputs.reinvestedBase)
    expect(avgo.valuationBase).not.toBe(avgo.base)
    expect(runValuation(avgo).value).toBe(artifact.entries['NASDAQ:AVGO'].value)
  })

  it('keeps overrides explicit, immutable and route-preserving', () => {
    const avgo = contextOf('NASDAQ:AVGO')
    expect(Object.isFrozen(avgo)).toBe(true)
    expect(() => withOverrides(avgo, { valuationPath: 'present-value' })).toThrow(/Unsupported valuation override/)
    expect(() => withOverrides(avgo, { growth: NaN })).toThrow(/Invalid valuation override/)
    const doubled = withOverrides(avgo, { base: avgo.base * 2 })
    expect(avgo.base).toBe(artifact.entries['NASDAQ:AVGO'].inputs.eps)
    expect(doubled.base).toBe(avgo.base * 2)
    expect(doubled.valuationBase).toBeCloseTo(avgo.valuationBase * 2, 10)
    expect(runValuation(doubled).value).toBeGreaterThan(runValuation(avgo).value)
    expect(runValuation(avgo).value).toBe(artifact.entries['NASDAQ:AVGO'].value)
  })

  it('covers every possible route and fails closed on an unknown path', () => {
    expect(new Set(PUBLISHED_ROUTES)).toEqual(new Set([
      'owner-funding-consistent', 'residual-income', 'cash-conversion-proxy',
      'assumed-payout-proxy', 'reported-payout-proxy', 'unfunded-growth-proxy',
    ]))
    const inputs = structuredClone(artifact.entries['NASDAQ:MSFT'].inputs)
    inputs.valuationPath = 'unknown-route'
    expect(buildPublishedContext({ ...artifact.entries['NASDAQ:MSFT'], inputs })).toBeNull()
    expect(runValuation(buildTrialContext({ valuationPath: 'not-a-route', base: 1 })).status).toBe('invalid')
  })

  it('keeps DcfCalculator on the shared context boundary instead of the pricing kernels', () => {
    const source = readFileSync('src/components/DcfCalculator.vue', 'utf8')
    for (const kernel of ['presentValue', 'residualIncomeValue', 'valueBand', 'fundingConsistentOwnerEarnings', 'impliedOwnerGrowth', 'impliedGrowth', 'impliedResidualGrowth']) {
      expect(source, kernel).not.toMatch(new RegExp('\\b' + kernel + '\\s*\\('))
    }
    expect(source).toContain('buildPublishedContext')
    expect(source).toContain('runValuation')
    expect(source).toContain('buildSensitivityGridFromContext')
  })
})

describe('V4 writer single-path contract', () => {
  it('has no parallel mid, band or cash kernel outside the canonical runner', () => {
    const source = readFileSync('src/lib/valuationV4.js', 'utf8')
    expect(source).not.toContain('function bandOf (')
    expect(source).not.toContain('const earningsAt =')
    expect(source).not.toContain('const cashAt =')
    expect(source).not.toContain('fundingConsistentOwnerBand')
    const pricedAt = source.indexOf('const priced = runValuation(pricedContext)')
    expect(pricedAt).toBeGreaterThan(0)
    expect(source.indexOf('const mid = priced.value')).toBeGreaterThan(pricedAt)
    expect(source.indexOf('const band = priced.band')).toBeGreaterThan(pricedAt)
    expect(source).toContain("if (priced.status !== 'ok' || !positive(priced.value))")
    expect(source).toContain("if (cashPriced.status === 'ok' && positive(cashPriced.value)) alternative = cashPriced.value")
    expect(source).not.toContain('report.currency')
  })

  it('uses the same returned value for headline, band midpoint and eligibility on every valued entry', () => {
    for (const entry of valued) expect(entry.band.mid, entry.symbol).toBe(entry.value)
    expect(valued.filter((entry) => entry.inputs.pointEstimateAllowed === true)
      .every((entry) => entry.inputs.comparability === 'comparable')).toBe(true)
  })
})