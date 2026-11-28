import { describe, expect, it } from 'vitest'
import { buildTenYearOutcome, classifyTenYearCash, scoreV4TenYearSafetyMargin, valueTenYearCash } from '../../scripts/research/v4-ten-year-safety-margin.mjs'

const annual = (fy) => ({ fy, periodStart: `${fy}-01-01`, periodEnd: `${fy}-12-31`, availableAt: `${fy + 1}-02-01`, source: 'synthetic-10-k', ocf: 100, capex: 20, shares: 999 })
const company = () => ({
  cik: 1, ticker: 'TEST', industry: 'Technology', split: 'development', status: 'eligible', decisionAt: '2016-03-31', entryYear: 2015,
  entryShares: 10, entrySharesSource: 'synthetic-10-k', entrySharesAvailableAt: '2016-02-01', corporateActionAttribution: { status: 'resolved' },
  baseYears: [2013, 2014, 2015].map((fy) => ({ fy, periodEnd: `${fy}-12-31`, ocf: 100, capex: 20, shares: 10 })),
  epsSeries: [2013, 2014, 2015].map((fy) => ({ fy, val: 8 })),
  revenueChecks: [2013, 2014, 2015].map((fy) => ({ fy, revenue: 1000 })),
  observations: Array.from({ length: 10 }, (_, index) => annual(2016 + index)),
  v3Forecasts: [{ status: 'ok', cashProxy: 8, marginOfSafety: 60, quote: { price: 5 }, rate: { yieldPct: 1.78 }, decisionAt: '2016-03-31' }],
})

describe('ten-year cash safety-margin scoring', () => {
  it('uses the common equity discount and separates explicit cash from continuation', () => {
    const value = valueTenYearCash(Array(10).fill(10), Array.from({ length: 10 }, (_, index) => index + 1), 10)
    expect(value.explicitOperatingValue).toBeCloseTo(61.4456, 3)
    expect(value.continuationValue).toBeCloseTo(38.5543, 3)
    expect(value.totalOperatingValue).toBeCloseTo(100, 3)
    expect(classifyTenYearCash(60, value)).toBe('supported')
    expect(classifyTenYearCash(80, value)).toBe('continuation-dependent')
    expect(classifyTenYearCash(101, value)).toBe('overturned')
  })

  it('prorates the incomplete leap year and divides by fixed entry shares', () => {
    const result = buildTenYearOutcome(company(), company().observations, 10)
    expect(result.status).toBe('resolved')
    expect(result.annualRows[0]).toMatchObject({ postStart: '2016-04-01', totalDays: 366, postDays: 275, attributableCash: 60.1093, cashPerEntryShare: 6.0109 })
    expect(result.annualRows[1]).toMatchObject({ fraction: 1, cashPerEntryShare: 8 })
    expect(result.annualRows[1].shares).toBeUndefined()
  })

  it('scores all three models and counts non-signals with supported outcomes as missed opportunities', () => {
    const fixture = company()
    fixture.v3Forecasts[0].quote.price = 9
    fixture.v3Forecasts[0].marginOfSafety = -11.1111
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [])
    expect(report.universe).toBe(1)
    expect(report.metrics.v3).toMatchObject({ signalCount: 0, missedOpportunityCount: 1, classificationCounts: { supported: 1 } })
    expect(report.metrics.zeroGrowthCash).toMatchObject({ outputCount: 1, signalCount: 0, missedOpportunityCount: 1 })
    expect(report.metrics.symmetricBlend).toMatchObject({ outputCount: 1, signalCount: 0, missedOpportunityCount: 1 })
    expect(report.securities[0]).toMatchObject({ discountRatePct: 10, cashWeight: 0.5, weightStatus: 'prior-only', outcome: { classification: 'supported' } })
    expect(report.rows).toHaveLength(3)
  })

  it('fails closed on changed claims and refuses to score a holdout', () => {
    const fixture = company()
    fixture.corporateActionAttribution = { status: 'unresolved' }
    expect(buildTenYearOutcome(fixture, fixture.observations, 10)).toMatchObject({ status: 'unresolved', classification: 'insufficient-evidence' })
    expect(() => scoreV4TenYearSafetyMargin({ split: 'final-holdout', companies: [fixture] }, [])).toThrow('development-only')
  })
})
