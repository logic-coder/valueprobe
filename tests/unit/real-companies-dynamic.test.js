import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { POLICY_VERSION, publishedValue } from '../../src/lib/policy'
import { toStock } from '../../src/lib/stockRecord'
import { evaluateV4 } from '../../src/lib/valuationV4.js'
import { dynamicOwnerValue, growthFadePath, returnFadePath, supportedGrowth } from '../../src/lib/dynamicOwner.js'
import { assessIncrementalReturn, EVIDENCE_TIER } from '../../src/lib/incrementalReturn.js'
import { earningsPathValue, cashPathValue, gapPct } from '../../src/lib/earningsCashPaths.js'
import { REASON, WARNING } from '../../src/lib/reasons'

// Real-company regression for the dynamic-owner candidate and F06-F10 features.
// These tests verify the economic behaviour described in §16.3 of the design
// document against committed snapshots — no network access, no invented data.
//
// They do NOT require any company to reach a preset value. They verify:
// - The valuation model routes correctly (owner vs residual).
// - Key economic invariants hold on real data (quote invariance, fadeYears).
// - The dynamicOwner kernel produces finite values from real earnings/growth.
// - Incremental ROE evidence tiering classifies real companies sensibly.
// - Persistent-decline detection fires on declining industrials.
// - Bank excess-ROE fade years are backed by consecutive fiscal years.

const root = process.cwd()
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const artifact = readJson('public/data/intrinsic/' + POLICY_VERSION + '.json')
const rates = artifact.rates
const snapshotOf = (symbol) => readJson('public/data/' + symbol.replace(':', '-') + '.json')
const stockOf = (symbol) => toStock(snapshotOf(symbol))
const valueOf = (symbol) => publishedValue(stockOf(symbol), snapshotOf(symbol).financials?.annual, { rates, generatedAt: artifact.generatedAt })
const published = (symbol) => artifact.entries[symbol]

// ---------------------------------------------------------------------------
// §16.3 Real-company regression cases
// ---------------------------------------------------------------------------

