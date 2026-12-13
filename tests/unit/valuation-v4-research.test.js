import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  annualEvidence, crpsSamples, evaluateV4Research, fitAccrualPersistence, fitCashWeight, intervalCoverage,
  ownerEarningsFromInputs, presentValueOfFlows, terminalValue, winklerScore,
} from '../../src/lib/valuationV4Research.js'
import { V4_RESEARCH_PROTOCOL, V4_RESEARCH_REASON_CODES, v4ResearchPromotionBlockers, v4ResearchProtocolHash } from '../../scripts/research/v4-research-protocol.mjs'

const annual = [
  { date: '2020-12-31', eps_without_nri: 5, free_cash_flow_per_share: 1, book_value_per_share: 40, revenue_per_share: 100, capex_per_share: 10, sbc_per_share: 1, depreciation_per_share: 2 },
  { date: '2021-12-31', eps_without_nri: 4, free_cash_flow_per_share: -2, book_value_per_share: 44, revenue_per_share: 110, capex_per_share: 12, sbc_per_share: 1, depreciation_per_share: 2 },
  { date: '2022-12-31', eps_without_nri: 6, free_cash_flow_per_share: 3, book_value_per_share: 48, revenue_per_share: 120, capex_per_share: 14, sbc_per_share: 1, depreciation_per_share: 3 },
]

describe('v4 research protocol', () => {
  it('keeps the sealed holdout promotion closed', () => {
    expect(V4_RESEARCH_PROTOCOL.version).toBe('v4')
    expect(V4_RESEARCH_PROTOCOL.promoted).toBe(false)
    expect(V4_RESEARCH_PROTOCOL.officialBaseline).toBe('v3')
    expect(v4ResearchPromotionBlockers()).not.toContain('V4_RESEARCH_FINAL_HOLDOUT_UNSEALED')
    const unsealed = structuredClone(V4_RESEARCH_PROTOCOL)
    unsealed.split.finalHoldout.sealed = false
    expect(v4ResearchPromotionBlockers(unsealed)).toContain('V4_RESEARCH_FINAL_HOLDOUT_UNSEALED')
    expect(v4ResearchProtocolHash()).toMatch(/^[a-f0-9]{64}$/)
    expect(new Set(V4_RESEARCH_REASON_CODES).size).toBe(V4_RESEARCH_REASON_CODES.length)
  })

  it('binds the unsealed final holdout to the auditable company-disjoint roster', () => {
    const universe = JSON.parse(readFileSync(resolve('scripts/research/v4-final-holdout-universe-2016.json'), 'utf8'))
    const hash = createHash('sha256').update(JSON.stringify(universe.securities.map(({ industry, ticker, cik, name }) => ({ industry, ticker, cik, name })))).digest('hex')
    expect(hash).toBe(V4_RESEARCH_PROTOCOL.split.finalHoldout.universeHash)
    expect(universe.securities).toHaveLength(36)
    expect(new Set(universe.securities.map((row) => row.cik)).size).toBe(36)
    expect(universe.excludedCiks).toHaveLength(universe.excludedIssuerCount)
    expect(universe.securities.every((row) => !universe.excludedCiks.includes(row.cik))).toBe(true)
    for (const [industry, target] of Object.entries(V4_RESEARCH_PROTOCOL.split.finalHoldout.sectorTarget)) {
      expect(universe.securities.filter((row) => row.industry === industry)).toHaveLength(target)
    }
    expect(V4_RESEARCH_PROTOCOL.metrics.safetyMargin.continuation.growth).toBe(0)
    expect(V4_RESEARCH_PROTOCOL.metrics.safetyMargin.classifications.insufficientEvidence).toContain('never-counted-as-supported')
  })
})

