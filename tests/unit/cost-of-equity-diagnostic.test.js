import { readFileSync } from 'node:fs'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'
import { describe, expect, it } from 'vitest'
import { alignedMonthlyReturnPairs, betaStatistics, costOfEquityDiagnostic } from '../../src/lib/costOfEquityDiagnostic.js'

// The pinned distribution and summary evidence were generated on the frozen
// 2026-12-29 baseline. Keep that comparison frozen; the current artifact is
// checked separately for the withholding batch.
const artifact = JSON.parse(readFileSync('scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json', 'utf8'))
const currentArtifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const refused = Object.values(artifact.entries).filter((entry) => entry.status === 'refused')
const diagnostics = valued.map((entry) => entry.inputs.costOfEquityDiagnostic)
const summary = JSON.parse(readFileSync('docs/evidence/v4-cost-of-equity-2026-12-25/summary.json', 'utf8'))

const evidence = (overrides = {}) => ({
  observations: 60, betaObserved: 1.2, betaStandardError: 0.1, rSquared: 0.5,
  benchmarkName: 'S&P 500', benchmarkSymbol: 'us.INX', firstReturnMonth: '2021-12', lastReturnMonth: '2026-11', ...overrides,
})
const rateEvidence = { yieldPct: 4, discountRate: 10 }

