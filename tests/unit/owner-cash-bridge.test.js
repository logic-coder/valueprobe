import { readFileSync } from 'node:fs'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'
import { describe, expect, it } from 'vitest'
import { ownerCashBridge } from '../../src/lib/ownerCashBridge.js'

// Diagnostic counts are compared on the frozen 2026-12-29 baseline; the
// current artifact is checked for publication-withholding safety below.
const artifact = JSON.parse(readFileSync('scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json', 'utf8'))
const currentArtifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const owner = valued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')

describe('owner cash bridge diagnostic', () => {
  it('subtracts the D&A maintenance proxy and SBC from three-year OCF', () => {
    const annual = [
      { date: '2023-12', operating_cash_flow_per_share: 10, depreciation_amortization_per_share: 2, share_based_comp_per_share: 1 },
      { date: '2024-12', operating_cash_flow_per_share: 11, depreciation_amortization_per_share: 2, share_based_comp_per_share: 1 },
      { date: '2025-12', operating_cash_flow_per_share: 12, depreciation_amortization_per_share: 2, share_based_comp_per_share: 1 },
    ]
    const b = ownerCashBridge(annual, 10, 100)
    expect(b.status).toBe('complete')
    expect(b.averageOfPeriods.ownerCashPerShare).toBe(8)
    expect(b.averageOfPeriods.operatingCashFlowPerShare).toBe(11)
    expect(b.ownerCashVsEarningsBasePct).toBe(-20)
    expect(b.ownerCashYieldAtPricePct).toBe(8)
    expect(b.periods.map((x) => x.ownerCashPerShare)).toEqual([7, 8, 9])
  })

  it('refuses to substitute zero for missing SBC or invalid D&A', () => {
    const ok = [10, 11, 12].map((ocf, i) => ({ date: `${2023 + i}-12`, operating_cash_flow_per_share: ocf, depreciation_amortization_per_share: 2, share_based_comp_per_share: 1 }))
    expect(ownerCashBridge(ok.map((r) => ({ ...r, share_based_comp_per_share: null })), 10, 100)).toMatchObject({ status: 'incomplete', missingFields: ['share_based_comp_per_share'] })
    expect(ownerCashBridge([...ok, { date: '2026-12' }], 10, 100).status).toBe('incomplete')
    expect(ownerCashBridge(ok.slice(1), 10, 100).missingFields).toContain('three_complete_fiscal_years_required')
    expect(ownerCashBridge(ok.map((r, i) => i === 1 ? { ...r, date: '2021-12' } : r), 10, 100).missingFields).toContain('consecutive_fiscal_years')
    expect(ownerCashBridge(ok.map((r) => ({ ...r, depreciation_amortization_per_share: -0.00001 })), 10, 100)).toMatchObject({ status: 'incomplete' })
    expect(ownerCashBridge(ok.map((r) => ({ ...r, share_based_comp_per_share: ' ' })), 10, 100)).toMatchObject({ status: 'incomplete' })
    expect(ownerCashBridge(ok, 10, 100, '2024-12-31').missingFields).toContain('period_date_after_or_unknown_as_of')
    expect(ownerCashBridge(ok, 10, 100, '2025-12-31').status).toBe('complete')
    expect(artifact.entries['NYSE:EDU'].inputs.ownerCashBridge.status).toBe('incomplete')
    expect(artifact.entries['NYSE:EDU'].inputs.ownerCashBridge.missingFields).toContain('period_date_after_or_unknown_as_of')
  })

  it('attaches a bridge only to owner paths and never fabricates missing values', () => {
    expect(owner).toHaveLength(612)
    expect(owner.filter((entry) => entry.inputs.ownerCashBridge?.status === 'complete')).toHaveLength(461)
    expect(owner.filter((entry) => entry.inputs.ownerCashBridge?.status === 'incomplete')).toHaveLength(151)
    expect(valued.filter((entry) => entry.inputs.valuationPath !== 'owner-funding-consistent' && entry.inputs.ownerCashBridge).length).toBe(0)
    for (const entry of owner) {
      const b = entry.inputs.ownerCashBridge
      expect(b.schemaVersion).toBe(1)
      if (b.status !== 'complete') { expect(b.periods.length).toBeLessThanOrEqual(3); expect(b.missingFields.length).toBeGreaterThan(0); continue }
      expect(Math.abs(b.averageOfPeriods.operatingCashFlowPerShare - b.averageOfPeriods.depreciationAmortizationPerShare - b.averageOfPeriods.sbcPerShare - b.averageOfPeriods.ownerCashPerShare)).toBeLessThanOrEqual(0.002)
    }
  })

  it('pins top10 owner-cash cross-check values', () => {
    const aapl = artifact.entries['NASDAQ:AAPL'].inputs.ownerCashBridge
    expect(aapl.status).toBe('complete')
    expect(aapl.averageOfPeriods.ownerCashPerShare).toBe(6.6582)
    expect(aapl.ownerCashVsEarningsBasePct).toBe(-18.4034)
    expect(aapl.earningsBase).toBe(8.1599)
    expect(aapl.ownerCashYieldAtPricePct).toBeCloseTo(aapl.averageOfPeriods.ownerCashPerShare / artifact.entries['NASDAQ:AAPL'].price * 100, 3)
    expect(artifact.entries['NASDAQ:NVDA'].inputs.ownerCashBridge.ownerCashVsEarningsBasePct).toBe(-45.021)
    expect(artifact.entries['NASDAQ:AMZN'].inputs.ownerCashBridge.ownerCashVsEarningsBasePct).toBe(-43.5357)
    expect(artifact.entries['NASDAQ:TSLA'].inputs.ownerCashBridge.ownerCashVsEarningsBasePct).toBe(12.0156)
    expect(artifact.entries['NASDAQ:AVGO'].inputs.ownerCashBridge).toBeNull()
  })

  it('keeps the bridge off current withheld records and on current owner values', () => {
    const currentValued = Object.values(currentArtifact.entries).filter((entry) => entry.status === 'ok')
    expect(currentValued).toHaveLength(currentArtifact.coverage.valued)
    const currentOwner = currentValued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')
    expect(currentOwner.every((entry) => entry.inputs.ownerCashBridge?.schemaVersion === 1)).toBe(true)
    const withheld = Object.values(currentArtifact.entries).filter((entry) => entry.withheld)
    expect(withheld).toHaveLength(Object.keys(KNOWN_FACT_ISSUES).length)
    expect(withheld.every((entry) => !entry.inputs.ownerCashBridge)).toBe(true)
  })
})
