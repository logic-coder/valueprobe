import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'
import { fundingConsistentOwnerBand, fundingConsistentOwnerEarnings, impliedOwnerGrowth, presentValue, residualIncomeValue } from '../../src/lib/dcf.js'
import { impliedResidualGrowth } from '../../src/lib/impliedResidualGrowth.js'
import { quoteAllowsComparison, quoteComparisonAvailability } from '../../src/lib/comparisonEligibility.js'
import { publishedValue } from '../../src/lib/policy.js'
import { evaluateV4 as evaluateV4Raw } from '../../src/lib/valuationV4.js'
import { syntheticPrepared } from './helpers/prepared.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const read = (symbol) => JSON.parse(readFileSync('public/data/' + symbol.replace(':', '-') + '.json', 'utf8'))
const valueOf = (raw, rates = artifact.rates) => publishedValue(standardizeStock(raw), { rates, generatedAt: artifact.generatedAt })
const contour = (value) => ({ value: value.value, band: value.band, comparability: value.inputs.comparability, margin: value.marginOfSafety, cash: value.cash?.value ?? null, eps: value.inputs.eps, growth: value.inputs.growth, discount: value.inputs.discountRate })
const perShare = (key) => key === 'tangible_book' || key.endsWith('_per_share') || /(^|_)eps($|_)/.test(key)
const scalePerShare = (row, multiplier) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'number' && perShare(key) ? value * multiplier : value]))

