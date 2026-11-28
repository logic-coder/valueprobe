import { describe, expect, it } from 'vitest'
import { presentValue, residualIncomeValue } from '../../src/lib/dcf.js'
import { evaluateV4, payoutCoverage, routeEvidence, v4Summary, V4_POLICY } from '../../src/lib/valuationV4.js'
import { buildV4Report } from '../../scripts/research/v4-shadow-lib.mjs'
import { summarizeV4Rows } from '../../scripts/research/v4-validation-lib.mjs'

const v3 = {
  status: 'ok', value: 30, price: 20,
  inputs: { base: 2, tangibleBook: 20, discountRate: 10, growth: 8, terminalGrowthRate: 2, years: 10, yearsOfTerminalGrowth: 5 },
}

const cashAnnual = [2, 4, 6].map((fcf, index) => ({
  date: `${2013 + index}-12-31`, eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: fcf,
}))

describe('v4 shadow valuation', () => {
  it('does not turn missing dividends into zero dividends or full retention', () => {
    expect(payoutCoverage([{ dividends_per_share: null }, {}])).toEqual({ years: 2, reportedYears: 0, zeroYears: 0, status: 'missing' })
    expect(payoutCoverage([{ dividends_per_share: 0 }, { dividends_per_share: 0.2 }])).toEqual({ years: 2, reportedYears: 2, zeroYears: 1, status: 'complete' })
    expect(payoutCoverage([{ dividends_per_share: 0 }, {}]).status).toBe('partial')
  })

  it('keeps financial institutions on residual income and ignores owner cash flow', () => {
    const row = evaluateV4({ financial_institution: true, classification_basis: 'industry' }, cashAnnual, { v3 })
    expect(row.value).toBe(residualIncomeValue(20, 2, 10, 8, 2, 10).fairValue)
    expect(row.model).toBe('residual-income')
    expect(row.cashBase).toBeNull()
  })

  it('uses cash when it materially leads earnings and otherwise preserves earnings', () => {
    const annual = [2, 4, 6].map((fcf, index) => ({
      date: `${2013 + index}-12`, eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: fcf,
    }))
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, { v3 })
    expect(row.cashBase).toBe(4)
    expect(row.value).toBe(presentValue(0, 10, 10, 8, 3.3333, 2, 5, false).fairValue)
    expect(row.model).toBe('normalized-cash')
    const faster = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, {
      v3: { ...v3, inputs: { ...v3.inputs, growth: 18 } },
    })
    expect(faster.value).toBe(presentValue(0, 10, 10, 18, 3.3333, 2, 5, false).fairValue)
    const midpoint = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, {
      v3: { ...v3, inputs: { ...v3.inputs, eps: 5 } },
    })
    expect(midpoint.value).toBe(presentValue(0, 10, 10, 8, 5, 2, 5, false).fairValue)
    expect(midpoint.model).toBe('earnings-cash-agreement')
    const smallLead = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual.map((row) => ({ ...row, free_cash_flow_per_share: 2.1 })), { v3 })
    expect(smallLead.model).toBe('earnings-cash-agreement')
    expect(smallLead.inputs.cashModelBase).toBe(2)
  })

  it('does not blend cash into an official midpoint a second time', () => {
    const annual = [4, 6, 8].map((fcf, index) => ({
      date: `${2013 + index}-12-31`, eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: fcf,
    }))
    const midpointV3 = {
      ...v3,
      inputs: { ...v3.inputs, eps: 4, epsNormalized: 1.3932, cashMedian: 6, baseKind: 'midpoint' },
    }
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry', earnings_base: 2 }, annual, { v3: midpointV3 })
    expect(row.inputs.earningsBase).toBe(2)
    expect(row.inputs.base).toBe(4.6667)
    expect(row.value).toBe(presentValue(0, 10, 10, 8, 4.6667, 2, 5, false).fairValue)
    const recovered = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, { v3: midpointV3 })
    expect(recovered.inputs.earningsBase).toBe(2)
  })

  it('labels an earnings fallback as a scenario when cash evidence is incomplete', () => {
    const annual = [
      { date: '2013-12-31', revenue_per_share: 10, free_cash_flow_per_share: 2 },
      { date: '2014-12-31', revenue_per_share: 10, free_cash_flow_per_share: -1 },
      { date: '2015-12-31', revenue_per_share: 10, free_cash_flow_per_share: 4 },
    ]
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, { v3 })
    expect(row).toMatchObject({ status: 'ok', model: 'earnings-proxy', comparability: 'scenario', pointEstimateAllowed: false, reasons: ['V4_CASH_UNAVAILABLE'] })
    const gapped = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, [
      { date: '2012-12-31', eps_without_nri: 2, free_cash_flow_per_share: 2 },
      { date: '2014-12-31', eps_without_nri: 2, free_cash_flow_per_share: 2 },
      { date: '2015-12-31', eps_without_nri: 2, free_cash_flow_per_share: 2 },
    ], { v3 })
    expect(gapped.cashBase).toBeNull()
  })

  it('requires accounting evidence for a verified owner route', () => {
    const annual = [{ revenue_per_share: 10, operating_income_per_share: 2 }]
    expect(routeEvidence({ financial_institution: false, classification_basis: 'none' }, annual).confidence).toBe('verified')
    expect(routeEvidence({ financial_institution: true, classification_basis: 'columns' }, []).confidence).toBe('unverified')
    expect(routeEvidence({ financial_institution: true, classification_basis: 'industry' }, []).confidence).toBe('verified')
  })

  it('marks model disagreement and tiny priced bases instead of hiding them', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const row = evaluateV4(stock, cashAnnual, { v3 })
    expect(row.status).toBe('ok')
    expect(row.model).toBe('normalized-cash')
    expect(row.pointEstimateAllowed).toBe(row.comparability === 'comparable')
    const tiny = evaluateV4(stock, cashAnnual, { v3: { ...v3, price: 1000 } })
    expect(tiny.comparability).toBe('non-comparable')
    expect(tiny.reasons).toContain('V4_TINY_PRICED_BASE')
  })

  it('never narrows the official v3 uncertainty band', () => {
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, cashAnnual, {
      v3: { ...v3, band: { low: 1, mid: 30, high: 1000 } },
    })
    expect(row.band.low).toBeLessThanOrEqual(1)
    expect(row.band.high).toBeGreaterThanOrEqual(1000)
  })

  it('labels the shadow report with the active policy version', () => {
    const report = buildV4Report({ rows: [], artifact: { generatedAt: '2026-01-01' } })
    expect(report.policyVersion).toBe(V4_POLICY.version)
    expect(report.policy.version).toBe(V4_POLICY.version)
  })

  it('keeps scenario rows out of the point-estimate validation gate', () => {
    const row = (v3Score, v4Score, comparability = 'comparable') => ({
      v3Score, v4Score, v3BiasPct: 0, v4BiasPct: 0, realisedCash: 10,
      v3Low: 1, v3High: 20, v4Low: 1, v4High: 20, v4Comparability: comparability,
    })
    const mixed = summarizeV4Rows([row(10, 5), row(10, 5), row(0, 100, 'scenario'), row(0, 100, 'scenario')])
    expect(mixed.paired).toBe(4)
    expect(mixed.pointEstimate.paired).toBe(2)
    expect(mixed.v4MedianSmapePct).toBe(52.5)
    expect(mixed.pointEstimate.v4MedianSmapePct).toBe(5)
    const undersized = summarizeV4Rows([...Array.from({ length: 14 }, () => row(10, 5)), row(10, 5, 'scenario')])
    expect(undersized.paired).toBe(15)
    expect(undersized.passesPredeclaredGates).toBe(false)
  })

  it('inherits v3 safety refusals and summarizes coverage without a price target', () => {
    const refused = evaluateV4({}, [], { v3: { status: 'refused', reasons: ['UNIT_UNRECONCILED'] } })
    expect(refused).toMatchObject({ status: 'refused', comparability: 'refused', pointEstimateAllowed: false, reasons: ['UNIT_UNRECONCILED'] })
    expect(v4Summary([refused, evaluateV4({ financial_institution: false, classification_basis: 'industry' }, cashAnnual, { v3 })]))
      .toMatchObject({ universe: 2, valued: 1, refused: 1, missingPayout: 2 })
  })
})
