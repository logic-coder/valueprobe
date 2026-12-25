import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { presentValue, residualIncomeValue } from '../../src/lib/dcf.js'
import { POLICY_VERSION, publishedValue } from '../../src/lib/policy.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { evaluateV4 as evaluateV4Raw, fundingConsistentOwnerValue, payoutCoverage, routeEvidence, v4Summary, V4_POLICY } from '../../src/lib/valuationV4.js'
import { syntheticPrepared } from './helpers/prepared.js'
import { buildV4Report } from '../../scripts/research/v4-shadow-lib.mjs'
import { buildV4Validation, relativeIntervalScore, summarizeV4Rows } from '../../scripts/research/v4-validation-lib.mjs'

const evaluateV4 = (stock, annual, options, units = {}) => evaluateV4Raw(syntheticPrepared(stock, annual, units), options)

const v3 = {
  status: 'ok', value: 30, price: 20,
  inputs: { base: 2, tangibleBook: 20, discountRate: 10, growth: 8, terminalGrowthRate: 2, years: 10, yearsOfTerminalGrowth: 5 },
}

const cashAnnual = [2, 4, 6].map((fcf, index) => ({
  date: `${2013 + index}-12-31`, eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: fcf,
}))

describe('v4 shadow valuation', () => {
  it('moves payout with the growth fade instead of freezing the first-year payout', () => {
    const result = fundingConsistentOwnerValue({ base: 2, fundingRoe: 10, growth: 8, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 })
    expect(result.payoutStart).toBeCloseTo(0.26666667, 8)
    expect(result.payoutTerminal).toBeCloseTo(0.8, 8)
    expect(result.fairValue).toBe(21.6)
    expect(result.terminalShare).toBe(0.5921)
    // The frozen first-year payout has to use 0.8 in the terminal decades too;
    // it is not the same company as one that rebalances payout with growth.
    expect(result.fairValue).toBeGreaterThan(presentValue(0, 10, 10, 8, 0.4, 2, 5, false).fairValue)
  })

  it('keeps the v4 release selector and exploratory policy distinct', () => {
    const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts
    expect(POLICY_VERSION).toBe('v4')
    expect(V4_POLICY.version).toBe('v4-shadow-12')
    expect(V4_POLICY.promoted).toBe(false)
    expect(scripts['research:check']).toContain('research:v4:research:check')
    expect(scripts['research:v4:research:check']).toContain('build-v4-research-panel.mjs --check')
    expect(scripts['research:v4:research:check']).toContain('v4-research-data-audit.mjs --check')
    expect(Object.keys(scripts).filter((name) => name.includes('v5'))).toEqual([])
  })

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
    expect(row.inputs).toMatchObject({ payoutSource: 'not-applicable', reinvestedBase: 2 })
  })

  it('half-moves a persistent earnings trend and leaves short histories alone', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const rising = [2.4, 2.7, 3, 3.3, 3.6].map((eps, index) => ({ date: `${2016 + index}-12`, eps_without_nri: eps, revenue_per_share: 10 }))
    const up = evaluateV4(stock, rising, { v3: { ...v3, inputs: { ...v3.inputs, growth5: 20 } } })
    expect(up.inputs.baseTrend).toMatchObject({ direction: 'growing' })
    expect(up.inputs.earningsBase).toBeGreaterThan(up.inputs.officialEarningsBase)
    expect(up.inputs.earningsBase).toBeCloseTo((up.inputs.officialEarningsBase + up.inputs.baseTrend.fittedBase) / 2, 3)
    const fall = rising.map((row, index) => ({ ...row, eps_without_nri: 3.6 - index * 0.35 }))
    const down = evaluateV4({ ...stock, earnings_base: 4 }, fall, { v3: { ...v3, inputs: { ...v3.inputs, base: 4, eps: 4, growth5: -15 } } })
    expect(down.inputs.baseTrend).toMatchObject({ direction: 'declining' })
    expect(down.inputs.earningsBase).toBeLessThan(down.inputs.officialEarningsBase)
    const short = evaluateV4(stock, rising.slice(-3), { v3: { ...v3, inputs: { ...v3.inputs, growth5: 20 } } })
    expect(short.inputs.baseTrend).toBeNull()
  })

  it('uses the standardized amount currency for discount and terminal, not a reporting-currency label', () => {
    const stock = { financial_institution: false, classification_basis: 'industry', exchange_: 'NASDAQ', currency: 'HK$', reporting_currency: 'CNY' }
    const rates = { USD: { value: 5.01, asOf: null, source: 'snapshot' }, CNY: { value: 1.5914, asOf: null, source: 'snapshot' } }
    const cny = evaluateV4(stock, cashAnnual, { v3, rates }, { perShareCurrency: 'CNY' })
    expect(cny.inputs.valuationCurrency).toBe('CNY')
    expect(cny.inputs.reportingCurrency).toBe('CNY')
    expect(cny.inputs.discountRate).toBe(10)
    expect(cny.inputs.terminalGrowthRate).toBe(3)
    const usd = evaluateV4(stock, cashAnnual, { v3, rates }, { perShareCurrency: 'USD' })
    expect(usd.inputs.reportingCurrency).toBe('CNY')
    expect(usd.inputs.valuationCurrency).toBe('USD')
    expect(usd.rateEvidence.currency).toBe('USD')
    expect(usd.inputs.discountRate).toBe(11.01)
    expect(usd.inputs.terminalGrowthRate).toBe(4)
  })

  it('extends the ROE fade only with consecutive excess-return evidence', () => {
    const stock = { financial_institution: true, classification_basis: 'industry' }
    const history = [2010, 2011, 2012, 2013].map((year) => ({ date: `${year}-12`, eps_without_nri: 1.5, book_value_per_share: 10 }))
    const row = evaluateV4(stock, history, { v3 })
    expect(row.inputs.excessRoeYears).toBe(4)
    expect(row.inputs.residualFadeYears).toBe(14)
    expect(row.value).toBe(residualIncomeValue(20, 2, 10, 8, 2, 10, 14).fairValue)
    expect(row.reasons).toContain('V4_EXCESS_ROE_EXTENDED')
    const below = evaluateV4(stock, history.map((entry) => ({ ...entry, eps_without_nri: 0.9 })), { v3 })
    expect(below.inputs.excessRoeYears).toBe(0)
    expect(below.inputs.residualFadeYears).toBe(10)
  })

  it('uses a funding-consistent owner-earnings path and treats cash as a cross-check', () => {
    const annual = [2, 4, 6].map((fcf, index) => ({
      date: `${2013 + index}-12`, eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: fcf,
    }))
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, { v3 })
    const expected = fundingConsistentOwnerValue({ base: 2, fundingRoe: 10, growth: 8, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 })
    expect(row.cashBase).toBe(4)
    expect(row.model).toBe('owner-earnings')
    expect(row.value).toBe(expected.fairValue)
    expect(row.inputs.payoutRatio).toBeCloseTo(0.266667, 4)
    expect(row.inputs.payoutTerminalRatio).toBeCloseTo(0.8, 4)
    expect(row.value).not.toBe(presentValue(0, 10, 10, 8, 2.8, 2, 5, false).fairValue)
    expect(row.cash.value).toBe(presentValue(0, 10, 10, 8, 4, 2, 5, false).fairValue)
    expect(row.crossModelGapPct).toBeGreaterThan(50)
    expect(row.reasons).toContain('V4_MODEL_DISAGREEMENT')
    const faster = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, {
      v3: { ...v3, inputs: { ...v3.inputs, growth: 18 } },
    })
    // 18% growth exceeds the 10% funding return. The owner path is self-funded,
    // so the evidence is retained while the discounted growth is capped at ROE.
    expect(faster.growth.start).toBe(10)
    expect(faster.inputs.growthRequested).toBe(18)
    expect(faster.inputs.growthCappedByFundingRoe).toBe(true)
    expect(faster.inputs.payoutRatio).toBeCloseTo(0.0889, 4)
    expect(faster.comparability).toBe('scenario')
    expect(faster.reasons).toContain('V4_GROWTH_EXCEEDS_FUNDING_ROE')
    expect(faster.inputs.externalFunding).toBe(false)
    expect(faster.value).toBe(fundingConsistentOwnerValue({ base: 2, fundingRoe: 10, growth: 10, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 }).fairValue)
    const midpoint = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, {
      v3: { ...v3, inputs: { ...v3.inputs, eps: 5 } },
    })
    expect(midpoint.value).toBe(fundingConsistentOwnerValue({ base: 5, fundingRoe: 25, growth: 8, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 }).fairValue)
    expect(midpoint.model).toBe('owner-earnings')
    const smallLead = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual.map((row) => ({ ...row, free_cash_flow_per_share: 2.1 })), { v3 })
    expect(smallLead.value).toBe(row.value)
    expect(smallLead.inputs).toMatchObject({ cashBase: 2.1, cashRelation: 'above-earnings', cashLead: false })
  })

  it('reports cash direction against normalized earnings, while value stays on the earnings path', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    // The 10% cash-lead flag is relative to the normalized earnings base of 2.
    for (const [cash, cashRelation, cashLead] of [
      [1.8, 'below-earnings', false],
      [2, 'equal-to-earnings', false],
      [2.19, 'above-earnings', false],
      [2.21, 'above-earnings', true],
    ]) {
      const annual = cashAnnual.map(row => ({ ...row, free_cash_flow_per_share: cash }))
      expect(evaluateV4(stock, annual, { v3 }).inputs).toMatchObject({ cashRelation, cashLead })
    }
  })

  it('keeps a broad investing-cash measure as a weak, non-point cross-check only', () => {
    const stock = { financial_institution: false, classification_basis: 'industry', cashflow_basis: 'invest' }
    const row = evaluateV4(stock, cashAnnual, { v3 })
    expect(row.value).toBe(21.6)
    expect(row.reasons).toContain('V4_CASH_BASIS_BROAD')
    expect(row.comparability).toBe('scenario')
    expect(row.pointEstimateAllowed).toBe(false)
    expect(row.cash).toMatchObject({ basis: 'invest' })
  })

  it('does not reuse a v3 midpoint or blend cash into the headline', () => {
    const annual = [4, 6, 8].map((fcf, index) => ({
      date: `${2013 + index}-12-31`, eps_without_nri: 2, revenue_per_share: 10, free_cash_flow_per_share: fcf,
    }))
    const midpointV3 = {
      ...v3,
      inputs: { ...v3.inputs, eps: 4, epsNormalized: 1.3932, cashMedian: 6, baseKind: 'midpoint' },
    }
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry', earnings_base: 2 }, annual, { v3: midpointV3 })
    expect(row.inputs.earningsBase).toBe(2)
    expect(row.inputs.base).toBe(2)
    expect(row.value).toBe(fundingConsistentOwnerValue({ base: 2, fundingRoe: 10, growth: 8, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 }).fairValue)
    const recovered = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, { v3: midpointV3 })
    expect(recovered.inputs.earningsBase).toBe(2)
  })

  it.each([
    [['2013-12', '2015-01', '2016-01'], 4],
    [['2013-12-28', '2015-01-03', '2016-01-02'], 4],
    [['2013-12-28', '2015-01', '2016-01-02'], 4],
    [['2013-12', '2014-06', '2015-12'], null],
    [['2013-01-01', '2014-02-01', '2015-02-01'], null],
    [['2013-02-28', '2014-02-29', '2015-02-28'], null],
    [['2013-12', '2015-01', '2015-01'], null],
  ])('checks cash history against fiscal close distances for %j', (dates, expected) => {
    const annual = cashAnnual.map((row, index) => ({ ...row, date: dates[index] }))
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, { v3 })
    expect(row.cashBase).toBe(expected)
  })

  it('pays out all earnings at zero growth instead of retaining against a cash ratio', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const zero = { ...v3, inputs: { ...v3.inputs, tangibleBook: null, growth: 0 } }
    const short = evaluateV4(stock, cashAnnual.map(row => ({ ...row, free_cash_flow_per_share: 0.2 })), { v3: zero })
    // No roe is available, but a flat business does not need to retain the 90%
    // that the cash-conversion fallback would otherwise imply.
    expect(short.payout).toMatchObject({ ratio: 1, source: 'assumed-full' })
    expect(short.inputs).toMatchObject({ reinvestedBase: 2, payoutSource: 'assumed-full' })
    expect(short.model).toBe('earnings-proxy')
    expect(short.value).toBe(presentValue(0, 10, 10, 0, 2, 2, 5, false).fairValue)
    expect(short.reasons).toContain('V4_MODEL_DISAGREEMENT')
    const growing = evaluateV4(stock, cashAnnual.map(row => ({ ...row, free_cash_flow_per_share: 0.2 })), { v3: { ...zero, inputs: { ...zero.inputs, growth: 8 } } })
    expect(growing.inputs).toMatchObject({ reinvestedBase: 0.2, payoutSource: 'cash-conversion' })
  })

  it('sizes retention by the incremental return once it falls below the cost', () => {
    const stock = { financial_institution: false, classification_basis: 'industry' }
    // Level ROE is 10% (base 2 over book 20), but the added cents per added book
    // dollar are about 4%: growth needs far more retention than the level claims.
    const annual = [20, 21, 22, 23, 24, 25].map((book, index) => ({
      date: `${2013 + index}-12-31`, book_value_per_share: book, eps_without_nri: 1.9 + index * 0.04,
    }))
    const cut = evaluateV4(stock, annual, { v3 })
    expect(cut.reasons).toContain('V4_REINVESTMENT_QUALITY')
    expect(cut.inputs).toMatchObject({ marginalRoe: 4, fundingRoe: 4, growthRequested: 8, growthCappedByFundingRoe: true })
    expect(cut.growth.start).toBe(4)
    expect(cut.payout).toMatchObject({ ratio: 0.0556, source: 'funding-consistent' })
    expect(cut.inputs).toMatchObject({ reinvestedBase: 0.1111 })
    expect(cut.inputs.externalFunding).toBe(false)
    expect(cut.value).toBe(fundingConsistentOwnerValue({ base: 2, fundingRoe: 4, growth: 4, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 }).fairValue)
    // The empirical incremental return is used even when it is above the level ROE;
    // it is not selected by crossing the discount rate.
    const strong = annual.map((row, index) => ({ ...row, eps_without_nri: 1.9 + index * 0.13 }))
    const kept = evaluateV4(stock, strong, { v3 })
    expect(kept.reasons).not.toContain('V4_REINVESTMENT_QUALITY')
    expect(kept.inputs.fundingRoe).toBe(13)
    expect(kept.inputs.marginalRoe).toBe(13)
  })

  it('labels an earnings fallback as a scenario when cash evidence is incomplete', () => {
    const annual = [
      { date: '2013-12-31', revenue_per_share: 10, free_cash_flow_per_share: 2 },
      { date: '2014-12-31', revenue_per_share: 10, free_cash_flow_per_share: -1 },
      { date: '2015-12-31', revenue_per_share: 10, free_cash_flow_per_share: 4 },
    ]
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, annual, { v3 })
    expect(row).toMatchObject({ status: 'ok', model: 'owner-earnings', comparability: 'scenario', pointEstimateAllowed: false })
    expect(row.reasons).toEqual(expect.arrayContaining(['V4_CASH_UNAVAILABLE', 'V4_FUNDING_ROE_LEVEL_ONLY']))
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
    expect(row.model).toBe('owner-earnings')
    expect(row.pointEstimateAllowed).toBe(row.comparability === 'comparable')
    const tiny = evaluateV4(stock, cashAnnual, { v3: { ...v3, price: 1000 } })
    expect(tiny.comparability).toBe('non-comparable')
    expect(tiny.reasons).toContain('V4_TINY_PRICED_BASE')
  })

  it('keeps cash and v3 out of the main band but preserves them in the extended diagnostic band', () => {
    const row = evaluateV4({ financial_institution: false, classification_basis: 'industry' }, cashAnnual, {
      v3: { ...v3, band: { low: 1, mid: 30, high: 1000 } },
    })
    expect(row.extendedBand.low).toBeLessThanOrEqual(1)
    expect(row.extendedBand.high).toBeGreaterThanOrEqual(1000)
    expect(row.band.low).toBeGreaterThan(1)
    expect(row.band.high).toBeLessThan(1000)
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

  it('scores relative Winkler intervals and rejects incomplete bounds', () => {
    expect(relativeIntervalScore(10, 8, 12)).toBe(0.4)
    expect(relativeIntervalScore(7, 8, 12)).toBe(2)
    expect(relativeIntervalScore(13, 8, 12)).toBe(1.0769)
    expect(relativeIntervalScore(10, 12, 8)).toBeNull()
    expect(relativeIntervalScore(0, 8, 12)).toBeNull()
    expect(relativeIntervalScore(10, null, 12)).toBeNull()
  })

  it('adopts v4 only for comparable rows and otherwise falls back to v3', () => {
    const fact = (fy, value) => ({ fy, val: value, periodEnd: fy + '-12-31', availableAt: (fy + 1) + '-02-01', source: 'synthetic-test' })
    const company = (ticker, withCash) => ({
      ticker, cik: ticker === 'CASH' ? 1 : 2, industry: 'Technology', tangibleBook: 100,
      epsSeries: Array.from({ length: 10 }, (_, index) => fact(2010 + index, 2)),
      baseYears: [2017, 2018, 2019].map((fy) => ({
        ...fact(fy, 2), ocf: withCash ? 35 : 0, capex: withCash ? 10 : 0, shares: 10,
        depreciation: 0, sbc: 0, income: 20, openingEquity: 100, operatingIncome: 20, nonoperatingGain: 0,
      })),
      revenueChecks: [2017, 2018, 2019].map((fy) => ({ ...fact(fy, 2), revenue: 100, shares: 10 })),
      observations: Array.from({ length: 10 }, (_, index) => ({ ...fact(2020 + index, 2), ocf: 30, capex: 10, shares: 10 })),
      epsObservations: Array.from({ length: 10 }, (_, index) => ({ ...fact(2020 + index, 2), eps: 2 })),
    })
    const report = buildV4Validation({ asOf: '2020-03-15', yieldPct: 4.73, companies: [company('CASH', true), company('FALLBACK', false)] })
    const cash = report.rows.find((row) => row.ticker === 'CASH')
    const fallback = report.rows.find((row) => row.ticker === 'FALLBACK')
    expect(cash.v4Comparability).toBe('comparable')
    expect(cash).toMatchObject({ hybridSource: 'v4', hybrid: cash.v4, hybridLow: cash.v4Low, hybridHigh: cash.v4High, hybridScore: cash.v4Score })
    expect(fallback.v4Comparability).toBe('scenario')
    expect(fallback).toMatchObject({ hybridSource: 'v3-fallback', hybrid: fallback.v3, hybridLow: fallback.v3Low, hybridHigh: fallback.v3High, hybridScore: fallback.v3Score })
    expect(report.summary.hybrid).toMatchObject({ paired: 2, v4Adopted: 1, v3Fallback: 1 })
  })

  it('scores the final hybrid output across both v4 adoptions and v3 fallbacks', () => {
    const rows = [
      { v3Score: 10, v4Score: 5, hybridScore: 5, hybridSource: 'v4', hybridBiasPct: 0, realisedCash: 10, v3Low: 1, v3High: 20, hybridLow: 1, hybridHigh: 20, v4Comparability: 'comparable' },
      { v3Score: 10, v4Score: 50, hybridScore: 10, hybridSource: 'v3-fallback', hybridBiasPct: 0, realisedCash: 10, v3Low: 1, v3High: 20, hybridLow: 1, hybridHigh: 20, v4Comparability: 'scenario' },
    ]
    const summary = summarizeV4Rows(rows)
    expect(summary.hybrid).toMatchObject({ paired: 2, v4Adopted: 1, v3Fallback: 1, medianSmapePct: 7.5, wins: 1, losses: 0, ties: 1 })
    expect(summary.hybridRobustness).toMatchObject({ active: 1, activeWins: 1, activeLosses: 0 })
    expect(summary.hybridRobustness.bootstrapMedianBetterPct).toBeGreaterThan(50)
  })

  it('reports no bootstrap evidence when the hybrid never differs from v3', () => {
    const row = {
      v3Score: 10, v4Score: 5, hybridScore: 10, hybridSource: 'v3-fallback', hybridBiasPct: 0,
      realisedCash: 10, v3Low: 1, v3High: 20, hybridLow: 1, hybridHigh: 20, v4Comparability: 'scenario',
    }
    const summary = summarizeV4Rows([row, row])
    expect(summary.hybridRobustness).toMatchObject({ active: 0, activeWins: 0, activeLosses: 0, bootstrapReplicates: 0, bootstrapMedianBetterPct: null })
  })

  it('gates on interval score instead of coverage and fails closed on missing bounds', () => {
    const rows = Array.from({ length: 15 }, (_, index) => ({
      v3Score: 10, v4Score: 5, v3BiasPct: 0, v4BiasPct: 0,
      realisedCash: [8, 10, 12][index % 3], v3Low: 9, v3High: 11, v4Low: 1, v4High: 19,
      v4Comparability: 'comparable',
    }))
    const wider = summarizeV4Rows(rows)
    expect(wider.pointEstimate.v3BandCoveragePct).toBe(33.3333)
    expect(wider.pointEstimate.v4BandCoveragePct).toBe(100)
    expect(wider.pointEstimate.medianWidthRatio).toBe(9)
    expect(wider.pointEstimate.v4MedianIntervalScorePct).toBeGreaterThan(wider.pointEstimate.v3MedianIntervalScorePct)
    expect(wider.passesPredeclaredGates).toBe(false)
    const equal = rows.map((row) => ({ ...row, v4Low: row.v3Low, v4High: row.v3High }))
    expect(summarizeV4Rows(equal).passesPredeclaredGates).toBe(true)
    const missing = equal.map((row, index) => index === 0 ? { ...row, v4High: null } : row)
    expect(summarizeV4Rows(missing).passesPredeclaredGates).toBe(false)
    expect(summarizeV4Rows(missing).pointEstimate).toMatchObject({ v4MissingBounds: 1, v4NonPositiveRealisedCash: 0 })
    const nonPositive = equal.map((row, index) => index === 0 ? { ...row, realisedCash: 0 } : row)
    expect(summarizeV4Rows(nonPositive).passesPredeclaredGates).toBe(false)
    expect(summarizeV4Rows(nonPositive).pointEstimate).toMatchObject({
      v3IntervalScored: 14, v4IntervalScored: 14,
      v3MissingBounds: 0, v4MissingBounds: 0,
      v3NonPositiveRealisedCash: 1, v4NonPositiveRealisedCash: 1,
    })
  })
})

