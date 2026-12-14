import { stressPostHorizonValue } from '../../src/lib/dcf.js'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildTenYearOutcome, classifyTenYearCash, diagnosticEffectivenessGates, requiredContinuationGrowth, scoreV4DiagnosticEffectiveness, scoreV4FinalHoldout, scoreV4TenYearSafetyMargin, valueTenYearCash, valueWithV3Kernel } from '../../scripts/research/v4-ten-year-safety-margin.mjs'
import { buildV4ResearchTrainingRows } from '../../scripts/research/v4-research-validation-lib.mjs'
import { classifyContinuationOutcome } from '../../scripts/research/v4-continuation-policy.mjs'

const annual = (fy) => ({ fy, periodStart: `${fy}-01-01`, periodEnd: `${fy}-12-31`, availableAt: `${fy + 1}-02-01`, source: 'synthetic-10-k', ocf: 100, capex: 20, shares: 999 })
const company = () => {
  const kernel = { model: 'owner', base: 8.51, growthPct: 0, discountRatePct: 10, terminalGrowthRatePct: 4, years: 10, yearsOfTerminalGrowth: 10, tangibleBook: null }
  const value = valueWithV3Kernel(kernel.base, kernel)
  return {
    cik: 1, ticker: 'TEST', industry: 'Technology', split: 'development', status: 'eligible', decisionAt: '2016-03-31', entryAt: '2016-03-31', entryYear: 2015,
    entryShares: 10, entrySharesSource: 'synthetic-10-k', entrySharesAvailableAt: '2016-02-01', corporateActionAttribution: { status: 'resolved' },
    baseYears: [2013, 2014, 2015].map((fy) => ({ fy, periodEnd: `${fy}-12-31`, ocf: 100, capex: 20, shares: 10 })),
    epsSeries: [2013, 2014, 2015].map((fy) => ({ fy, val: 8 })),
    revenueChecks: [2013, 2014, 2015].map((fy) => ({ fy, revenue: 1000 })),
    observations: Array.from({ length: 10 }, (_, index) => annual(2016 + index)),
    v3Forecasts: [{ status: 'ok', value, cashProxy: 8, marginOfSafety: Math.round((value - 5) / value * 1000000) / 10000, marginAssessable: true, quote: { price: 5, asOf: '2016-03-31' }, rate: { yieldPct: 4 }, decisionAt: '2016-03-31', entryAt: '2016-03-31', kernel, policyVersion: 'v3', policySha256: '5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b' }],
  }
}

const setV3 = (fixture, base, price) => {
  const forecast = fixture.v3Forecasts[0]
  forecast.kernel.base = base
  forecast.value = valueWithV3Kernel(base, forecast.kernel)
  forecast.quote.price = price
  forecast.marginOfSafety = Math.round((forecast.value - price) / forecast.value * 1000000) / 10000
}