describe('v4 research cash forecast challengers', () => {
  it('keeps negative cash years instead of selecting only positive cash histories', () => {
    const evidence = annualEvidence(annual)
    expect(evidence.status).toBe('ok')
    expect(evidence.cashBase).toBe(1)
    expect(evidence.features.negativeCashYears).toBe(1)
    expect(evidence.features.accrualMedian).toBe(4)
  })

  it('refuses gapped or stale paired histories', () => {
    expect(annualEvidence(annual.slice(1)).reasons).toContain('V4_RESEARCH_NON_CONSECUTIVE_HISTORY')
    expect(annualEvidence([...annual.slice(0, 2), { ...annual[2], free_cash_flow_per_share: null }]).reasons).toContain('V4_RESEARCH_INPUT_MISSING')
  })

  it('follows the reported fiscal year instead of the calendar stamp for January fiscal-year ends', () => {
    const january = annual.map((row, index) => ({ ...row, fy: 2020 + index, date: `${2021 + index}-01-02` }))
    expect(annualEvidence(january).status).toBe('ok')
  })

  it('moves symmetrically in both directions and marks prior-only weights', () => {
    const down = evaluateV4Research(annual)
    expect(down.candidates.symmetricBlend.base).toBe(3)
    expect(down.reasons).toContain('V4_RESEARCH_WEIGHT_PRIOR_ONLY')
    expect(down.pointEstimateAllowed).toBe(false)
    const up = evaluateV4Research(annual.map((row) => ({ ...row, free_cash_flow_per_share: row.free_cash_flow_per_share + 10 })), {
      fittedWeights: { cashWeight: 0.5, rawCashWeight: 0.5, observations: 10, status: 'fitted' },
    })
    expect(up.candidates.symmetricBlend.base).toBeGreaterThan(up.candidates.zeroGrowthEarnings.base)
    expect(up.pointEstimateAllowed).toBe(true)
  })

  it('never promotes prior-only or unsubstantiated weights to fitted', () => {
    const prior = fitCashWeight([])
    const priorResult = evaluateV4Research(annual, { fittedWeights: prior })
    expect(priorResult.status).toBe('prior-only')
    expect(priorResult.reasons).toContain('V4_RESEARCH_WEIGHT_PRIOR_ONLY')
    expect(priorResult.pointEstimateAllowed).toBe(false)

    const unsubstantiated = evaluateV4Research(annual, {
      fittedWeights: { cashWeight: 0.5, rawCashWeight: 0.5, observations: 0, status: 'fitted' },
    })
    expect(unsubstantiated.status).toBe('prior-only')
    expect(unsubstantiated.pointEstimateAllowed).toBe(false)
  })

  it('fits cash weights on training outcomes and shrinks them toward one half', () => {
    const training = Array.from({ length: 10 }, () => ({ earnings: 2, cash: 8, actual: 8 }))
    const fitted = fitCashWeight(training)
    expect(fitted.rawCashWeight).toBe(0.75)
    expect(fitted.cashWeight).toBeGreaterThan(0.5)
    expect(fitted.cashWeight).toBeLessThan(0.75)
    expect(fitCashWeight([]).status).toBe('prior-only')
  })

  it('fits accrual persistence without letting one training sample dominate', () => {
    const fitted = fitAccrualPersistence(Array.from({ length: 10 }, () => ({ earnings: 10, accrual: 4, actual: 10 })))
    expect(fitted.rawPersistence).toBe(0)
    expect(fitted.persistence).toBeGreaterThan(0)
    expect(fitted.persistence).toBeLessThan(0.5)
    expect(fitAccrualPersistence([]).status).toBe('prior-only')
  })

  it('does not invent owner earnings when maintenance investment is unavailable', () => {
    expect(ownerEarningsFromInputs({ eps: 5, depreciation: 2, maintenanceCapex: 1 }).reasons).toContain('V4_RESEARCH_INPUT_MISSING')
    expect(ownerEarningsFromInputs({ eps: 5, depreciation: 2, maintenanceCapex: 1, incrementalWorkingCapital: 0.5 }).value).toBe(5.5)
  })
})

describe('v4 research terminal and probabilistic scoring', () => {
  it('ties terminal growth to reinvestment and return on capital', () => {
    const result = terminalValue({ nopat: 100, terminalGrowth: 4, terminalRoic: 20, discountRate: 10, years: 10 })
    expect(result.effectiveGrowth).toBe(4)
    expect(result.reinvestmentRate).toBe(0.2)
    expect(result.distributableNopat).toBe(80)
  })

  it('does not reward growth when terminal ROIC is below the cost of capital', () => {
    const result = terminalValue({ nopat: 100, terminalGrowth: 4, terminalRoic: 8, discountRate: 10, years: 10 })
    expect(result.effectiveGrowth).toBe(0)
    expect(result.reinvestmentRate).toBe(0)
    expect(result.distributableNopat).toBe(100)
  })

  it('scores negative outcomes and penalizes wide or missed intervals', () => {
    expect(winklerScore(-2, -3, 1)).toBe(4)
    expect(winklerScore(-5, -3, 1)).toBe(24)
    expect(winklerScore(0, 1, -1)).toBeNull()
    expect(intervalCoverage([{ actual: -2, low: -3, high: 1 }, { actual: 4, low: -3, high: 1 }])).toBe(0.5)
    expect(crpsSamples(0, [1, 3])).toBe(1)
    expect(presentValueOfFlows([-1, 2], 10)).toBe(0.7438)
  })
})
