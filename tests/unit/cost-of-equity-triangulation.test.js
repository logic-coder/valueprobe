import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { costOfEquityTriangulation } from '../../src/lib/costOfEquityTriangulation.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const owner = valued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')
const withTri = owner.filter((entry) => entry.inputs.costOfEquityTriangulation)
const summary = JSON.parse(readFileSync('docs/evidence/v4-cost-of-equity-triangulation-2026-12-25/summary.json', 'utf8'))
const diagnostic = { costOfEquityPct: 11.2634, riskFreePct: 4.98, equityRiskPremiumPct: 6, policyDiscountRatePct: 10.98, betaBlumeAdjusted: 1.0472, betaObserved: 1.0705 }

describe('cost-of-equity triangulation diagnostic', () => {
  it('turns an at-price implied discount into its CAPM-equivalent beta without calling it a beta estimate', () => {
    const result = costOfEquityTriangulation(diagnostic, { status: 'solved', pct: 7.143 })
    expect(result).toMatchObject({ status: 'complete', impliedBetaAtPrice: 0.3605, impliedMinusCapmPp: -4.1204, impliedMinusPolicyPp: -3.837, relation: 'implied-below-capm' })
    expect(costOfEquityTriangulation(diagnostic, { status: 'solved', pct: 12 }).relation).toBe('implied-above-capm')
    expect(costOfEquityTriangulation(diagnostic, { status: 'solved', pct: 11.2634 })).toMatchObject({ relation: 'equal', impliedMinusCapmPp: 0 })
    expect(costOfEquityTriangulation(diagnostic, { status: 'not-bracketed-in-model-domain', pct: null })).toBeNull()
    expect(costOfEquityTriangulation(null, { status: 'solved', pct: 7 })).toBeNull()
    expect(costOfEquityTriangulation({ ...diagnostic, costOfEquityPct: null }, { status: 'solved', pct: 7 })).toBeNull()
    expect(costOfEquityTriangulation({ ...diagnostic, costOfEquityPct: 0 }, { status: 'solved', pct: 7 })).toBeNull()
    expect(costOfEquityTriangulation({ ...diagnostic, costOfEquityPct: -1 }, { status: 'solved', pct: 7 })).toBeNull()
    expect(costOfEquityTriangulation({ ...diagnostic, equityRiskPremiumPct: 0 }, { status: 'solved', pct: 7 })).toBeNull()
  })

  it('covers exactly the owner records with both an empirical CAPM cost and a solved implied discount', () => {
    expect(valued).toHaveLength(937)
    expect(owner).toHaveLength(612)
    expect(owner.filter((entry) => entry.inputs.valueDrivers?.impliedDiscountRateAtPrice?.status === 'solved')).toHaveLength(439)
    expect(withTri).toHaveLength(432)
    expect(valued.filter((entry) => entry.inputs.valuationPath !== 'owner-funding-consistent' && entry.inputs.costOfEquityTriangulation).length).toBe(0)
    expect(summary.coverage).toMatchObject({ universe: 1119, valued: 937, ownerPath: 612, ownerImpliedSolved: 439, triangulationComplete: 432, completeOfOwnerPct: 70.5882, completeOfSolvedPct: 98.4055, completeOfValuedPct: 46.1046, completeOfUniversePct: 38.6059, ownerWithoutTriangulation: 180, comparable: 110, scenario: 322, nonComparable: 0, pointEstimateAllowed: 110, capmCostStatus: { complete: 426, partial: 6 }, nonOwnerValuedWithoutTriangulation: 325 })
    expect(summary.missingTriangulation).toMatchObject({ count: 180, impliedNotSolved: 173, capmInsufficientAfterSolved: 7, allPriceAboveValue: true, priceAbove2xValue: 175, medianPriceToValueMultiple: 6.7249, triMedianPriceToValueMultiple: 1.5162, capmCostStatus: { complete: 160, partial: 6, insufficient: 13, 'non-positive-beta': 1 } })
    expect(summary.triangulation.byCurrency).toEqual({ USD: { observations: 381, impliedBelowCapm: 272, impliedAboveCapm: 109, equal: 0, medianImpliedMinusCapmPp: -1.6794 }, HKD: { observations: 22, impliedBelowCapm: 11, impliedAboveCapm: 11, equal: 0, medianImpliedMinusCapmPp: -0.4381 }, CNY: { observations: 29, impliedBelowCapm: 8, impliedAboveCapm: 21, equal: 0, medianImpliedMinusCapmPp: 2.8577 } })
    expect(summary.triangulation.priceAboveImpliedValue).toBe(334)
    expect(summary.triangulation.priceBelowImpliedValue).toBe(98)
    expect(summary.triangulation.fixedObservationGroup.map((row) => row.symbol)).toEqual(['NASDAQ:AAPL', 'NASDAQ:GOOGL', 'NASDAQ:NVDA', 'NASDAQ:MSFT', 'NASDAQ:AMZN', 'NASDAQ:META', 'NASDAQ:TSLA', 'NASDAQ:WMT', 'NASDAQ:MU', 'NASDAQ:AVGO'])
    const relation = { 'implied-below-capm': 0, 'implied-above-capm': 0, equal: 0 }
    for (const entry of withTri) relation[entry.inputs.costOfEquityTriangulation.relation]++
    expect(relation).toEqual({ 'implied-below-capm': 291, 'implied-above-capm': 141, equal: 0 })
    expect(withTri.filter((entry) => entry.inputs.costOfEquityTriangulation.impliedBetaAtPrice < entry.inputs.costOfEquityTriangulation.betaBlumeAdjusted)).toHaveLength(291)
    expect(withTri.filter((entry) => entry.inputs.costOfEquityTriangulation.impliedMinusPolicyPp < 0)).toHaveLength(334)
    expect(withTri.filter((entry) => Math.abs(entry.inputs.costOfEquityTriangulation.impliedMinusCapmPp) > 1)).toHaveLength(349)
    expect(withTri.filter((entry) => Math.abs(entry.inputs.costOfEquityTriangulation.impliedMinusCapmPp) > 2)).toHaveLength(258)
    expect(withTri.filter((entry) => Math.abs(entry.inputs.costOfEquityTriangulation.impliedMinusCapmPp) > 5)).toHaveLength(84)
  })

  it('keeps the algebra exact against the three source diagnostics for every triangulation', () => {
    for (const entry of withTri) {
      const t = entry.inputs.costOfEquityTriangulation
      const d = entry.inputs.costOfEquityDiagnostic
      const w = entry.inputs.valueDrivers.impliedDiscountRateAtPrice
      expect(t.riskFreePct).toBe(d.riskFreePct)
      expect(t.equityRiskPremiumPct).toBe(d.equityRiskPremiumPct)
      expect(t.policyDiscountRatePct).toBe(d.policyDiscountRatePct)
      expect(t.capmCostOfEquityPct).toBe(d.costOfEquityPct)
      expect(t.betaBlumeAdjusted).toBe(d.betaBlumeAdjusted)
      expect(t.betaObserved).toBe(d.betaObserved)
      expect(t.impliedDiscountRateAtPricePct).toBe(w.pct)
      expect(Math.abs(t.impliedMinusCapmPp - (t.impliedDiscountRateAtPricePct - t.capmCostOfEquityPct))).toBeLessThan(0.0002)
      expect(Math.abs(t.impliedMinusPolicyPp - (t.impliedDiscountRateAtPricePct - t.policyDiscountRatePct))).toBeLessThan(0.0002)
      expect(Math.abs(t.impliedBetaAtPrice - (t.impliedDiscountRateAtPricePct - t.riskFreePct) / t.equityRiskPremiumPct)).toBeLessThan(0.0002)
      expect(t.relation).toBe(t.impliedDiscountRateAtPricePct < t.capmCostOfEquityPct ? 'implied-below-capm' : t.impliedDiscountRateAtPricePct > t.capmCostOfEquityPct ? 'implied-above-capm' : 'equal')
    }
  })

  it('pins the top-10 triangulation and the records where no comparison is possible', () => {
    const aapl = artifact.entries['NASDAQ:AAPL'].inputs.costOfEquityTriangulation
    expect(aapl).toMatchObject({ impliedDiscountRateAtPricePct: 7.143, capmCostOfEquityPct: 11.2634, impliedBetaAtPrice: 0.3605, betaBlumeAdjusted: 1.0472, impliedMinusCapmPp: -4.1204 })
    expect(artifact.entries['NASDAQ:NVDA'].inputs.costOfEquityTriangulation).toMatchObject({ impliedDiscountRateAtPricePct: 8.7467, impliedMinusCapmPp: -6.6416, impliedBetaAtPrice: 0.6278 })
    expect(artifact.entries['NASDAQ:AMZN'].inputs.costOfEquityTriangulation.impliedMinusCapmPp).toBe(-8.7214)
    expect(artifact.entries['NASDAQ:MSFT'].inputs.costOfEquityTriangulation.impliedBetaAtPrice).toBe(0.6537)
    expect(artifact.entries['NASDAQ:MU'].inputs.costOfEquityTriangulation.impliedMinusCapmPp).toBe(-7.7588)
    expect(artifact.entries['NASDAQ:GOOGL'].inputs.costOfEquityTriangulation.impliedMinusCapmPp).toBe(-0.9914)
    expect(artifact.entries['NASDAQ:WMT'].inputs.costOfEquityTriangulation.impliedBetaAtPrice).toBe(0.2182)
    expect(artifact.entries['NASDAQ:TSLA'].inputs.costOfEquityTriangulation).toBeNull()
    expect(artifact.entries['NASDAQ:AVGO'].inputs.costOfEquityTriangulation).toBeNull()
    expect(summary.triangulation.medians).toEqual({ impliedDiscountRateAtPricePct: 8.6207, capmCostOfEquityPct: 10.4273, impliedMinusCapmPp: -1.4983, impliedBetaAtPrice: 0.6369, betaBlumeAdjusted: 0.9252 })
    expect(summary.unchangedHeadline).toEqual({ valued: 937, refused: 182, comparable: 190, pointEstimateAllowed: 190, marginOfSafetyNonnull: 187 })
  })
})