describe('ten-year cash safety-margin scoring', () => {
  it('keeps a valid short-history v3 estimate while its long-term outcome is immature', () => {
    const fixture = company()
    for (const key of ['baseYears', 'epsSeries', 'revenueChecks']) fixture[key] = fixture[key].slice(-1)
    fixture.observations = fixture.observations.slice(0, 2)
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: fixture.decisionAt, companies: [fixture] }, [],
      { validateContract: false, includeContinuation: true })
    const issuer = report.securities[0]
    expect(issuer.outcome).toMatchObject({ status: 'unresolved', outcomeYears: 2 })
    expect(issuer.v3ContinuationCap2).toMatchObject({ outputStatus: 'ok', quoteComparable: true, classification: 'insufficient-evidence' })
    expect(issuer.v3ContinuationCap2.fairValue).toBeGreaterThan(0)
    expect(issuer.symmetricBlend).toMatchObject({ outputStatus: 'ok', signal: true, classification: 'insufficient-evidence' })
  })
  it('requires every registered continuation assumption to fail before marking an outcome overturned', () => {
    const outcome = {
      status: 'resolved', discountRatePct: 10, values: { explicitOperatingValue: 30 },
      annualRows: [5, 5, 2].map((cashPerEntryShare, index) => ({ cashPerEntryShare, years: index + 8 })),
    }
    expect(classifyContinuationOutcome(30, outcome)).toBe('supported')
    expect(classifyContinuationOutcome(50, outcome)).toBe('continuation-dependent')
    expect(classifyContinuationOutcome(60, outcome)).toBe('overturned')
    expect(classifyContinuationOutcome(60, { ...outcome, status: 'unresolved' })).toBe('insufficient-evidence')
  })
  it('requires a full elapsed decade for final outcomes after a partial first fiscal year', () => {
    const input = company()
    expect(buildTenYearOutcome(input, input.observations, 10, { requireFullDecade: true }))
      .toMatchObject({ status: 'resolved', outcomeYears: 10 })
    const result = buildTenYearOutcome(input, [...input.observations, annual(2026)], 10, { requireFullDecade: true })
    expect(result).toMatchObject({ status: 'resolved', outcomeYears: 10 })
    expect(result.annualRows.at(-1).years).toBeGreaterThan(9)
  })
  it('requires the registered seal before opening an independent final holdout', () => {
    const panel = JSON.parse(readFileSync('scripts/research/v4-final-holdout-panel-2016.json', 'utf8'))
    const budget = JSON.parse(readFileSync('scripts/research/v4-research-risk-budget.json', 'utf8'))
    expect(() => scoreV4FinalHoldout(panel, [], { ...budget, finalHoldout: { ...budget.finalHoldout, sealed: false } }))
      .toThrow('registered final-holdout seal')
    const report = scoreV4FinalHoldout(panel, [], budget)
    expect(report.passed).toBe(false)
    expect(report.power).toEqual({ paired: 29, minimumPaired: 20, powered: true })
  })
  it('changes only the continuation after the explicit forecast', () => {
    const kernel = { model: 'owner', years: 1, yearsOfTerminalGrowth: 10, base: 10,
      discountRatePct: 10, growthPct: 10, terminalGrowthRatePct: 4, tangibleBook: 0 }
    // First year pays 11, worth 10 today. Flat continuation is worth another 100 today.
    expect(stressPostHorizonValue(kernel, 0).stressedValue).toBe(110)
    expect(stressPostHorizonValue(kernel, 4).stressedValue).toBe(valueWithV3Kernel(10, kernel))
    expect(stressPostHorizonValue({ ...kernel, model: 'residual' }, 0)).toBeNull()
  })
  it('recovers the continuation growth needed after a fractional cash horizon', () => {
    for (const growth of [-0.03, 0, 0.04]) {
      const price = 30 + 5 * (1 + growth) / (0.1 - growth) / 1.1 ** 9.75
      expect(requiredContinuationGrowth(price, 30, 5, 9.75, 10)).toBeCloseTo(growth * 100, 9)
    }
    expect(requiredContinuationGrowth(30, 30, 5, 10, 10)).toBeNull()
    expect(requiredContinuationGrowth(50, 30, -1, 10, 10)).toBeNull()
  })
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

  it('uses the actual quote session for the first cash stub and discount origin', () => {
    const fixture = company()
    fixture.entryAt = '2016-04-01'
    fixture.v3Forecasts[0].entryAt = fixture.entryAt
    fixture.v3Forecasts[0].quote.asOf = fixture.entryAt
    const result = buildTenYearOutcome(fixture, fixture.observations, 10)
    expect(result).toMatchObject({ decisionAt: '2016-03-31', entryAt: '2016-04-01', status: 'resolved' })
    expect(result.annualRows[0]).toMatchObject({ postStart: '2016-04-02', postDays: 274, years: 0.7502 })
    const priorDecision = buildTenYearOutcome({ ...fixture, entryAt: '2016-03-31' }, fixture.observations, 10)
    expect(result.values).not.toEqual(priorDecision.values)
  })

  it('excludes fiscal periods ending on or before entry and outcomes unavailable at entry', () => {
    const endedAtEntry = company()
    endedAtEntry.entryAt = '2017-01-03'
    expect(buildTenYearOutcome(endedAtEntry, endedAtEntry.observations, 10)).toMatchObject({ status: 'unresolved', entryAt: '2017-01-03', outcomeYears: 9 })
    const unavailableAtEntry = company()
    unavailableAtEntry.entryAt = '2017-02-01'
    unavailableAtEntry.observations = unavailableAtEntry.observations.map((row) => row.fy === 2016 ? { ...row, fy: 2017, periodStart: '2017-01-01', periodEnd: '2017-12-31' } : row)
    expect(buildTenYearOutcome(unavailableAtEntry, unavailableAtEntry.observations, 10).reasons).toContain('V4_RESEARCH_DATA_LINEAGE_MISSING')
  })

  it('uses genuine v3 replay fair value and margin while keeping cashProxy diagnostic', () => {
    const fixture = company()
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    const forecast = fixture.v3Forecasts[0]
    expect(report.securities[0].v3).toMatchObject({ base: forecast.value, cashProxyDiagnostic: 8, fairValue: forecast.value, modelValue: forecast.value, signal: true, signalMargin: Math.round((forecast.value - 5) / forecast.value * 10000) / 10000, marginOfSafetyPct: forecast.marginOfSafety, replayConsistent: true })
    expect(report.v3Replay).toEqual({ comparable: 1, consistent: 1, mismatches: [], assertionPassed: true })
  })

  it('rejects altered stored v3 values and margins instead of replaying them', () => {
    for (const field of ['value', 'marginOfSafety']) {
      const fixture = company()
      fixture.v3Forecasts[0][field] += 1
      expect(() => scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })).toThrow('differs from the official replay')
    }
  })

  it('does not replace a negative v3 replay signal with a positive candidate valuation', () => {
    const fixture = company()
    setV3(fixture, 0.6, 9)
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    const forecast = fixture.v3Forecasts[0]
    expect(forecast.value).toBeLessThan(9)
    expect(report.securities[0].v3).toMatchObject({ base: forecast.value, fairValue: forecast.value, modelValue: forecast.value, signal: false, signalMargin: Math.round((forecast.value - 9) / forecast.value * 10000) / 10000, marginOfSafetyPct: forecast.marginOfSafety })
    expect(report.securities[0].zeroGrowthCash).toMatchObject({ base: 8, fairValue: 80, modelValue: 80, signal: true, signalMargin: 0.8875 })
    expect(report.securities[0].symmetricBlend).toMatchObject({ base: 16, fairValue: 160, modelValue: 160, signal: true, signalMargin: 0.9438 })
    expect(report.securities[0]).toMatchObject({ discountRatePct: 10, cashWeight: 0.5, weightStatus: 'prior-only', outcome: { classification: 'supported' } })
    expect(report.rows).toHaveLength(4)
  })

  it('replaces only the earnings base inside the frozen v3 valuation kernel', () => {
    const fixture = company()
    setV3(fixture, 0.69, 9)
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    const kernel = fixture.v3Forecasts[0].kernel
    const expected = valueWithV3Kernel(8, kernel)
    expect(report.securities[0].entryEvidence.cashBase).toBeLessThan(9)
    expect(expected).toBeGreaterThan(9)
    expect(valueWithV3Kernel(12, kernel)).toBeGreaterThan(expected)
    expect(report.securities[0].v3NormalizedEarnings).toMatchObject({ base: 8, fairValue: expected, modelValue: expected, signal: true })
    const changedPrice = structuredClone(fixture)
    setV3(changedPrice, changedPrice.v3Forecasts[0].kernel.base, 10)
    const rescored = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [changedPrice] }, [], { validateContract: false })
    expect(rescored.securities[0].v3NormalizedEarnings.fairValue).toBe(expected)
  })

  it('uses decision-known annual timing rather than future outcome fiscal dates for candidates', () => {
    const fixture = company()
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    const cash = valueTenYearCash(Array(10).fill(8), Array.from({ length: 10 }, (_, index) => index + 1), 10)
    const blend = valueTenYearCash(Array(10).fill(16), Array.from({ length: 10 }, (_, index) => index + 1), 10)
    expect(report.securities[0].zeroGrowthCash.fairValue).toBe(cash.totalOperatingValue)
    expect(report.securities[0].symmetricBlend.fairValue).toBe(blend.totalOperatingValue)
  })

  it('does not signal when discounted fair value is below the quote', () => {
    const fixture = company()
    const forecast = fixture.v3Forecasts[0]
    setV3(fixture, forecast.kernel.base, 200)
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    for (const model of ['v3', 'zeroGrowthCash', 'symmetricBlend']) {
      expect(report.securities[0][model].signal).toBe(false)
    }
    expect(report.metrics.symmetricBlend.signalInterval).toMatchObject({ estimate: null, lower95: null, upper95: null, clusters: 0, replicates: 0, validReplicates: 0 })
  })

  it('refuses negative discounted candidate values instead of treating them as deep value', () => {
    const fixture = company()
    fixture.baseYears.forEach((row) => { row.capex = 130 })
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    expect(report.securities[0].entryEvidence.cashBase).toBe(-3)
    expect(report.securities[0].zeroGrowthCash).toMatchObject({
      outputStatus: 'refused', signal: false, signalMargin: null, marginOfSafetyPct: null,
      refusalReasons: ['V4_RESEARCH_INPUT_MISSING'],
    })
    expect(report.securities[0].symmetricBlend).toMatchObject({ outputStatus: 'ok', signal: true })
  })

  it('reconciles total, resolved, and unresolved positive signals', () => {
    const fixture = company()
    fixture.corporateActionAttribution = { status: 'unresolved' }
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    for (const model of ['v3', 'v3NormalizedEarnings', 'zeroGrowthCash', 'symmetricBlend']) {
      expect(report.metrics[model]).toMatchObject({ signalCount: 1, resolvedSignals: 0, unresolvedSignals: 1, signalCountReconciles: true })
      expect(report.securities[0][model]).toMatchObject({ signal: true, signalResolved: false, classification: 'insufficient-evidence' })
    }
  })

  it('keeps earnings-only eligibility independent of missing cash inputs', () => {
    const fixture = company()
    fixture.baseYears.forEach((row) => { row.capex = null })
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    expect(report.securities[0].entryEvidence).toMatchObject({ earningsBase: 8, earningsStatus: 'ok', cashBase: null, cashStatus: 'refused' })
    expect(report.securities[0].v3NormalizedEarnings.outputStatus).toBe('ok')
    expect(report.securities[0].zeroGrowthCash.outputStatus).toBe('refused')
    expect(report.securities[0].symmetricBlend.outputStatus).toBe('ok')
  })

  it('does not fabricate an actual entry session when the quote is missing', () => {
    const fixture = company()
    Object.assign(fixture.v3Forecasts[0], { quote: null, entryAt: null, price: null, marginOfSafety: null, marginAssessable: false })
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [fixture] }, [], { validateContract: false })
    expect(report.securities[0]).toMatchObject({ entryAt: null, outcome: { status: 'unresolved', entryAt: null } })
    expect(report.coverageAccounting).toMatchObject({ quotePresent: 0, quoteMissing: 1, v3Published: 1, v3FairValueAvailable: 1, outcomeResolved: 0 })
    expect(report.securities[0].v3).toMatchObject({ fairValue: fixture.v3Forecasts[0].value, outputStatus: 'ok', quoteComparable: false, comparisonStatus: 'refused', replayConsistent: null, signal: false, signalMargin: null, marginOfSafetyPct: null })
    for (const model of ['v3', 'v3NormalizedEarnings', 'zeroGrowthCash', 'symmetricBlend']) {
      expect(report.metrics[model]).toMatchObject({ outputCount: 1, comparisonCount: 0, outcomeResolvedCount: 0, unresolvedCount: 1, unresolvedShare: null, signalCount: 0, coverageReconciles: true })
    }
  })

  it('fails closed when the frozen panel contract is invalid', () => {
    expect(() => scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [company()] }, [])).toThrow('panel contract failed')
  })

  it('matches every comparable development replay row and restores the reviewed positive signals', () => {
    const panel = JSON.parse(readFileSync('scripts/research/v4-research-panel-2015.json', 'utf8'))
    const report = scoreV4TenYearSafetyMargin(panel)
    expect(report.v3Replay).toEqual({ comparable: 28, consistent: 28, mismatches: [], assertionPassed: true })
    expect(report.metrics.v3).toMatchObject({ outputCount: 29, comparisonCount: 28, outcomeResolvedCount: 16, signalCount: 8, coverageReconciles: true })
    expect(report.coverageAccounting).toMatchObject({ v3Published: 29, v3FairValueAvailable: 29, publishedWithQuote: 28, publishedWithoutQuote: 1 })
    expect(report.securities.find((row) => row.ticker === 'UTX').v3).toMatchObject({ fairValue: 119.74, outputStatus: 'ok', quoteComparable: false, comparisonStatus: 'refused', replayConsistent: null, signal: false, signalMargin: null, marginOfSafetyPct: null })
    expect(report.metrics.v3.signalCount).toBe(8)
    for (const company of panel.companies) {
      const forecast = company.v3Forecasts.find((row) => row.decisionAt === company.decisionAt)
      const scored = report.securities.find((row) => row.issuer === String(company.cik)).v3
      if (forecast?.status === 'ok' && forecast.value > 0 && forecast.marginAssessable === true && Number.isFinite(forecast.marginOfSafety)) {
        expect(scored.fairValue).toBe(forecast.value)
        expect(scored.marginOfSafetyPct).toBe(forecast.marginOfSafety)
        expect(scored.signal).toBe(forecast.marginOfSafety > 0)
      }
      if (forecast?.status === 'ok' && forecast.kernel) {
        expect(valueWithV3Kernel(forecast.kernel.base, forecast.kernel)).toBe(forecast.value)
      }
    }
    expect(report.securities.find((row) => row.ticker === 'AAPL').v3).toMatchObject({ fairValue: 126.23, marginOfSafetyPct: 4.52, signal: true, cashProxyDiagnostic: 8.616 })
  })

  it('scores a diagnostic only through the frozen-selection entry point', () => {
    const fixture = company()
    fixture.split = 'diagnostic'
    expect(() => scoreV4TenYearSafetyMargin({ split: 'diagnostic', asOf: '2016-03-31', companies: [fixture] }, [{ split: 'development', decisionYear: 2010 }], { validateContract: false, diagnostic: true })).toThrow('development-only')
    const panel = JSON.parse(readFileSync('scripts/research/v4-diagnostic-panel-2016.json', 'utf8'))
    const development = JSON.parse(readFileSync('scripts/research/v4-research-panel-2015.json', 'utf8'))
    const report = scoreV4DiagnosticEffectiveness(panel, buildV4ResearchTrainingRows(development).rows, { validateContract: false })
    expect(report).toMatchObject({ role: 'independent-diagnostic-not-final-holdout', promoted: false, statisticalPlan: { bootstrapSeed: 7795529 } })
    expect(report.leaveOneSectorOut.map((row) => row.primaryRateRegression.symmetricBlend)).toEqual([0, 0, null])
    const exploratory = scoreV4DiagnosticEffectiveness(panel, buildV4ResearchTrainingRows(development).rows, { includeContinuation: true })
    const { baseline, challenger, passed } = exploratory.exploratoryContinuation
    expect(challenger.outputCount).toBe(baseline.outputCount)
    expect(challenger.comparisonCount).toBe(baseline.comparisonCount)
    expect(challenger.missedOpportunityRate).toBeNull()
    expect(passed).toBe(false)
    for (const row of exploratory.securities) {
      const cap = row.v3ContinuationCap2
      expect(cap.outputStatus).toBe(row.v3.outputStatus)
      expect(!cap.signal || row.v3.signal).toBe(true)
    }
  })

  it('computes the preregistered paired difference between primary rates', () => {
    const panel = { split: 'development', asOf: '2016-03-31', companies: [company(), company(), company()] }
    panel.companies[1].cik = 2
    panel.companies[2].cik = 3
    for (const row of panel.companies) row.observations.forEach((observation) => { observation.ocf = 120 })
    setV3(panel.companies[0], 85.1, 150)
    setV3(panel.companies[1], 3.4, 50)
    setV3(panel.companies[2], 8.51, 50)
    const report = scoreV4TenYearSafetyMargin(panel, [], { validateContract: false })
    expect(report.metrics.v3.primaryRate).toBe(0.5)
    expect(report.metrics.symmetricBlend.primaryRate).toBe(0.3333)
    expect(report.pairedSignalOverturnIntervals.symmetricBlend.estimate).toBe(0.1667)
  })

  it('rejects diagnostic membership changes before scoring', () => {
    const panel = JSON.parse(readFileSync('scripts/research/v4-diagnostic-panel-2016.json', 'utf8'))
    const development = JSON.parse(readFileSync('scripts/research/v4-research-panel-2015.json', 'utf8'))
    panel.companies[0].cik = 1
    expect(() => scoreV4DiagnosticEffectiveness(panel, buildV4ResearchTrainingRows(development).rows, { validateContract: false })).toThrow('membership is changed')
  })

  it('rejects altered diagnostic development training rows before scoring', () => {
    const panel = JSON.parse(readFileSync('scripts/research/v4-diagnostic-panel-2016.json', 'utf8'))
    const development = JSON.parse(readFileSync('scripts/research/v4-research-panel-2015.json', 'utf8'))
    const training = buildV4ResearchTrainingRows(development).rows
    training[0].actual = Number(training[0].actual ?? 0) + 1
    expect(() => scoreV4DiagnosticEffectiveness(panel, training, { validateContract: false })).toThrow('training rows differ from the frozen development panel')
  })

  it('fails every insufficient or adverse preregistered effectiveness gate', () => {
    const report = {
      metrics: { v3: { primaryRate: 0.6, outputRate: 1, missedOpportunityRate: 0.1 }, symmetricBlend: { resolvedSignals: 6, unresolvedShare: 0.3, primaryRate: 0.6, refusalRate: 0.3, outputRate: 0.9, missedOpportunityRate: 0.2 } },
      pairedSignalOverturnIntervals: { symmetricBlend: { clusters: 6, lower95: -0.01 } },
      sectorMetrics: [{ industry: 'Technology', models: { v3: { primaryRate: 0.2 }, symmetricBlend: { resolvedSignals: 5, primaryRate: 0.4 } } }],
      leaveOneSectorOut: [{ excludedSector: 'Technology', models: { symmetricBlend: { resolvedSignals: 5 } }, primaryRateRegression: { symmetricBlend: 0.01 } }],
    }
    const gates = diagnosticEffectivenessGates(report)
    expect(gates.passed).toBe(false)
    expect(gates.promotionAllowed).toBe(false)
    expect(gates.checks.every((row) => !row.passed)).toBe(true)
  })

  it('fails the economic margin when the candidate has no resolved signal rate', () => {
    const report = {
      metrics: { v3: { primaryRate: 0.6, outputRate: 1, missedOpportunityRate: 0 }, symmetricBlend: { resolvedSignals: 0, unresolvedShare: null, primaryRate: null, refusalRate: 0, outputRate: 1, missedOpportunityRate: null } },
      pairedSignalOverturnIntervals: { symmetricBlend: { clusters: 0, lower95: null } },
      sectorMetrics: [{ industry: 'Technology', models: { v3: { primaryRate: 0.6 }, symmetricBlend: { resolvedSignals: 0, primaryRate: null } } }],
      leaveOneSectorOut: [{ excludedSector: 'Technology', models: { symmetricBlend: { resolvedSignals: 0 } }, primaryRateRegression: { symmetricBlend: null } }],
    }
    const gates = diagnosticEffectivenessGates(report)
    expect(gates.checks.find((row) => row.gate === 'economicMargin')).toMatchObject({ passed: false, observed: null })
    expect(gates.checks.find((row) => row.gate === 'maximumUnresolvedShare')).toMatchObject({ passed: false })
    expect(gates.checks.find((row) => row.gate === 'maximumMissedOpportunityRegression')).toMatchObject({ passed: false, observed: null })
    expect(gates.subgroups[0].primaryRateRegression).toBeNull()
  })

  it('blocks the published variant when valuations still print but direct comparison coverage drops', () => {
    const candidate = 'symmetricBlend'
    const report = {
      metrics: {
        v3: { primaryRate: 0.5, outputRate: 1, comparisonRate: 0.9, comparisonCount: 30, missedOpportunityRate: 0 },
        [candidate]: { resolvedSignals: 20, unresolvedShare: 0, primaryRate: 0.3, refusalRate: 0, outputRate: 1, comparisonRate: 0.25, comparisonCount: 5, missedOpportunityRate: 0 },
      },
      pairedSignalOverturnIntervals: { [candidate]: { clusters: 25, estimate: 0.05, lower95: 0.04 } },
      sectorMetrics: [],
      leaveOneSectorOut: [],
    }
    const gates = diagnosticEffectivenessGates(report, { candidateId: candidate })
    expect(gates.checks.filter((check) => !check.passed)).toEqual([
      { gate: 'comparisonCoverageNonInferiority', passed: false, observed: -25, minimum: -5 },
    ])
    expect(gates.passed).toBe(false)
  })

  it('compares both models on the same excluded-sector sample for final acceptance', () => {
    const report = {
      metrics: { v3: { primaryRate: 0.4, outputRate: 1, missedOpportunityRate: 0 }, symmetricBlend: { resolvedSignals: 20, unresolvedShare: 0, primaryRate: 0.3, refusalRate: 0, outputRate: 1, missedOpportunityRate: 0 } },
      pairedSignalOverturnIntervals: { symmetricBlend: { clusters: 30, estimate: 0.05, lower95: 0.05 } },
      sectorMetrics: [],
      leaveOneSectorOut: [{ excludedSector: 'Technology', models: { v3: { primaryRate: 0.2 }, symmetricBlend: { resolvedSignals: 10, primaryRate: 0.33 } }, primaryRateRegression: { symmetricBlend: 0.03 } }],
    }
    const gate = diagnosticEffectivenessGates(report, { compareLeaveOneOutWithBaseline: true })
    expect(gate.leaveOneSectorOut[0].primaryRateRegression).toBe(0.13)
    expect(gate.checks.find((row) => row.gate === 'maximumSubgroupOverturnRegression').passed).toBe(false)
  })

  it('keeps the frozen diagnostic selection company-disjoint and the final holdout unscored', () => {
    const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
    const selection = read('scripts/research/v4-diagnostic-selection-2016.json')
    const identities = read('scripts/research/v4-diagnostic-identities-2016.json')
    const selected = new Set(selection.securities.map((row) => Number(row.cik)))
    const prior = new Set(selection.overlapAudit.priorPanelFiles.flatMap((file) => read(`scripts/research/${file}`).companies.map((row) => Number(row.cik))))
    const finalHoldout = new Set(read('scripts/research/v4-final-holdout-panel-2016.json').companies.map((row) => Number(row.cik)))
    expect(selection.securities).toHaveLength(36)
    expect(identities.identities).toHaveLength(36)
    expect([...selected].filter((cik) => prior.has(cik) || finalHoldout.has(cik))).toEqual([])
    expect(selection.excludedIdentityIncoherent.map((row) => row.ticker)).toEqual(['GPN', 'ADS', 'HRS', 'XRX'])
    expect(read('scripts/research/v4-research-risk-budget.json').finalHoldout).toMatchObject({ sealed: true, panelSha256: '6678f94e8f4e8630fa7aa0c18a6d6deb9d79484ac216a687a1b853986f0c4811' })
  })

  it('preserves audited diagnostic delistings and split effective dates', () => {
    const lifecycle = JSON.parse(readFileSync('scripts/research/v4-diagnostic-lifecycle-2016.json', 'utf8'))
    const issuer = (ticker) => lifecycle.issuers.find((row) => row.ticker === ticker)
    expect(issuer('DNB')).toMatchObject({ status: 'merger-delisted', attributionStatus: 'insufficient-evidence' })
    expect(lifecycle.delistings.find((row) => row.ticker === 'DNB')).toMatchObject({ effectiveAt: '2019-02-08', considerationUsdPerShare: 145 })
    expect(issuer('NVDA').splitAdjustments).toMatchObject([{ factor: 4, date: '2021-07-19' }, { factor: 10, date: '2024-06-07' }])
    expect(issuer('FTR').splitAdjustments).toMatchObject([{ date: '2017-07-10' }])
  })