describe('v4 base diagnostics and labels', () => {
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
  const rates = read('public/data/rates.json')
  const published = (symbol) => {
    const raw = read(`public/data/${symbol.replace(':', '-')}.json`)
    return { raw, value: publishedValue(standardizeStock(raw), { rates: { USD: { value: Number(rates.USD.value), asOf: rates.USD.as_of, source: 'snapshot' } }, generatedAt: '2026-12-06' }) }
  }

  it('records the faded payer, cash median and cross-check distance separately', () => {
    const { value } = published('NASDAQ:MSFT')
    const i = value.inputs
    expect(i.v3Base).toBeGreaterThan(0)
    expect(i.earningsSideBase).toBeGreaterThan(i.v3Base) // v3 used the midpoint; v4 starts from the earnings side
    expect(i.reinvestedBase).toBeLessThan(i.earningsSideBase) // retained cash funds growth
    expect(i.v4CashMedian).toBeGreaterThan(i.reinvestedBase)
    expect(i.cashLead).toBe(false)
    expect(i.cashImpact).toBeLessThan(0)
    expect(i.cashUplift).toBeLessThan(0)
    expect(i.cashRelation).toBe('below-earnings')
    expect(i.firstYearEarnings).toBeGreaterThan(0)
    expect(i.firstYearDistributable).toBeGreaterThan(0)
    expect(i.fundingRoeSource).toBe('incremental-return')
    expect(i.valuationPath).toBe('owner-funding-consistent')
    expect(i.baseSource).toBe('funding-consistent-owner-earnings')
    expect(i.baseKind).toBe('owner-earnings')
    expect(i.payoutRatio).toBeLessThan(i.payoutTerminalRatio)
  })

  it('never labels a v4 record as the v3 midpoint', () => {
    const { value } = published('NYSE:TSM')
    expect(value.inputs.baseKind).not.toBe('midpoint')
    expect(value.inputs.baseKind).toBe('owner-earnings')
    expect(value.inputs.v3Base).toBeGreaterThan(0)
  })

  it('uses the owner-earnings path and does not let cash lead the headline', () => {
    const { value } = published('SHSE:600900')
    const i = value.inputs
    expect(i.baseSource).toBe('funding-consistent-owner-earnings')
    expect(i.eps).not.toBeCloseTo(i.earningsSideBase + i.cashUplift, 4)
    expect(i.cashImpact).toBeCloseTo(value.cash ? value.cash.value - value.value : 0, 4)
  })
})