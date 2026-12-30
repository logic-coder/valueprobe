import { readFileSync } from 'node:fs'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'
import { describe, expect, it } from 'vitest'
import { ownerCashBridge } from '../../src/lib/ownerCashBridge.js'
import { ownerCashCapexEnvelope } from '../../src/lib/ownerCashCapexEnvelope.js'

// Counts and summary are pinned to the frozen 2026-12-29 baseline. Current
// withheld records are checked separately so old evidence is not rewritten.
const artifact = JSON.parse(readFileSync('scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json', 'utf8'))
const currentArtifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const owner = valued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')
const envelopes = owner.map((entry) => entry.inputs.ownerCashCapexEnvelope)

const annual = [
  { date: '2023-12', operating_cash_flow_per_share: 10, depreciation_amortization_per_share: 2, share_based_comp_per_share: 1, capex_per_share: 3 },
  { date: '2024-12', operating_cash_flow_per_share: 11, depreciation_amortization_per_share: 2, share_based_comp_per_share: 1, capex_per_share: 3 },
  { date: '2025-12', operating_cash_flow_per_share: 12, depreciation_amortization_per_share: 2, share_based_comp_per_share: 1, capex_per_share: 4 },
]

describe('reported-capex owner-cash envelope diagnostic', () => {
  it('subtracts reported total capex, not only the D&A maintenance proxy', () => {
    const bridge = ownerCashBridge(annual, 10, 100)
    const envelope = ownerCashCapexEnvelope(annual, bridge, 10, 100)
    expect(envelope.status).toBe('complete')
    expect(envelope.periods.map((row) => row.residualCashPerShare)).toEqual([6, 7, 7])
    expect(envelope.averageOfPeriods).toEqual({ operatingCashFlowPerShare: 11, depreciationAmortizationPerShare: 2, capexPerShare: 3.3333, sbcPerShare: 1, residualCashPerShare: 6.6667 })
    expect(envelope.capexToDepreciationAmortizationRatio).toBe(1.6667)
    expect(envelope.capexExcessOverDepreciationAmortizationPerShare).toBe(1.3333)
    expect(envelope.averageOfPeriods.residualCashPerShare).toBeLessThan(bridge.averageOfPeriods.ownerCashPerShare)
    expect(envelope.residualCashVsEarningsBasePct).toBe(-33.333)
    expect(envelope.residualCashYieldAtPricePct).toBe(6.6667)
  })

  it('does not substitute zero for missing, negative or non-finite capex', () => {
    const bridge = ownerCashBridge(annual, 10, 100)
    for (const bad of [null, '', -0.00001, Infinity]) {
      const incomplete = annual.map((row, index) => index === 1 ? { ...row, capex_per_share: bad } : row)
      const envelope = ownerCashCapexEnvelope(incomplete, bridge, 10, 100)
      expect(envelope.status).toBe('incomplete')
      expect(envelope.missingFields).toEqual(['capex_per_share'])
      expect(envelope.periods[1].residualCashPerShare).toBeNull()
      expect(envelope.averageOfPeriods).toBeUndefined()
    }
    expect(ownerCashCapexEnvelope(annual.slice(1), bridge, 10, 100).status).toBe('incomplete')
    expect(ownerCashCapexEnvelope(annual, bridge, 10, 100).status).toBe('complete')
    expect(ownerCashCapexEnvelope(annual.map((row) => ({ ...row, capex_per_share: 0 })), bridge, 10, 100).status).toBe('complete')
    expect(ownerCashCapexEnvelope(annual, ownerCashBridge(annual.map((row) => ({ ...row, share_based_comp_per_share: null })), 10, 100), 10, 100)).toBeNull()
  })

  it('attaches only the bridge-complete owner path and does not fabricate capex', () => {
    expect(owner).toHaveLength(612)
    expect(owner.filter((entry) => entry.inputs.ownerCashBridge.status === 'complete')).toHaveLength(461)
    expect(envelopes.filter(Boolean)).toHaveLength(461)
    expect(envelopes.filter((row) => row?.status === 'complete')).toHaveLength(420)
    expect(envelopes.filter((row) => row?.status === 'incomplete')).toHaveLength(41)
    expect(envelopes.filter((row) => row === null)).toHaveLength(151)
    expect(valued.filter((entry) => entry.inputs.valuationPath !== 'owner-funding-consistent' && entry.inputs.ownerCashCapexEnvelope).length).toBe(0)
    expect(envelopes.filter((row) => row?.status === 'incomplete').every((row) => row.missingFields.includes('capex_per_share'))).toBe(true)
    const complete = envelopes.filter((row) => row?.status === 'complete')
    for (const row of complete) {
      const avg = row.averageOfPeriods
      expect(Math.abs(avg.operatingCashFlowPerShare - avg.capexPerShare - avg.sbcPerShare - avg.residualCashPerShare)).toBeLessThanOrEqual(0.0002)
      expect(Math.abs(row.capexToDepreciationAmortizationRatio - avg.capexPerShare / avg.depreciationAmortizationPerShare)).toBeLessThan(0.00011)
      expect(Math.abs(row.capexExcessOverDepreciationAmortizationPerShare - (avg.capexPerShare - avg.depreciationAmortizationPerShare))).toBeLessThan(0.00011)
      expect(Math.abs(row.residualCashVsEarningsBasePct - (avg.residualCashPerShare / row.earningsBase - 1) * 100)).toBeLessThan(0.002)
    }
    expect(complete.filter((row) => row.averageOfPeriods.residualCashPerShare < row.earningsBase)).toHaveLength(294)
    expect(complete.filter((row) => row.averageOfPeriods.residualCashPerShare > row.earningsBase)).toHaveLength(126)
    expect(complete.filter((row) => row.averageOfPeriods.residualCashPerShare < 0)).toHaveLength(45)
    expect(complete.filter((row) => row.capexToDepreciationAmortizationRatio > 1)).toHaveLength(268)
    expect(complete.filter((row) => row.capexToDepreciationAmortizationRatio > 2)).toHaveLength(75)
    const completeEntries = owner.filter((entry) => entry.inputs.ownerCashCapexEnvelope?.status === 'complete')
    expect(completeEntries.every((entry) => ['NASDAQ', 'NYSE'].includes(entry.symbol.split(':')[0]))).toBe(true)
    expect(owner.filter((entry) => !['NASDAQ', 'NYSE'].includes(entry.symbol.split(':')[0]) && entry.inputs.ownerCashCapexEnvelope).length).toBe(0)
    const summary = JSON.parse(readFileSync('docs/evidence/v4-capex-envelope-2026-12-25/summary.json', 'utf8'))
    expect(summary.coverage).toMatchObject({ valued: 937, ownerPath: 612, bridgeComplete: 461, complete: 420, incompleteMissingCapex: 41, prerequisiteNull: 151, completeOfValuedPct: 44.8239, completeOfOwnerPct: 68.6275, completeOfBridgeCompletePct: 91.1063, completeByExchange: { NASDAQ: 157, NYSE: 263 }, allCompleteAreUsListed: true, nonUsOwnerPathWithEnvelope: 0 })
    expect(summary.coverage.medianEarningsBase).toEqual({ complete: 4.4189, incompleteMissingCapex: 3.4624, prerequisiteNull: 2.6507 })
    expect(summary.coverage.medianPrice).toEqual({ complete: 123.105, incompleteMissingCapex: 73.14, prerequisiteNull: 50.11 })
    const transitions = { belowToBelow: 0, belowToAbove: 0, aboveToBelow: 0, aboveToAbove: 0 }
    for (const entry of completeEntries) {
      const beforeBelow = entry.inputs.ownerCashBridge.averageOfPeriods.ownerCashPerShare < entry.inputs.earningsBase
      const afterBelow = entry.inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare < entry.inputs.earningsBase
      const key = (beforeBelow ? 'below' : 'above') + 'To' + (afterBelow ? 'Below' : 'Above')
      transitions[key]++
    }
    expect(transitions).toEqual({ belowToBelow: 221, belowToAbove: 35, aboveToBelow: 73, aboveToAbove: 91 })
    expect(valued).toHaveLength(937)
    expect(artifact.coverage.refused).toBe(182)
    expect(valued.filter((entry) => entry.inputs.comparability === 'comparable')).toHaveLength(200)
    expect(valued.filter((entry) => entry.inputs.pointEstimateAllowed)).toHaveLength(200)
    expect(valued.filter((entry) => entry.marginOfSafety !== null)).toHaveLength(197)
  })

  it('pins top-10 total-capex residual values and the AVGO null path', () => {
    const aapl = artifact.entries['NASDAQ:AAPL'].inputs.ownerCashCapexEnvelope
    expect(aapl.averageOfPeriods.capexPerShare).toBe(0.6916)
    expect(aapl.averageOfPeriods.residualCashPerShare).toBe(6.7781)
    expect(aapl.capexToDepreciationAmortizationRatio).toBe(0.8524)
    expect(aapl.residualCashVsEarningsBasePct).toBe(-16.934)
    expect(aapl.averageOfPeriods.residualCashPerShare).toBeGreaterThan(artifact.entries['NASDAQ:AAPL'].inputs.ownerCashBridge.averageOfPeriods.ownerCashPerShare)
    expect(artifact.entries['NASDAQ:NVDA'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(2.2955)
    expect(artifact.entries['NASDAQ:GOOGL'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(3.8876)
    expect(artifact.entries['NASDAQ:GOOGL'].inputs.ownerCashCapexEnvelope.residualCashVsEarningsBasePct).toBe(-53.3749)
    expect(artifact.entries['NASDAQ:MSFT'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(7.9308)
    expect(artifact.entries['NASDAQ:AMZN'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(0.2358)
    expect(artifact.entries['NASDAQ:META'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(11.9016)
    expect(artifact.entries['NASDAQ:TSLA'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(0.715)
    expect(artifact.entries['NASDAQ:WMT'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(1.414)
    expect(artifact.entries['NASDAQ:MU'].inputs.ownerCashCapexEnvelope.averageOfPeriods.residualCashPerShare).toBe(16.8006)
    expect(artifact.entries['NASDAQ:AVGO'].inputs.ownerCashCapexEnvelope).toBeNull()
  })

  it('keeps the envelope off current withheld records and every other current path', () => {
    const currentValued = Object.values(currentArtifact.entries).filter((entry) => entry.status === 'ok')
    expect(currentValued).toHaveLength(currentArtifact.coverage.valued)
    expect(currentValued.every((entry) => entry.inputs.valuationPath !== 'owner-funding-consistent' || entry.inputs.ownerCashCapexEnvelope !== undefined)).toBe(true)
    const withheld = Object.values(currentArtifact.entries).filter((entry) => entry.withheld)
    expect(withheld).toHaveLength(Object.keys(KNOWN_FACT_ISSUES).length)
    expect(withheld.every((entry) => !entry.inputs.ownerCashCapexEnvelope)).toBe(true)
  })
})