describe('independent review repair acceptance', () => {
  it('keeps the stock, annual history and value invariant to equivalent per-share units', () => {
    const raw = read('NASDAQ:MSFT')
    const baseline = valueOf(raw)
    for (const multiplier of [0.5, 2, 10]) {
      const scaled = {
        ...scalePerShare(raw, multiplier),
        per_share_currency: 'CNY',
        per_share_fx_to_quote: 1 / multiplier,
        financials: { ...raw.financials, annual: raw.financials.annual.map((row) => scalePerShare(row, multiplier)) },
      }
      const prepared = standardizeStock(scaled)
      const { stock, units } = prepared
      expect(units.fxApplied).toBe(true)
      expect(units.originalPerShareCurrency).toBe('CNY')
      expect(stock.per_share_currency).toBe('USD')
      const converted = publishedValue(prepared, { rates: artifact.rates, generatedAt: artifact.generatedAt })
      expect(contour(converted)).toEqual(contour(baseline))
      expect(converted.inputs.unitBasis).toMatchObject({ originalPerShareCurrency: 'CNY', perShareCurrency: 'USD', perShareToQuoteFx: 1 / multiplier })
    }
  })

  it('keeps ADR/share ratio metadata separate and refuses missing conversion evidence', () => {
    const tsm = read('NYSE:TSM')
    const normalized = standardizeStock(tsm)
    expect(normalized.units.shareRatioToQuote).toBe(tsm.split_to_quote)
    expect(normalized.units.originalPerShareCurrency).toBe('USD')
    expect(normalized.units.perShareToQuoteFx).toBe(1)
    const std = standardizeStock({ ...tsm, per_share_currency: 'CNY', per_share_fx_to_quote: undefined })
    expect(std.units.issue).toBe('per-share-fx-missing')
    const refused = publishedValue(std, { rates: artifact.rates, generatedAt: artifact.generatedAt })
    expect(refused.status).toBe('refused')
    expect(refused.reasons).toContain('UNIT_UNRECONCILED')
    expect(refused.marginOfSafety).toBeNull()
    expect(std.units.issue).toBe('per-share-fx-missing')
    // ADR-like split: five ordinary shares inside one quoted ADS, with the
    // ordinary-share amount in a different currency. The share ratio stays metadata
    // and the conversion back to the quote basis must not be applied twice.
    const tsmBase = valueOf(tsm)
    const adrRaw = { ...scalePerShare(tsm, 5), per_share_currency: 'CNY', per_share_fx_to_quote: 0.2, financials: { ...tsm.financials, annual: tsm.financials.annual.map((row) => scalePerShare(row, 5)) } }
    const adr = standardizeStock(adrRaw)
    expect(adr.units.shareRatioToQuote).toBe(tsm.split_to_quote)
    expect(contour(publishedValue(adr, { rates: artifact.rates, generatedAt: artifact.generatedAt }))).toEqual(contour(tsmBase))
    // A ten-for-one split-like per-share transformation is already covered above;
    // the 10x loop must still return the same contour.
  })

  it('uses next-year reinvestment timing so a zero-excess-return path is E1/r', () => {
    for (const terminalGrowthRate of [0, 1, 4, 8]) {
      const result = fundingConsistentOwnerEarnings({ base: 10, fundingRoe: 10, growth: 9, terminalGrowthRate, discountRate: 10, years: 10, yearsOfTerminalGrowth: 10 })
      expect(result.fairValue).toBe(109)
      expect(result.externalFunding).toBe(false)
    }
    const noGrowth = fundingConsistentOwnerEarnings({ base: 10, fundingRoe: 10, growth: 0, terminalGrowthRate: 0, discountRate: 10, years: 10, yearsOfTerminalGrowth: 10 })
    expect(noGrowth.fairValue).toBe(100)
    const stressed = [8, 9, 10, 11, 12].map((discountRate) => fundingConsistentOwnerEarnings({ base: 10, fundingRoe: 20, growth: 8, terminalGrowthRate: 3, discountRate, years: 10, yearsOfTerminalGrowth: 10 }).fairValue)
    for (let i = 1; i < stressed.length; i++) expect(stressed[i]).toBeLessThan(stressed[i - 1])
  })

  it('reports a funding-bounded reverse solver instead of a range-wide bisection guess', () => {
    const inputs = { base: 10, fundingRoe: 20, growth: 8, terminalGrowthRate: 3, discountRate: 10, years: 10, yearsOfTerminalGrowth: 10 }
    const target = fundingConsistentOwnerEarnings({ ...inputs, growth: 10 }).rawFairValue
    const solved = impliedOwnerGrowth({ base: 10, fundingRoe: 20, discountRate: 10, price: target, terminalGrowthRate: 3, years: 10, yearsOfTerminalGrowth: 10 })
    expect(solved).toMatchObject({ status: 'solved', growth: '10.00', low: 114.98, high: 204.93, roe: 20 })
    expect(impliedOwnerGrowth({ base: 10, fundingRoe: 20, discountRate: 10, price: target * 100, terminalGrowthRate: 3, years: 10, yearsOfTerminalGrowth: 10 }).status).toBe('outside')
    expect(impliedOwnerGrowth({ base: 10, fundingRoe: 20, discountRate: 10, price: target, terminalGrowthRate: 3, years: 0, yearsOfTerminalGrowth: 0 }).status).toBe('flat')
    // A zero/negative intermediate fair value is a hole in the scan; it must not
    // hide an earlier numeric bracket: the first bracket is still found at
    // g≈0.03 (g=0.025→1.72840, 0.05→1.55373; NaN after 0.275). W5 then rejects
    // the root because terminal growth 1% is above funding ROE 0.5% and the
    // forward path needs external equity. It must not become unconverged.
    const hole = impliedOwnerGrowth({ base: 1, fundingRoe: 0.5, discountRate: 20, terminalGrowthRate: 1, years: 20, yearsOfTerminalGrowth: 0, price: 1.7124775025 })
    expect(hole.status).toBe('funding-required')
    expect(Number(hole.candidateGrowth)).toBeGreaterThan(0.025)
    expect(Number(hole.candidateGrowth)).toBeLessThan(0.05)
  })

  it('keeps funding ROE unchanged when the discount rate moves by one basis point across the old switch', () => {
    const raw = read('NYSE:TOL')
    const rows = [4.9599, 4.9699].map((value) => valueOf(raw, { ...artifact.rates, USD: { ...artifact.rates.USD, value } }))
    expect(rows[0].inputs.fundingRoe).toBe(rows[1].inputs.fundingRoe)
    expect(rows[0].inputs.marginalRoe).toBe(rows[1].inputs.marginalRoe)
    expect(rows[0].inputs.payoutSource).toBe('funding-consistent')
    expect(rows[1].inputs.payoutSource).toBe('funding-consistent')
    expect(rows[0].comparability).toBe(rows[1].comparability)
    expect(rows[0].value).toBeGreaterThan(rows[1].value)
    expect(rows[0].value - rows[1].value).toBeLessThan(2)
  })

  it('does not let a point estimate survive unfunded growth', () => {
    for (const entry of Object.values(artifact.entries)) {
      if (entry.status !== 'ok' || entry.inputs.valuationPath !== 'owner-funding-consistent' || !(entry.inputs.fundingRoe > 0)) continue
      if (Math.max(entry.inputs.growth, entry.inputs.terminalGrowthRate) > entry.inputs.fundingRoe) {
        expect(entry.inputs.pointEstimateAllowed).toBe(false)
        expect(entry.marginOfSafety).toBeNull()
      }
    }
  })

  it('publishes no numeric margin for scenarios and keeps the difference in its own field', () => {
    const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
    expect(valued.filter((entry) => !entry.inputs.pointEstimateAllowed && entry.marginOfSafety !== null)).toHaveLength(0)
    expect(valued.some((entry) => !entry.inputs.pointEstimateAllowed && Number.isFinite(entry.scenarioMarginOfSafety))).toBe(true)
    for (const entry of valued) {
      if (entry.marginOfSafety === null) continue
      expect(entry.inputs.pointEstimateAllowed).toBe(true)
      expect(entry.inputs.comparability).toBe('comparable')
      expect(quoteAllowsComparison(entry).eligible).toBe(true)
    }
    const comparable = valued.find((entry) => entry.inputs.pointEstimateAllowed === true && entry.marginOfSafety !== null)
    const withoutMargin = { ...comparable, marginOfSafety: null }
    expect(quoteComparisonAvailability(withoutMargin).eligible).toBe(true)
    expect(quoteAllowsComparison(withoutMargin).reasons).toContain('PUBLISHED_MARGIN_MISSING')
  })

  it('labels cash-conversion value as a cash proxy and does not use cash to move a dynamic value', () => {
    const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
    const cashProxy = valued.filter((entry) => entry.inputs.payoutSource === 'cash-conversion')
    expect(cashProxy.length).toBeGreaterThan(0)
    expect(cashProxy.every((entry) => entry.inputs.cashEvidence === 'same-observation-cash-proxy')).toBe(true)
    expect(cashProxy.every((entry) => entry.cash?.independence === 'same-observation')).toBe(true)
    expect(cashProxy.every((entry) => entry.inputs.pointEstimateAllowed === false)).toBe(true)
    expect(cashProxy.some((entry) => entry.cash?.value === entry.value)).toBe(true)
    const raw = read('NASDAQ:MSFT')
    const base = valueOf(raw)
    const changed = { ...raw, financials: { ...raw.financials, annual: raw.financials.annual.map((row) => row.free_cash_flow_per_share === null || row.free_cash_flow_per_share === undefined ? row : { ...row, free_cash_flow_per_share: row.free_cash_flow_per_share * 2 }) } }
    const moved = valueOf(changed)
    expect(moved.cash.value).not.toBe(base.cash.value)
    expect(moved.value).toBe(base.value)
  })

  it('uses the valuation currency rate once, with yield, premium, floor and fallback visible', () => {
    const raw = read('SHSE:601398')
    const value = valueOf(raw)
    expect(value.inputs.reportingCurrency).toBe('CNY')
    expect(value.inputs.valuationCurrency).toBe('CNY')
    expect(value.inputs.rate).toMatchObject({ currency: 'CNY', yieldPct: artifact.rates.CNY.value, source: 'snapshot', proxy: null, equityPremium: 6, floorPct: 10, floorApplied: true })
    expect(value.inputs.discountRate).toBe(10)
    expect(value.warnings).toContain('DISCOUNT_FLOOR_APPLIED')
    const missing = valueOf(raw, { ...artifact.rates, CNY: null })
    expect(missing.inputs.discountRate).toBe(10)
    expect(missing.inputs.rate).toMatchObject({ currency: 'CNY', source: 'fallback', value: 10, yieldPct: null, proxy: null, fallbackApplied: true, fallbackReason: 'local-yield-missing' })
    expect(missing.warnings).toContain('RATE_FALLBACK')
    expect(missing.marginOfSafety).toBeNull()
  })

  it('uses the actual earnings base and model-only band in the published inputs', () => {
    const entry = artifact.entries['NASDAQ:MSFT']
    const i = entry.inputs
    expect(i.eps).toBe(i.earningsBase)
    expect(i.eps).toBe(i.earningsSideBase)
    expect(i.firstYearEarnings).toBeCloseTo(i.earningsBase * (1 + i.growth / 100), 3)
    expect(i.firstYearDistributable).toBeCloseTo(i.firstYearEarnings * i.payoutRatio, 2)
    expect(entry.band).toEqual(fundingConsistentOwnerBand({ base: i.earningsBase, fundingRoe: i.fundingRoe, growth: i.growth, terminalGrowthRate: i.terminalGrowthRate, discountRate: i.discountRate, years: i.years, yearsOfTerminalGrowth: i.yearsOfTerminalGrowth }))
    expect(entry.extendedBand.low).toBeLessThanOrEqual(entry.band.low)
    expect(entry.extendedBand.high).toBeGreaterThanOrEqual(entry.band.high)
    expect(entry.value).toBe(fundingConsistentOwnerEarnings({ base: i.earningsBase, fundingRoe: i.fundingRoe, growth: i.growth, terminalGrowthRate: i.terminalGrowthRate, discountRate: i.discountRate, years: i.years, yearsOfTerminalGrowth: i.yearsOfTerminalGrowth }).fairValue)
  })

  it('does not fit a trend across a missing fiscal year', () => {
    const annual = [2016, 2017, 2018, 2020, 2021].map((year, index) => ({ date: `${year}-12-31`, eps_without_nri: 2.4 + index * 0.3, revenue_per_share: 10 }))
    const v3 = { status: 'ok', value: 30, price: 20, inputs: { base: 2.4, tangibleBook: 24, discountRate: 10, growth: 8, growth5: 20, terminalGrowthRate: 2, years: 10, yearsOfTerminalGrowth: 5 } }
    const row = fundingConsistentOwnerEarnings({ base: 2.4, fundingRoe: 10, growth: 8, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 })
    expect(row.fairValue).toBeGreaterThan(0)
    expect(evaluateV4ForTest(annual, v3).inputs.baseTrend).toBeNull()
  })

  it('re-evaluates the old v3 cash veto in v4 and records coverage truthfully', () => {
    // W3 evidence changed one HK scenario (HKSE:00001) to refused; the ledger
    // follows the regenerated artifact rather than the pre-evidence baseline.
    // The 2026-12-29 isolation batch withdrew five confirmed fact-issue rows;
    // the coverage ledger must still equal the current entries exactly.
    const entries = Object.values(artifact.entries)
    const valued = entries.filter((entry) => entry.status === 'ok').length
    expect(artifact.coverage.valued).toBe(valued)
    expect(artifact.coverage.refused).toBe(entries.length - valued)
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(Object.keys(KNOWN_FACT_ISSUES).length)
    const cart = artifact.entries['NASDAQ:CART']
    expect(cart.status).toBe('ok')
    expect(cart.reasons).not.toContain('CASH_UNRECONCILED')
    expect(artifact.entries['NASDAQ:MSFT'].inputs.comparability).toBe('scenario')
    expect(presentValue(0, 10, 10, 10, 10, 4, 10, false).fairValue).toBeGreaterThan(0)
  })
  it('publishes both terminal-return scenarios: maintained excess return and gradual convergence to the cost of equity', () => {
    const inputs = { base: 10, fundingRoe: 20, growth: 10, terminalGrowthRate: 3, discountRate: 10, years: 10, yearsOfTerminalGrowth: 10 }
    const maintain = fundingConsistentOwnerEarnings({ ...inputs, terminalReturnMode: 'maintain' })
    const converge = fundingConsistentOwnerEarnings({ ...inputs, terminalReturnMode: 'converge-to-cost' })
    expect(maintain.fairValue).toBe(152.78)
    expect(converge.fairValue).toBe(128.55)
    expect(converge.terminalReturnPct).toBe(10)
    expect(converge.payoutTerminal).toBeCloseTo(0.7, 8)
    const stress = { base: 10, fundingRoe: 11, growth: 12, terminalGrowthRate: 3, discountRate: 10, years: 10, yearsOfTerminalGrowth: 10 }
    expect(fundingConsistentOwnerEarnings(stress).externalFunding).toBe(false)
    const stressedConvergence = fundingConsistentOwnerEarnings({ ...stress, terminalReturnMode: 'converge-to-cost' })
    expect(stressedConvergence.externalFunding).toBe(true)
    expect(stressedConvergence.externalEquityPv).toBeGreaterThan(0)
    const valued = Object.values(artifact.entries).filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')
    expect(valued.length).toBeGreaterThan(0)
    for (const entry of valued) {
      expect(entry.inputs.terminalReturnScenarios.map((x) => x.mode)).toEqual(['maintain-excess-return', 'converge-to-cost'])
      expect(entry.inputs.terminalReturnScenarios[0].value).toBe(entry.value)
      expect(Number.isFinite(entry.inputs.terminalReturnScenarios[1].value)).toBe(true)
      const i = entry.inputs
      const converge = fundingConsistentOwnerEarnings({ base: i.earningsBase, fundingRoe: i.fundingRoe, growth: i.growth, terminalGrowthRate: i.terminalGrowthRate, discountRate: i.discountRate, years: i.years, yearsOfTerminalGrowth: i.yearsOfTerminalGrowth, terminalReturnMode: 'converge-to-cost' })
      expect(entry.inputs.terminalReturnScenarios[1].externalFunding).toBe(Boolean(converge.externalFunding))
      expect(entry.inputs.terminalReturnScenarios[1].externalEquityFundingPv).toBe(converge.externalEquityPv)
    }
  })

  it('keeps the raw unfunded counterfactual but the published owner path never needs external equity', () => {
    const gap = fundingConsistentOwnerEarnings({ base: 2, fundingRoe: 4, growth: 8, terminalGrowthRate: 2, discountRate: 10, years: 10, yearsOfTerminalGrowth: 5 })
    expect(gap.externalFunding).toBe(true)
    expect(gap.externalEquityPv).toBeGreaterThan(0)
    expect(gap.payoutStart).toBeCloseTo(-0.83333333, 8)
    const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
    for (const entry of valued) {
      expect(entry.inputs.externalFunding, entry.symbol).toBe(false)
      expect(entry.inputs.externalEquityFundingPv, entry.symbol).toBe(0)
      if (entry.inputs.valuationPath !== 'owner-funding-consistent') continue
      expect(entry.inputs.growth, entry.symbol).toBeLessThanOrEqual(entry.inputs.fundingRoe)
      expect(entry.inputs.terminalGrowthRate, entry.symbol).toBeLessThanOrEqual(entry.inputs.fundingRoe)
      if (entry.inputs.growthCappedByFundingRoe) expect(entry.inputs.growthRequested, entry.symbol).toBeGreaterThan(entry.inputs.fundingRoe)
      if (entry.inputs.terminalGrowthCappedByFundingRoe) expect(entry.inputs.terminalGrowthRequested, entry.symbol).toBeGreaterThan(entry.inputs.fundingRoe)
    }
  })

  it('scans residual-income reverse roots and exposes freshness by input field', () => {
    const solved = impliedResidualGrowth(30, 3.6, 10, 3, 10, 10, residualIncomeValue(30, 3.6, 10, 3, 3, 10, 10).fairValue)
    expect(solved.status).toBe('solved')
    expect(Number(solved.growth)).toBeCloseTo(2.93, 2)
    const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
    const staleAllowed = valued.filter((entry) => entry.warnings.includes('STALE_DATA') && Number.isFinite(entry.marginOfSafety))
    expect(staleAllowed.length).toBeGreaterThan(0)
    for (const entry of staleAllowed) {
      expect(entry.inputs.freshness.staleFields).toContain('earnings')
      expect(entry.inputs.freshness.earningsDate).toMatch(/^\d{4}-\d{2}-\d{2}/)
      expect(entry.inputs.freshness.quoteDate).toMatch(/^\d{4}-\d{2}-\d{2}/)
    }
  })

})

function evaluateV4ForTest (annual, v3) {
  return evaluateV4Raw(syntheticPrepared({ financial_institution: false, classification_basis: 'industry' }, annual), { v3 })
}