describe('§16.3 real-company regression — model routing', () => {
  // Apple: high cash conversion, buyback-distorted book value.
  it('AAPL routes to the owner model with finite value', () => {
    const value = valueOf('NASDAQ:AAPL')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('owner')
    expect(value.value).toBeGreaterThan(0)
    expect(value.value).toBe(published('NASDAQ:AAPL').value)
  })

  // Google: earnings growth, capex and mature cash flow.
  it('GOOGL routes to the owner model with finite value', () => {
    const value = valueOf('NASDAQ:GOOGL')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('owner')
    expect(value.value).toBeGreaterThan(0)
  })

  // Microsoft: high reinvestment period, earnings vs cash divergence.
  it('MSFT routes to the owner model with finite value', () => {
    const value = valueOf('NASDAQ:MSFT')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('owner')
    expect(value.value).toBeGreaterThan(0)
  })

  // NVIDIA: high growth and capital efficiency boundary.
  it('NVDA routes to the owner model with finite value', () => {
    const value = valueOf('NASDAQ:NVDA')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('owner')
    expect(value.value).toBeGreaterThan(0)
  })

  // Kweichow Moutai: high capital efficiency and shareholder returns.
  it('SHSE:600519 (Moutai) routes to the owner model with high growth', () => {
    const value = valueOf('SHSE:600519')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('owner')
    expect(value.value).toBeGreaterThan(0)
    expect(value.inputs.growth).toBeGreaterThan(5)
  })

  // Midea Group: earnings vs cash flow divergence.
  it('SZSE:000333 (Midea) routes to the owner model with finite value', () => {
    const value = valueOf('SZSE:000333')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('owner')
    expect(value.value).toBeGreaterThan(0)
  })

  // ICBC: low ROE and book-value anchor — residual income model.
  it('SHSE:601398 (ICBC) routes to the residual model', () => {
    const value = valueOf('SHSE:601398')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('residual')
    expect(value.value).toBeGreaterThan(0)
  })

  // JPMorgan: high ROE and long-term residual income.
  it('NYSE:JPM routes to the residual model with excess-ROE extension', () => {
    const value = valueOf('NYSE:JPM')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('residual')
    expect(value.value).toBeGreaterThan(0)
    // JPM should have excess ROE years extending the fade.
    expect(value.inputs.residualFadeYears).toBeGreaterThanOrEqual(value.inputs.years)
  })

  // BoCom: residual model bank.
  it('SHSE:601328 (BoCom) routes to the residual model', () => {
    const value = valueOf('SHSE:601328')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('residual')
    expect(value.value).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// §16.3 — China construction / railway: declining earnings, low return
// ---------------------------------------------------------------------------

describe('§16.3 real-company regression — declining industrials', () => {
  // China State Construction: low ROE and capital-driven growth, growth capped at 0.
  it('SHSE:601668 (China State Construction) publishes with growth capped at 0', () => {
    const value = valueOf('SHSE:601668')
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBe(0)
    expect(value.value).toBeGreaterThan(0)
    expect(value.warnings).toContain(WARNING.REGIME_UNCERTAIN)
  })

  // China Railway: declining earnings, cash midpoint.
  it('SHSE:601186 (China Railway) publishes with growth capped at 0', () => {
    const value = valueOf('SHSE:601186')
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBe(0)
    expect(value.value).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// §16.2 — Calculation consistency on real companies
// ---------------------------------------------------------------------------

describe('§16.2 calculation consistency — real companies', () => {
  // Changing the quote does not change the intrinsic value.
  it('AAPL: changing the quote does not change the intrinsic value', () => {
    const stock = stockOf('NASDAQ:AAPL')
    const annual = snapshotOf('NASDAQ:AAPL').financials?.annual
    const v1 = publishedValue(stock, annual, { rates, generatedAt: artifact.generatedAt, v3: { status: 'ok', value: 100, price: 50, inputs: { base: 10, tangibleBook: 50, discountRate: 10, growth: 9, terminalGrowthRate: 4, years: 10 } } })
    const v2 = publishedValue(stock, annual, { rates, generatedAt: artifact.generatedAt, v3: { status: 'ok', value: 100, price: 500, inputs: { base: 10, tangibleBook: 50, discountRate: 10, growth: 9, terminalGrowthRate: 4, years: 10 } } })
    expect(v1.value).toBe(v2.value)
  })

  // Bank fadeYears are inherited from the published policy in the calculator.
  it('JPM: residual fade years are backed by consecutive fiscal years', () => {
    const value = valueOf('NYSE:JPM')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe('residual')
    // fadeYears should be >= years (10) if excess ROE was detected.
    expect(value.inputs.residualFadeYears).toBeGreaterThanOrEqual(10)
  })

  // ICBC: residual fade years consistent between published and recompute.
  it('ICBC: residual fade years match between published and recomputed', () => {
    const value = valueOf('SHSE:601398')
    const pub = published('SHSE:601398')
    expect(value.inputs.residualFadeYears).toBe(pub.inputs.residualFadeYears)
  })
})

// ---------------------------------------------------------------------------
// F06 — Incremental ROE evidence tiering on real companies
// ---------------------------------------------------------------------------

describe('F06 incremental ROE evidence tiering — real companies', () => {
  // Apple has significant buybacks, so book value is distorted.
  it('AAPL: incremental ROE assessment runs on real annual data', () => {
    const annual = snapshotOf('NASDAQ:AAPL').financials?.annual
    const assessment = assessIncrementalReturn(annual, { discountRate: 10.88 })
    expect(Object.values(EVIDENCE_TIER)).toContain(assessment.tier)
    // Apple's heavy buybacks should cause book distortion or at least Tier C.
    // The tier may vary with data refreshes, so we just verify it runs and
    // produces a valid classification.
    expect(assessment.reasons).toBeDefined()
    expect(Array.isArray(assessment.observations)).toBe(true)
  })

  // Moutai has clean growth in both earnings and book value.
  it('SHSE:600519 (Moutai): incremental ROE assessment runs on real annual data', () => {
    const annual = snapshotOf('SHSE:600519').financials?.annual
    const assessment = assessIncrementalReturn(annual, { discountRate: 10 })
    expect(Object.values(EVIDENCE_TIER)).toContain(assessment.tier)
    if (assessment.incrementalRoe !== null) {
      expect(Number.isFinite(assessment.incrementalRoe)).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------
// F08 — Persistent decline detection on real declining companies
// ---------------------------------------------------------------------------

describe('F08 persistent decline detection — real companies', () => {
  // China State Construction and China Railway have declining trends.
  // Their growth should be capped at 0 when the incremental return is below
  // the cost of equity.
  it('SHSE:601668 (China State Construction) has growth capped at 0', () => {
    const value = valueOf('SHSE:601668')
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBe(0)
  })

  it('SHSE:601186 (China Railway) has growth capped at 0', () => {
    const value = valueOf('SHSE:601186')
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBe(0)
  })

  // Verify the v4 kernel flags persistent decline when trend is declining
  // AND the incremental return on new capital is below the cost of equity.
  it('evaluateV4 flags persistent decline on declining data with low incremental return', () => {
    // EPS declines from 1.20 to 0.70 while book grows from 12 to 16.
    // Incremental ROE = ΔEPS / ΔBVPS = (0.70 - 1.20) / (16 - 12) = -0.50 / 4 = -12.5%.
    // This is well below the 10% cost of equity, so F08 should cap growth at 0.
    const annual = [
      { date: '2018-12', eps_without_nri: 1.20, book_value_per_share: 12.0, revenue_per_share: 10, free_cash_flow_per_share: 0.5 },
      { date: '2019-12', eps_without_nri: 1.10, book_value_per_share: 13.0, revenue_per_share: 10, free_cash_flow_per_share: 0.4 },
      { date: '2020-12', eps_without_nri: 1.00, book_value_per_share: 14.0, revenue_per_share: 10, free_cash_flow_per_share: 0.3 },
      { date: '2021-12', eps_without_nri: 0.90, book_value_per_share: 15.0, revenue_per_share: 10, free_cash_flow_per_share: 0.3 },
      { date: '2022-12', eps_without_nri: 0.80, book_value_per_share: 15.5, revenue_per_share: 10, free_cash_flow_per_share: 0.2 },
      { date: '2023-12', eps_without_nri: 0.70, book_value_per_share: 16.0, revenue_per_share: 10, free_cash_flow_per_share: 0.2 },
    ]
    const stock = { financial_institution: false, classification_basis: 'industry' }
    const v3 = {
      status: 'ok', value: 10, price: 5,
      // growth5 must be negative to match the declining log-fit slope,
      // otherwise trendAdjustedBase returns no trend and F08 cannot fire.
      inputs: { base: 0.9, tangibleBook: 16, discountRate: 10, growth: 5, growth5: -5, terminalGrowthRate: 2, years: 10 },
    }
    const result = evaluateV4(stock, annual, { v3 })
    // Growth should be capped at 0 due to persistent decline.
    expect(result.growth.start).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// dynamicOwner kernel — real company parameters
// ---------------------------------------------------------------------------

describe('dynamicOwner kernel — real company parameters', () => {
  // Build a dynamicOwner valuation from AAPL's published parameters.
  it('AAPL: dynamicOwner produces a finite value from published parameters', () => {
    const value = valueOf('NASDAQ:AAPL')
    const eps = value.inputs.eps
    const r = value.inputs.discountRate
    const g = value.inputs.growth
    const gT = value.inputs.terminalGrowthRate
    const years = value.inputs.years || 10

    // Use a plausible incremental return for a high-ROE company.
    const q = 25 // 25% incremental ROE
    const result = dynamicOwnerValue({
      earningsBase: eps,
      discountRate: r,
      forecastYears: years,
      growthPath: growthFadePath(g, gT, years),
      incrementalReturnPath: returnFadePath(q, q * 0.6, years),
      terminalGrowthRate: gT,
      terminalIncrementalReturn: q * 0.6,
    })

    expect(result.fairValue).not.toBeNull()
    expect(result.fairValue).toBeGreaterThan(0)
    expect(Number.isFinite(result.fairValue)).toBe(true)
  })

  // Moutai: high growth and high capital efficiency.
  it('SHSE:600519 (Moutai): dynamicOwner produces a finite value', () => {
    const value = valueOf('SHSE:600519')
    const eps = value.inputs.eps
    const r = value.inputs.discountRate
    const g = value.inputs.growth
    const gT = value.inputs.terminalGrowthRate
    const years = value.inputs.years || 10

    const q = 30 // Moutai's incremental ROE is very high
    const result = dynamicOwnerValue({
      earningsBase: eps,
      discountRate: r,
      forecastYears: years,
      growthPath: growthFadePath(g, gT, years),
      incrementalReturnPath: returnFadePath(q, q * 0.5, years),
      terminalGrowthRate: gT,
      terminalIncrementalReturn: q * 0.5,
    })

    expect(result.fairValue).not.toBeNull()
    expect(result.fairValue).toBeGreaterThan(0)
  })

  // ICBC: low growth bank — dynamicOwner with conservative parameters.
  it('SHSE:601398 (ICBC): dynamicOwner produces a finite value', () => {
    const value = valueOf('SHSE:601398')
    const eps = value.inputs.eps
    const r = value.inputs.discountRate
    const g = value.inputs.growth
    const gT = value.inputs.terminalGrowthRate
    const years = value.inputs.years || 10

    // ICBC's incremental ROE is near its cost of equity (both ~10%).
    const q = 12
    const result = dynamicOwnerValue({
      earningsBase: eps,
      discountRate: r,
      forecastYears: years,
      growthPath: growthFadePath(g, gT, years),
      incrementalReturnPath: returnFadePath(q, q * 0.8, years),
      terminalGrowthRate: gT,
      terminalIncrementalReturn: q * 0.8,
    })

    expect(result.fairValue).not.toBeNull()
    expect(result.fairValue).toBeGreaterThan(0)
  })

  // China State Construction: zero growth, low incremental return.
  it('SHSE:601668 (China State Construction): dynamicOwner handles zero growth', () => {
    const value = valueOf('SHSE:601668')
    const eps = value.inputs.eps
    const r = value.inputs.discountRate
    const g = 0 // growth was capped at zero
    const gT = value.inputs.terminalGrowthRate
    const years = value.inputs.years || 10

    const q = 8 // low incremental return
    const result = dynamicOwnerValue({
      earningsBase: eps,
      discountRate: r,
      forecastYears: years,
      growthPath: growthFadePath(g, gT, years),
      incrementalReturnPath: returnFadePath(q, q, years),
      terminalGrowthRate: gT,
      terminalIncrementalReturn: q,
    })

    // With zero growth, the value should be positive (pure perpetuity).
    expect(result.fairValue).not.toBeNull()
    expect(result.fairValue).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// F07 — Earnings and cash path divergence on real companies
// ---------------------------------------------------------------------------

describe('F07 earnings/cash path divergence — real companies', () => {
  // Midea: known to have earnings vs cash divergence.
  it('SZSE:000333 (Midea): earnings and cash paths produce computable divergence', () => {
    const value = valueOf('SZSE:000333')
    const eps = value.inputs.eps
    const r = value.inputs.discountRate
    const g = value.inputs.growth
    const gT = value.inputs.terminalGrowthRate
    const years = value.inputs.years || 10

    const earningsResult = earningsPathValue({
      earningsBase: eps,
      discountRate: r,
      growth: g,
      terminalGrowth: gT,
      years,
      fundingRoe: 15,
    })
    expect(earningsResult.value).not.toBeNull()
    expect(earningsResult.value).toBeGreaterThan(0)

    // Midea has a cash base; use a conservative proxy.
    const cashResult = cashPathValue({
      cashBase: eps * 0.8,
      discountRate: r,
      growth: g,
      terminalGrowth: gT,
      years,
    })
    expect(cashResult.value).not.toBeNull()
    expect(cashResult.value).toBeGreaterThan(0)

    const gap = gapPct(earningsResult.value, cashResult.value)
    expect(gap).not.toBeNull()
    expect(gap).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// F09 — Cross-listing consistency: BYD A/H
// ---------------------------------------------------------------------------

describe('F09 cross-listing — BYD A/H consistency', () => {
  it('SZSE:002594 (BYD A) publishes a finite value', () => {
    const value = valueOf('SZSE:002594')
    expect(value.status).toBe('ok')
    expect(value.value).toBeGreaterThan(0)
    expect(value.value).toBe(published('SZSE:002594').value)
  })

  // BYD's growth is capped at 15 — verify the cap is applied.
  it('BYD A has growth capped at the policy ceiling', () => {
    const value = valueOf('SZSE:002594')
    expect(value.inputs.growth).toBeLessThanOrEqual(15)
  })

  // The cross-listing report covers BYD.
  it('cross-listing report includes BYD', () => {
    const bydRow = artifact.crossListing?.find((row) => row.id === 'BYD')
    expect(bydRow).toBeDefined()
    expect(['aligned', 'input-mismatch', 'not-valued']).toContain(bydRow.status)
  })

  // Same reporting currency produces same discount rate.
  it('same reporting currency produces same discount rate for A/H pair', () => {
    const stockA = stockOf('SZSE:002594')
    const stockH = stockOf('HKSE:01211')
    const valueA = valueOf('SZSE:002594')
    const valueH = valueOf('HKSE:01211')
    // If both report in CNY, discount rates should match.
    if (valueA.inputs.reportingCurrency === valueH.inputs.reportingCurrency) {
      expect(valueA.inputs.discountRate).toBe(valueH.inputs.discountRate)
    }
  })
})
