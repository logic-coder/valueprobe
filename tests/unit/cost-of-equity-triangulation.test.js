import { readFileSync } from 'node:fs'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'
import { describe, expect, it } from 'vitest'
import { costOfEquityTriangulation } from '../../src/lib/costOfEquityTriangulation.js'

// The summary evidence is frozen to the 2026-12-29 baseline; current coverage
// is checked separately below so withholding does not rewrite old evidence.
const artifact = JSON.parse(readFileSync('scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json', 'utf8'))
const currentArtifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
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
    const impliedSolved = owner.filter((entry) => entry.inputs.valueDrivers?.impliedDiscountRateAtPrice?.status === 'solved')
    expect(impliedSolved.length).toBeGreaterThan(0)
    expect(withTri.length).toBeGreaterThan(0)
    expect(withTri.every((entry) => entry.inputs.valueDrivers?.impliedDiscountRateAtPrice?.status === 'solved')).toBe(true)
    expect(valued.filter((entry) => entry.inputs.valuationPath !== 'owner-funding-consistent' && entry.inputs.costOfEquityTriangulation).length).toBe(0)
    expect(summary.coverage).toMatchObject({ universe: 1119, valued: 937, ownerPath: 612, ownerImpliedSolved: 439, triangulationComplete: 432, completeOfOwnerPct: 70.5882, completeOfSolvedPct: 98.4055, completeOfValuedPct: 46.1046, completeOfUniversePct: 38.6059, ownerWithoutTriangulation: 180, comparable: 110, scenario: 322, nonComparable: 0, pointEstimateAllowed: 110, capmCostStatus: { complete: 426, partial: 6 }, nonOwnerValuedWithoutTriangulation: 325 })
    expect(summary.missingTriangulation).toMatchObject({ count: 180, impliedNotSolved: 173, capmInsufficientAfterSolved: 7, allPriceAboveValue: true, priceAbove2xValue: 175, medianPriceToValueMultiple: 6.7249, triMedianPriceToValueMultiple: 1.5162, capmCostStatus: { complete: 160, partial: 6, insufficient: 13, 'non-positive-beta': 1 } })
    expect(summary.triangulation.byCurrency).toEqual({ USD: { observations: 381, impliedBelowCapm: 272, impliedAboveCapm: 109, equal: 0, medianImpliedMinusCapmPp: -1.6794 }, HKD: { observations: 22, impliedBelowCapm: 11, impliedAboveCapm: 11, equal: 0, medianImpliedMinusCapmPp: -0.4381 }, CNY: { observations: 29, impliedBelowCapm: 8, impliedAboveCapm: 21, equal: 0, medianImpliedMinusCapmPp: 2.8577 } })
    expect(summary.triangulation.priceAboveImpliedValue).toBe(334)
    expect(summary.triangulation.priceBelowImpliedValue).toBe(98)
    expect(summary.triangulation.fixedObservationGroup.map((row) => row.symbol)).toEqual(['NASDAQ:AAPL', 'NASDAQ:GOOGL', 'NASDAQ:NVDA', 'NASDAQ:MSFT', 'NASDAQ:AMZN', 'NASDAQ:META', 'NASDAQ:TSLA', 'NASDAQ:WMT', 'NASDAQ:MU', 'NASDAQ:AVGO'])
    const relation = { 'implied-below-capm': 0, 'implied-above-capm': 0, equal: 0 }
    for (const entry of withTri) relation[entry.inputs.costOfEquityTriangulation.relation]++
    expect(Object.values(relation).reduce((sum, count) => sum + count, 0)).toBe(withTri.length)
    expect(withTri.filter((entry) => entry.inputs.costOfEquityTriangulation.impliedBetaAtPrice < entry.inputs.costOfEquityTriangulation.betaBlumeAdjusted)).toHaveLength(relation['implied-below-capm'])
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

  it('keeps the frozen summary medians and headline counts', () => {
    expect(summary.triangulation.medians).toEqual({ impliedDiscountRateAtPricePct: 8.6207, capmCostOfEquityPct: 10.4273, impliedMinusCapmPp: -1.4983, impliedBetaAtPrice: 0.6369, betaBlumeAdjusted: 0.9252 })
    expect(summary.unchangedHeadline).toEqual({ valued: 937, refused: 182, comparable: 190, pointEstimateAllowed: 190, marginOfSafetyNonnull: 187 })
  })

  it('does not attach triangulation to current withheld records', () => {
    const currentValued = Object.values(currentArtifact.entries).filter((entry) => entry.status === 'ok')
    expect(currentValued).toHaveLength(currentArtifact.coverage.valued)
    for (const entry of currentValued) {
      if (entry.inputs.valuationPath !== 'owner-funding-consistent') expect(entry.inputs.costOfEquityTriangulation ?? null).toBeNull()
    }
    const withheld = Object.values(currentArtifact.entries).filter((entry) => entry.withheld)
    expect(withheld).toHaveLength(Object.keys(KNOWN_FACT_ISSUES).length)
    expect(withheld.every((entry) => !entry.inputs.costOfEquityTriangulation && !entry.inputs.costOfEquityDiagnostic)).toBe(true)
    expect(currentArtifact.entries['NASDAQ:AAPL'].inputs.costOfEquityTriangulation)
      .toEqual(artifact.entries['NASDAQ:AAPL'].inputs.costOfEquityTriangulation)
  })
})