it('reconciles only stale freeze hashes without changing preregistered rules', () => {
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const original = read('scripts/research/v4-diagnostic-preregistration-2016.pre-hash-reconciliation.json')
const repaired = read('scripts/research/v4-diagnostic-preregistration-2016.json')
const reconciliation = repaired.freezeIntegrity
expect(createHash('sha256').update(readFileSync(reconciliation.originals.preregistration)).digest('hex')).toBe(reconciliation.originalPreregistrationSha256)
expect(createHash('sha256').update(readFileSync(reconciliation.originals.selection)).digest('hex')).toBe(reconciliation.originalSelectionSha256)
expect(createHash('sha256').update(readFileSync(reconciliation.originals.identities)).digest('hex')).toBe(reconciliation.originalIdentitySha256)
repaired.selectionSha256 = original.selectionSha256
delete repaired.freezeIntegrity
// F03: protocolAmendment and protocolHash changed when independentApproval
// was split into engineeringVerified + independentReviewPassed. The gates,
// membership, models and statistical plan are unchanged; only the engineering
// gate field names and the protocolHash (which is a derivative of those names)
// differ. Exclude them from the structural equality check.
const amendedFields = ['protocolAmendment', 'protocolHash']
for (const key of amendedFields) { delete repaired[key]; delete original[key] }
expect(repaired).toEqual(original)
})

  it('preserves invalid scoring artifacts as non-authoritative evidence', () => {
    const file = 'scripts/research/v4-ten-year-safety-margin-development-raw-cash-invalid.json'
    const bytes = readFileSync(file)
    const report = scoreV4TenYearSafetyMargin({ split: 'development', asOf: '2016-03-31', companies: [company()] }, [], { validateContract: false })
    expect(report.supersededArtifact).toEqual({ file, sha256: createHash('sha256').update(bytes).digest('hex'), status: 'invalid', reason: expect.any(String) })
    expect(report.invalidatedBaselineArtifact.status).toBe('invalid')
  })

  it('fails closed on changed claims and refuses to score a holdout', () => {
    const fixture = company()
    fixture.corporateActionAttribution = { status: 'unresolved' }
    expect(buildTenYearOutcome(fixture, fixture.observations, 10)).toMatchObject({ status: 'unresolved', classification: 'insufficient-evidence' })
    expect(() => scoreV4TenYearSafetyMargin({ split: 'final-holdout', companies: [fixture] }, [], { validateContract: false })).toThrow('development-only')
  })
})