describe('CAPM beta cost-of-equity diagnostic', () => {
  it('computes the OLS beta slope, its standard error and R-squared', () => {
    expect(betaStatistics([0.01, 0.02, 0.03], [0.02, 0.04, 0.06])).toEqual({
      observations: 3, betaObserved: 0.5, betaStandardError: 0, rSquared: 1,
    })
    expect(() => betaStatistics([0.01], [0.02, 0.03])).toThrow(/equal-length/)
    expect(betaStatistics([0.021, 0.043, 0.059], [0.012, 0.025, 0.027])).toEqual({ observations: 3, betaObserved: 2.2312, betaStandardError: 0.7137, rSquared: 0.9072 })
    expect(betaStatistics([0.01, 0.01, 0.01], [0.02, 0.03, 0.04])).toMatchObject({ betaObserved: null, rSquared: null })
    expect(betaStatistics([0.01, 0.02], [0.02, 0.04])).toMatchObject({ observations: 2, betaObserved: null })
  })


  it('aligns only adjacent months and refuses to bridge a missing month or duplicate rows', () => {
    const stock = [['2021-12-31', 100], ['2022-01-31', 110], ['2022-02-28', 121], ['2022-03-31', 121]]
    const market = [['2021-12-31', 100], ['2022-01-31', 102], ['2022-02-28', 104.04], ['2022-03-31', 106.1208]]
    const out = alignedMonthlyReturnPairs(stock, market, ['2022-01', '2022-02'], '2021-12')
    expect(out.usedMonths).toEqual(['2022-01', '2022-02'])
    expect(out.stockReturns[0]).toBeCloseTo(0.1, 12)
    expect(out.marketReturns[0]).toBeCloseTo(0.02, 12)
    const gapStock = [['2021-12-31', 100], ['2022-01-31', 110], ['2022-03-31', 132]]
    const gapped = alignedMonthlyReturnPairs(gapStock, market, ['2022-01', '2022-02', '2022-03'], '2021-12')
    expect(gapped.usedMonths).toEqual(['2022-01'])
    expect(() => alignedMonthlyReturnPairs([...stock, ['2022-01-15', 111]], market, ['2022-01'], '2021-12')).toThrow(/duplicate monthly close/)
    expect(() => alignedMonthlyReturnPairs(stock.map((row) => row[0] === '2022-01-31' ? [row[0], 0] : row), market, ['2022-01'], '2021-12')).toThrow(/non-positive/)
  })
  it('applies the Blume adjustment and keeps the observed-beta cost beside it', () => {
    const d = costOfEquityDiagnostic(evidence(), rateEvidence, 6)
    expect(d.status).toBe('complete')
    expect(d.betaBlumeAdjusted).toBe(1.134)
    expect(d.costOfEquityPct).toBe(10.804)
    expect(d.costOfEquityAtObservedBetaPct).toBe(11.2)
    expect(d.costOfEquityMinusPolicyPp).toBe(0.804)
  })

  it('withholds a cost for short samples, missing rates and a non-positive adjusted beta', () => {
    expect(costOfEquityDiagnostic(evidence({ observations: 35 }), rateEvidence, 6)).toMatchObject({ status: 'insufficient', minimumObservations: 36 })
    expect(costOfEquityDiagnostic(evidence({ observations: 36 }), rateEvidence, 6).status).toBe('partial')
    expect(costOfEquityDiagnostic(evidence({ betaObserved: -7.8 }), rateEvidence, 6)).toMatchObject({ status: 'non-positive-beta', costOfEquityPct: null })
    expect(costOfEquityDiagnostic(evidence(), { yieldPct: null, discountRate: 10 }, 6)).toMatchObject({ status: 'rate-unavailable', costOfEquityPct: null })
    expect(costOfEquityDiagnostic(null, rateEvidence, 6)).toBeNull()
  })

  it('covers every valued listing and leaves refused/headline results alone', () => {
    expect(valued).toHaveLength(937)
    expect(refused).toHaveLength(182)
    expect(valued.filter((entry) => entry.inputs.comparability === 'comparable')).toHaveLength(200)
    expect(valued.filter((entry) => entry.inputs.pointEstimateAllowed)).toHaveLength(200)
    expect(valued.filter((entry) => entry.marginOfSafety !== null)).toHaveLength(197)
    expect(valued.every((entry) => entry.inputs.costOfEquityDiagnostic)).toBe(true)
    expect(refused.every((entry) => !entry.inputs.costOfEquityDiagnostic)).toBe(true)
    const counts = {}
    for (const d of diagnostics) counts[d.status] = (counts[d.status] ?? 0) + 1
    expect(counts).toEqual({ complete: 898, partial: 16, insufficient: 22, 'non-positive-beta': 1 })
    for (const d of diagnostics) {
      expect(d.schemaVersion).toBe(1)
      expect(d.method).toBe('capm-5y-monthly-ols-blume-adjusted')
      if (d.status === 'complete' || d.status === 'non-positive-beta') expect(d.observations).toBe(60)
      if (d.status === 'partial') expect(d.observations).toBeGreaterThanOrEqual(36)
      if (d.status === 'insufficient') expect(d.observations).toBeLessThan(36)
      if (d.status === 'insufficient' || d.status === 'non-positive-beta') { expect(d.costOfEquityPct).toBeNull(); continue }
      expect(Math.abs(d.costOfEquityPct - (d.riskFreePct + d.betaBlumeAdjusted * d.equityRiskPremiumPct))).toBeLessThan(0.002)
      expect(d.betaStandardError).toBeGreaterThan(0)
      expect(d.rSquared).toBeGreaterThanOrEqual(0)
    }
    expect(diagnostics.filter((d) => d.costOfEquityPct !== null)).toHaveLength(914)
    expect(diagnostics.filter((d) => d.costOfEquityMinusPolicyPp > 0)).toHaveLength(377)
    expect(diagnostics.filter((d) => d.costOfEquityMinusPolicyPp < 0)).toHaveLength(537)
    const positive = diagnostics.filter((d) => d.costOfEquityPct !== null)
    expect(positive.filter((d) => d.betaObserved <= 0)).toHaveLength(15)
    expect(positive.filter((d) => Math.abs(d.betaObserved - 1) <= 1.96 * d.betaStandardError)).toHaveLength(611)
    expect(positive.filter((d) => Math.abs(d.costOfEquityMinusPolicyPp) > 1)).toHaveLength(586)
    const median = (values) => { const sorted = [...values].sort((a, b) => a - b); return (sorted[456] + sorted[457]) / 2 }
    expect(median(positive.map((d) => d.betaObserved))).toBe(0.9148)
    expect(median(positive.map((d) => d.rSquared))).toBe(0.2102)
    expect(summary.quantileRule).toContain('linear interpolation')
    expect(summary.diagnostics.positiveCostCount).toBe(914)
    expect(summary.diagnostics.betaCiIncludesOneAt95).toBe(611)
    expect(summary.diagnostics.distribution.costOfEquityPct['0.5']).toBe(10.5308)
    expect(summary.diagnostics.byCurrency.HKD.medianCostOfEquityPct).toBe(11.4073)
    expect(summary.diagnostics.byCurrency.CNY.medianCostMinusPolicyPp).toBe(-3.0964)
  })

  it('pins the top-ten diagnostic values and the unstable beta case', () => {
    const aapl = artifact.entries['NASDAQ:AAPL'].inputs.costOfEquityDiagnostic
    expect(aapl.betaObserved).toBe(1.0705)
    expect(aapl.betaBlumeAdjusted).toBe(1.0472)
    expect(aapl.rSquared).toBe(0.4662)
    expect(artifact.entries['NASDAQ:WMT'].inputs.costOfEquityDiagnostic.betaStandardError).toBe(0.3091)
    expect(artifact.entries['NYSE:EDU'].inputs.costOfEquityDiagnostic).toMatchObject({ status: 'non-positive-beta', betaObserved: -7.8293, costOfEquityPct: null })
    expect(artifact.entries['NYSE:BTG'].inputs.costOfEquityDiagnostic).toMatchObject({ status: 'insufficient', observations: 0 })
  })

  it('keeps current publication coverage truthful when known-issue rows are withheld', () => {
    const currentValued = Object.values(currentArtifact.entries).filter((entry) => entry.status === 'ok')
    const withheld = Object.values(currentArtifact.entries).filter((entry) => entry.withheld)
    expect(currentValued).toHaveLength(currentArtifact.coverage.valued)
    expect(currentValued.every((entry) => entry.inputs.costOfEquityDiagnostic)).toBe(true)
    expect(withheld.length).toBe(Object.keys(KNOWN_FACT_ISSUES).length)
    expect(withheld.every((entry) => !entry.inputs.costOfEquityDiagnostic)).toBe(true)
    expect(currentArtifact.entries['NASDAQ:AAPL'].inputs.costOfEquityDiagnostic)
      .toEqual(artifact.entries['NASDAQ:AAPL'].inputs.costOfEquityDiagnostic)
  })
})
