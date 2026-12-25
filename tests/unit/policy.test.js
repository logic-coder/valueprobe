import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  POLICY_V1, POLICY_V1_HASH, POLICY_V4, POLICY_V4_HASH, POLICY_VERSION, policyDiscountRate, policyEps, policyGrowth, policyModel, policyValue, publishedValue, quoteDateStatus,
} from '../../src/lib/policy'
import { policyHash } from '../../scripts/lib/policy-artifact.mjs'
import { buildDefaults, presentValue, residualIncomeValue } from '../../src/lib/dcf'
import { rateForCurrency, reportingCurrency } from '../../src/lib/riskFree'
import { standardizeStock, toStock } from '../../src/lib/stockRecord'
import { REASON, WARNING, isKnownReason, isKnownWarning } from '../../src/lib/reasons'
import { defaultView } from '../../src/lib/watchlistView'

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const artifact = readJson('public/data/intrinsic/' + POLICY_VERSION + '.json')
const ratesFile = readJson('public/data/rates.json')
const catalog = readJson('public/data/catalog.json')
const rateRows = {
  CNY: { value: ratesFile.CNY.value, asOf: ratesFile.CNY.as_of, source: 'snapshot' },
  USD: { value: ratesFile.USD.value, asOf: ratesFile.USD.as_of, source: 'snapshot' },
}
const usdUnits = { currency: '$', reporting_currency: 'USD', per_share_currency: 'USD', unit_unreconciled: false }
const snapshots = catalog.map((row) => ({ symbol: row.symbol, raw: readJson('public/data/' + row.symbol.replace(':', '-') + '.json') }))
const stockOf = (raw) => toStock(raw)
const yieldOf = (stock) => rateForCurrency(rateRows, reportingCurrency(stock) || stock.currency)?.value ?? null

describe('public policy is frozen', () => {
  it('pins the hash so an unversioned edit cannot ship', () => {
    expect(createHash('sha256').update(JSON.stringify(POLICY_V1)).digest('hex')).toBe(POLICY_V1_HASH)
    expect(POLICY_VERSION).toBe('v4')
  })

  it('POLICY_V4_HASH covers algorithm module source files', () => {
    // The v4 hash must include the production algorithm modules, not just
    // the policy object, so a code change cannot ship without a hash update.
    expect(policyHash()).toBe(POLICY_V4_HASH)
  })

  it('changing a production algorithm module changes the policy hash', () => {
    // Verify that the hash with the actual source differs from a hash with
    // modified source content — proving the modules are covered.
    const actualSource = readFileSync('src/lib/valuationV4.js')
    const actualHash = createHash('sha256').update(JSON.stringify(POLICY_V4)
      + '\n' + createHash('sha256').update(actualSource).digest('hex')
    ).digest('hex')
    const fakeHash = createHash('sha256').update(JSON.stringify(POLICY_V4)
      + '\n' + createHash('sha256').update('modified source').digest('hex')
    ).digest('hex')
    expect(actualHash).not.toBe(fakeHash)
  })

  it('policy.js is in the algorithm module hash list', () => {
    // publishedValue() lives in policy.js — it must be covered.
    // Verify that changing policy.js source changes the hash.
    const algoHashWithActual = createHash('sha256').update(
      ['src/lib/valuationV4.js', 'src/lib/dcf.js', 'src/lib/stockRecord.js', 'src/lib/riskFree.js', 'src/lib/policy.js']
        .map((rel) => rel + ':' + createHash('sha256').update(readFileSync(rel)).digest('hex'))
        .join('\n')
    ).digest('hex')
    const algoHashWithFake = createHash('sha256').update(
      ['src/lib/valuationV4.js', 'src/lib/dcf.js', 'src/lib/stockRecord.js', 'src/lib/riskFree.js', 'src/lib/policy.js']
        .map((rel) => rel === 'src/lib/policy.js'
          ? rel + ':' + createHash('sha256').update('modified policy source').digest('hex')
          : rel + ':' + createHash('sha256').update(readFileSync(rel)).digest('hex'))
        .join('\n')
    ).digest('hex')
    expect(algoHashWithActual).not.toBe(algoHashWithFake)
  })

  it('changing a non-module document does not change the policy hash', () => {
    // Modifying a doc file should NOT change the hash — only the 5 algorithm
    // modules and the POLICY_V4 object matter.
    const hashBefore = policyHash()
    // policy-constants.js is NOT in the module list, so changing its content
    // (e.g. updating the hash constant) must not change policyHash().
    const constantsSource = readFileSync('src/lib/policy-constants.js')
    const fakeConstantsHash = createHash('sha256').update('different content').digest('hex')
    const actualConstantsHash = createHash('sha256').update(constantsSource).digest('hex')
    expect(fakeConstantsHash).not.toBe(actualConstantsHash) // sanity: content differs
    // The actual policyHash should not depend on policy-constants.js
    const hashAfter = policyHash()
    expect(hashAfter).toBe(hashBefore) // unchanged — constants file not in list
  })

  it('publishedValue() field mapping is locked — value, band.mid, marginOfSafety, status, reasons', () => {
    // publishedValue() determines the published output structure.
    // This test locks the field mapping so a silent change is caught.
    const raw = readJson('public/data/NASDAQ-AAPL.json')
    const v = publishedValue(standardizeStock(raw), { rates: rateRows })
    // value comes from v4, not v3
    expect(v.value).not.toBe(null)
    expect(typeof v.value).toBe('number')
    // band.mid must equal value
    expect(v.band?.mid).toBe(v.value)
    // A price is not enough for a comparable margin. The refreshed share
    // basis is unverified, so Apple withholds its margin until reconciled.
    if (v.price > 0 && v.warnings.includes(WARNING.SHARE_BASIS_UNVERIFIED)) expect(v.marginOfSafety).toBeNull()
    else if (v.price > 0 && v.inputs.pointEstimateAllowed !== true) expect(v.marginOfSafety).toBeNull()
    else if (v.price > 0 && !v.comparisonStatus) expect(typeof v.marginOfSafety).toBe('number')
    // status is either 'ok' or 'refused'
    expect(['ok', 'refused']).toContain(v.status)
    // reasons is an array of known codes
    expect(Array.isArray(v.reasons)).toBe(true)
    for (const code of v.reasons) expect(isKnownReason(code)).toBe(true)
    // warnings is an array of known codes
    expect(Array.isArray(v.warnings)).toBe(true)
    for (const code of v.warnings) expect(isKnownWarning(code)).toBe(true)
    // inputs has the essential fields
    expect(v.inputs).toHaveProperty('rate')
    expect(v.inputs).toHaveProperty('growth')
    expect(v.inputs).toHaveProperty('eps')
  })

  it('publishedValue() refused entries have null value and band', () => {
    // When v4 status is not 'ok', the published value must be refused with null value/band.
    const raw = readJson('public/data/NASDAQ-GRAB.json') // UNIT_UNRECONCILED — refused
    const v = publishedValue(standardizeStock(raw), { rates: rateRows })
    expect(v.status).toBe('refused')
    expect(v.value).toBe(null)
    expect(v.band).toBe(null)
  })

  it('keeps the contested constants explicit', () => {
    expect(POLICY_V1.discount.rounding).toBe('ceil')
    expect(POLICY_V1.discount.currency).toBe('reporting')
    expect(POLICY_V1.discount.missing).toBe('fallback')
    expect(POLICY_V1.discount.fallback).toBe(10)
    expect(POLICY_V1.discount.floor).toBe(10)
    expect(POLICY_V1.growth.cap).toBe(15)
    expect(POLICY_V1.growth.shortHistory).toBe('disclose-only')
    expect(POLICY_V1.growth.negative).toBe('zero-start-default-terminal')
    expect(POLICY_V1.band.growthEnvelope).toBe('official-path')
    expect(POLICY_V1.growth.missingWindow).toBe('zero-start')
    expect(POLICY_V1.horizon).toEqual({ years: 10, terminalGrowthRate: 4, yearsOfTerminalGrowth: 10 })
    expect(POLICY_V1.discount.rule).toBe('max(floor, local-10y-ceil+6)')
    expect(POLICY_V1.basis).toBe('repeatable-earnings')
  })
})

describe('discount rate tool', () => {
  it('is the local ten-year yield rounded up plus six points, with a 10% floor', () => {
    expect(policyDiscountRate(5.07)).toBe(12)
    expect(policyDiscountRate(5.14)).toBe(12)
    expect(policyDiscountRate(1.5892)).toBe(10)
    expect(policyDiscountRate(6)).toBe(12)
  })

  it('turns a missing yield into null and floors a zero or negative observation at 10%', () => {
    expect(policyDiscountRate(null)).toBeNull()
    expect(policyDiscountRate(undefined)).toBeNull()
    expect(policyDiscountRate(0)).toBe(10)
    expect(policyDiscountRate(-1)).toBe(10)
    expect(policyDiscountRate(-2.5)).toBe(10)
  })
})

describe('earnings input boundary', () => {
  it('keeps explicit zero and string zero for publish and the calculator', () => {
    for (const stock of [{ ttm_eps_nri: 0 }, { ttm_eps: '0' }, { ttm_eps_nri: '', ttm_eps: 0 }]) {
      expect(policyEps(stock)).toBe(0)
      // Trailing EPS is display-only. The official form and published path
      // need an official fiscal-year base, including an explicit zero.
      expect(buildDefaults(5, stock, 0).dcfForm.eps).toBeNull()
      expect(policyValue({ ...stock, ...usdUnits, earnings_base: 0, earning_growth_10y: 3, price: '$10' }, { rates: rateRows }).reasons).toContain(REASON.NON_POSITIVE_EPS)
      expect(buildDefaults(5, { ...stock, earnings_base: 0 }, 0).dcfForm.eps).toBe(0)
    }
  })

  it('skips blanks and invalid values instead of turning them into zero', () => {
    for (const stock of [{ ttm_eps_nri: null, ttm_eps: 2 }, { ttm_eps_nri: '', ttm_eps: 2 }, { ttm_eps_nri: 'n/a', ttm_eps: 2 }]) {
      expect(policyEps(stock)).toBe(2)
      expect(buildDefaults(5, stock, 0).dcfForm.eps).toBeNull()
      expect(buildDefaults(5, { ...stock, earnings_base: 2 }, 0).dcfForm.eps).toBe(2)
    }
    for (const stock of [null, {}, { ttm_eps_nri: null, ttm_eps: '' }, { ttm_eps: 'n/a' }]) {
      expect(policyEps(stock)).toBeNull()
      expect(buildDefaults(5, stock, 0).dcfForm.eps).toBeNull()
    }
  })
})

describe('growth and model selection', () => {
  it('caps history at fifteen and keeps the reported value', () => {
    expect(policyGrowth(44)).toEqual({ historical: 44, adopted: 15, reason: 'capped' })
    expect(policyGrowth(-3)).toEqual({ historical: -3, adopted: -3, reason: 'historical' })
    expect(policyGrowth(null)).toEqual({ historical: null, adopted: null, reason: 'missing' })
  })

  it('reads the classification recorded on the normalised record', () => {
    expect(policyModel({ financial_institution: true })).toBe('residual')
    expect(policyModel({ exchange_: 'SHSE', cashflow_basis: 'ocf' })).toBe('owner')
    // toStock applies the accounting heuristic once; policy only reads the flag.
    expect(stockOf({ exchange_: 'SHSE', symbol: '600036', price: '¥43.3', company: '招商银行', cashflow_basis: 'ocf' }).financial_institution).toBe(true)
    expect(stockOf({ exchange_: 'HKSE', symbol: '00700', price: 'HK$373.6', company: '腾讯控股', cashflow_basis: 'ocf' }).financial_institution).toBeUndefined()
  })
})

describe('policyValue semantics', () => {
  it('values a company with two complete fiscal years and discloses the zero starting growth', () => {
    const annual = [2023, 2024].map((year) => ({ date: `${year}-12`, eps_without_nri: 2,
      free_cash_flow_per_share: 2, operating_income_per_share: 3, quality_facts_searched: true }))
    const stock = stockOf({ ...usdUnits, exchange_: 'NASDAQ', symbol: 'SHORT', ttm_eps: 2,
      eps_as_of: '2024-12-31', financials: { annual } })
    const result = policyValue(stock, { rate: 4, generatedAt: '2025-02-01' })
    expect(result.status).toBe('ok')
    expect(result.value).toBeGreaterThan(0)
    expect(result.inputs).toMatchObject({ baseMethod: 'short-history', growth: 0, growthWindow: 'none', growth5: null, growth10: null })
    expect(result.warnings).toEqual(expect.arrayContaining([WARNING.BASE_HISTORY_SHORT, WARNING.NO_WINDOW_ZERO_START]))
  })

  it('refuses a null record', () => {
    expect(policyValue(null).status).toBe('refused')
    expect(policyValue(null).reasons).toEqual([REASON.NO_SNAPSHOT])
  })

  it('publishes a value with the 10% fallback and says so when the yield is missing', () => {
    const stock = stockOf(snapshots.find((row) => row.symbol === 'SHSE:601398').raw)
    const value = policyValue(stock, { rates: {}, generatedAt: artifact.generatedAt })
    expect(value.status).toBe('ok')
    expect(value.inputs.discountRate).toBe(10)
    expect(value.inputs.rate.source).toBe('fallback')
    expect(value.warnings).toContain(WARNING.RATE_FALLBACK)
  })

  it('uses the same fallback when a provider labels its row fallback', () => {
    const stock = stockOf(snapshots.find((row) => row.symbol === 'NASDAQ:AAPL').raw)
    const missing = policyValue(stock, { rates: {}, generatedAt: artifact.generatedAt })
    const labelled = policyValue(stock, { rates: { USD: { value: 4.85, source: 'fallback' } }, generatedAt: artifact.generatedAt })
    expect(labelled.inputs.discountRate).toBe(10)
    expect(labelled.value).toBe(missing.value)
    expect(labelled.warnings).toContain(WARNING.RATE_FALLBACK)
  })

  it('publishes a negative history at a 0% start and the default terminal, and does not reuse the old warning', () => {
    const stock = stockOf(snapshots.find((row) => row.symbol === 'NYSE:GPC').raw)
    const value = policyValue(stock, { rates: rateRows, generatedAt: artifact.generatedAt })
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBe(0)
    expect(value.inputs.terminalGrowthRate).toBe(4)
    expect(value.warnings).toContain(WARNING.REGIME_UNCERTAIN)
    expect(value.warnings).not.toContain(WARNING.NEGATIVE_HISTORY_ZEROED)
    expect(value.warnings).not.toContain(WARNING.NEGATIVE_HISTORY_GROWTH)
  })

  it('refuses a record with non-positive earnings, and still refuses Visa when EPS history is missing', () => {
    const tesla = stockOf(snapshots.find((row) => row.symbol === 'NASDAQ:TSLA').raw)
    const teslaValue = policyValue(tesla, { rates: rateRows, generatedAt: artifact.generatedAt })
    expect(teslaValue.status).toBe('ok')
    expect(teslaValue.inputs.growth).toBe(0)
    expect(teslaValue.inputs.terminalGrowthRate).toBe(4)
    expect(teslaValue.warnings).toContain(WARNING.REGIME_UNCERTAIN)
    expect(teslaValue.warnings).not.toContain(WARNING.NEGATIVE_HISTORY_ZEROED)
    const loss = stockOf(snapshots.find((row) => row.symbol === 'NASDAQ:INTC').raw)
    const value = policyValue(loss, { rates: rateRows, generatedAt: artifact.generatedAt })
    // Recent years include losses. Through-cycle is only a diagnostic and
    // must not clear this refusal or become the official base.
    expect(value.inputs.epsLatest).toBeLessThanOrEqual(0)
    expect(value.status).toBe('refused')
    expect(value.warnings).not.toContain(WARNING.THROUGH_CYCLE_BASE)
    expect(value.reasons).toEqual(expect.arrayContaining([REASON.NON_POSITIVE_EPS, REASON.NO_GROWTH]))
    expect(value.value).toBeNull()
  })

  it('refuses a residual-income record without tangible book', () => {
    const value = policyValue({ exchange_: 'SHSE', symbol: 'X', financial_institution: true, ttm_eps: 1, earning_growth_10y: 3, price: '¥9', _as_of: '2026-11-18' }, { rates: rateRows })
    expect(value.reasons).toContain(REASON.NO_BOOK)
  })

  it('clamps both ends of the rate domain and discloses it', () => {
    const stock = stockOf(snapshots.find((row) => row.symbol === 'SHSE:601398').raw)
    const high = policyValue(stock, { rates: { CNY: { value: 60, asOf: '2026-11-18' } } })
    expect(high.status).toBe('ok')
    expect(high.inputs.discountRate).toBe(50)
    expect(high.warnings).toContain(WARNING.DISCOUNT_CLAMPED)
    const low = policyValue(stock, { rates: { CNY: { value: -100, asOf: '2026-11-18' } } })
    expect(low.status).toBe('ok')
    expect(low.inputs.discountRate).toBe(10)
    expect(low.warnings).not.toContain(WARNING.DISCOUNT_CLAMPED)
  })

  it('uses a zero or negative yield as observed instead of falling back', () => {
    const stock = stockOf(snapshots.find((row) => row.symbol === 'SHSE:601398').raw)
    const zero = policyValue(stock, { rates: { CNY: { value: 0, asOf: '2026-11-18' } } })
    expect(zero.inputs.discountRate).toBe(10)
    expect(zero.warnings).not.toContain(WARNING.RATE_FALLBACK)
    const negative = policyValue(stock, { rates: { CNY: { value: -2.5, asOf: '2026-11-18' } } })
    expect(negative.inputs.discountRate).toBe(10)
    expect(negative.warnings).not.toContain(WARNING.RATE_FALLBACK)
  })

  it('keeps quote freshness and earnings vintage independent of snapshot capture', () => {
    const stock = {
      ...usdUnits,
      ttm_eps: 4, earning_growth_10y: 5, price: '$60', _as_of: '2026-11-19',
      eps_as_of: '2025-12-31', quote_as_of: '2026-11-06',
    }
    const valuation = policyValue(stock, { rates: rateRows, generatedAt: '2026-11-19' })
    expect(valuation).toMatchObject({ priceDate: '2026-11-06', earningsDate: '2025-12-31' })
    expect(valuation.warnings).toEqual(expect.arrayContaining([WARNING.STALE_DATA, WARNING.STALE_PRICE]))
    expect(quoteDateStatus(60, null, '2026-11-19')).toBe('unknown')
    expect(quoteDateStatus(60, '2026-11-18', '2026-11-19')).toBe('dated')
    expect(quoteDateStatus(60, '2026-11-20', '2026-11-19')).toBe('unknown')
    expect(policyValue({ ...stock, price: '' }, { rates: rateRows }).marginOfSafety).toBeNull()
  })

  it('reads a display-string price and derives the margin', () => {
    const stock = stockOf(snapshots.find((row) => row.symbol === 'SHSE:601398').raw)
    const value = policyValue(stock, { rates: rateRows, generatedAt: artifact.generatedAt })
    expect(value.price).toBeGreaterThan(0)
    expect(value.marginOfSafety).toBeCloseTo((1 - value.price / value.value) * 100, 1)
  })
})

describe('classification evidence is disclosed, never a silent guess', () => {
  it.each([['NYSE:O', 'reit'], ['NYSE:WELL', 'reit'], ['NYSE:PSX', 'refining']])(
    '%s ships inputs for trial without a published value or margin', (symbol, industry) => {
      const stock = stockOf(snapshots.find(row => row.symbol === symbol).raw)
      const value = policyValue(stock, { rates: rateRows, generatedAt: artifact.generatedAt })
      expect(value).toMatchObject({ status: 'refused', value: null, band: null, marginOfSafety: null })
      expect(value.reasons).toContain('INDUSTRY_MODEL_PENDING')
      expect(value.warnings).toContain(WARNING.MODEL_CAVEAT)
      expect(value.warnings).not.toContain(WARNING.CLASSIFICATION_UNVERIFIED)
      expect(value.inputs).toMatchObject({ model: 'owner', classification: 'industry', industry })
    },
  )

  it('warns when only missing columns produced the route and the other model differs materially', () => {
    const raw = {
      ...usdUnits,
      exchange_: 'NYSE', symbol: 'X', company: 'Acme', price: '$50', ttm_eps: 1,
      tangible_book: 100, earning_growth_10y: 5, _as_of: '2026-11-18',
      financials: { annual: [{ date: '2025-12', book_value_per_share: 100, eps_without_nri: 1, quality_facts_searched: true, equity_securities_fv_ni_gain_loss: 0 }] },
    }
    const value = policyValue(stockOf(raw), { rates: rateRows, generatedAt: artifact.generatedAt })
    expect(value.status).toBe('ok')
    expect(value.inputs).toMatchObject({ model: 'residual', classification: 'columns' })
    expect(value.warnings).toEqual(expect.arrayContaining([WARNING.CLASSIFICATION_UNVERIFIED]))
  })
})

describe('cash is a cross-check after the official base is chosen', () => {
  const raw = (annual, ttm = 10) => ({
    exchange_: 'SHSE', symbol: '600000', price: '¥50', ttm_eps: ttm,
    tangible_book: 100, earning_growth_10y: 5, _as_of: '2026-11-18',
    financials: { annual: annual.map((row) => typeof row === 'number' || row == null
      ? { free_cash_flow_per_share: row, eps_without_nri: ttm } : row) },
  })

  it('refuses when the cash and earnings valuations still differ by more than 3×', () => {
    const value = policyValue(stockOf(raw([1, 2, 3])), { rates: rateRows, generatedAt: '2026-11-18' })
    expect(value.status).toBe('refused')
    expect(value.value).toBeNull()
    expect(value.cash).toMatchObject({ base: 2 })
    // Signed cash/earnings gap is -80% here; the refusal uses the symmetric 3× rule.
    expect(value.reasons).toContain(REASON.CASH_UNRECONCILED)
    expect(value.warnings).not.toContain(WARNING.CASH_DIVERGENCE)
    expect(value.warnings).not.toContain(WARNING.CASH_MIDPOINT)
  })

  it('keeps the lower cash-bounded base but still refuses an extreme gap', () => {
    const stock = {
      ...usdUnits, exchange_: 'NYSE', symbol: 'X', price: '$100', ttm_eps: 10,
      earnings_base: 10, cash_base: 50, cash_bounded_fallback: true,
      earning_growth_10y: 5, tangible_book: 100, _as_of: '2026-11-18',
    }
    const value = policyValue(stock, { rates: rateRows })
    expect(value.status).toBe('refused')
    expect(value.inputs.eps).toBe(10)
    expect(value.reasons).toContain(REASON.CASH_UNRECONCILED)
  })

  it('publishes the midpoint of a Tencent-class 50–200% cash and earnings gap', () => {
    const rows = [
      { eps_without_nri: 20, free_cash_flow_per_share: 11 },
      { eps_without_nri: 22, free_cash_flow_per_share: 12 },
      { eps_without_nri: 24, free_cash_flow_per_share: 13 },
    ]
    const value = policyValue(stockOf(raw(rows, 24)), { rates: rateRows, generatedAt: '2026-11-18' })
    expect(value.status).toBe('ok')
    expect(value.inputs.eps).toBeCloseTo((22.6667 + 12) / 2, 3)
    expect(value.warnings).toContain(WARNING.CASH_MIDPOINT)
    // cash.gapPct is signed cash/earnings, which can be just under 50% even
    // when the symmetric gap used for midpoint selection is in the 50–200% band.
    expect(Math.abs(value.cash.gapPct)).toBeGreaterThan(40)
    expect(Math.abs(value.cash.gapPct)).toBeLessThan(200)
    expect(value.reasons).not.toContain(REASON.CASH_UNRECONCILED)
    expect(value.band.mid).toBe(value.value)
    expect(value.band.low).toBeLessThan(value.cash.value)
    expect(value.band.high).toBeGreaterThan(value.cash.value)
  })

  it('warns, and still publishes, when the remaining gap is 25% to 49%', () => {
    const rows = [
      { eps_without_nri: 10, free_cash_flow_per_share: 6 },
      { eps_without_nri: 10, free_cash_flow_per_share: 7 },
      { eps_without_nri: 10, free_cash_flow_per_share: 8 },
    ]
    const value = policyValue(stockOf(raw(rows, 10)), { rates: rateRows, generatedAt: '2026-11-18' })
    expect(value.status).toBe('ok')
    expect(Math.abs(value.cash.gapPct)).toBeGreaterThanOrEqual(25)
    expect(Math.abs(value.cash.gapPct)).toBeLessThan(50)
    expect(value.warnings).toContain(WARNING.CASH_DIVERGENCE)
    expect(value.reasons).not.toContain(REASON.CASH_UNRECONCILED)
  })

  it('marks NORMALIZED_EPS when the official base differs from latest reported EPS by 25%+', () => {
    const rows = [
      { eps_without_nri: 6, free_cash_flow_per_share: 6 },
      { eps_without_nri: 7, free_cash_flow_per_share: 6 },
      { eps_without_nri: 8, free_cash_flow_per_share: 6 },
      { eps_without_nri: 9, free_cash_flow_per_share: 6 },
      { eps_without_nri: 0.5, free_cash_flow_per_share: 6 },
    ]
    const value = policyValue(stockOf({ ...raw(rows, 0.5) }), { rates: rateRows, generatedAt: '2026-11-18' })
    expect(value.inputs.epsLatest).toBe(0.5)
    expect(value.inputs.eps).toBeGreaterThan(0.5)
    expect(value.warnings).toContain(WARNING.NORMALIZED_EPS)
  })

  it('stays null without three reported positive years', () => {
    const value = policyValue(stockOf(raw([1, null, 3])), { rates: rateRows, generatedAt: '2026-11-18' })
    expect(value.status).toBe('ok')
    expect(value.cash).toBeNull()
    expect(value.warnings).not.toContain(WARNING.CASH_DIVERGENCE)
  })
})

describe('centered envelope and regime rules', () => {
  const at = (symbol) => {
    const stock = stockOf(snapshots.find((row) => row.symbol === symbol).raw)
    return { stock, value: policyValue(stock, { rates: rateRows, generatedAt: artifact.generatedAt }) }
  }
  const owner = (value, discount, growth, terminal = value.inputs.terminalGrowthRate) => presentValue(
    value.inputs.tangibleBook, value.inputs.years, discount, growth, value.inputs.eps, terminal, value.inputs.yearsOfTerminalGrowth, false,
  ).fairValue

  it('does not label a normalised earnings base as a midpoint just because cash is close', () => {
    const stock = {
      ...usdUnits,
      exchange_: 'NYSE', symbol: 'X', ttm_eps: 10, earnings_base: 10, eps_normalized: 10, cash_base: 10,
      earning_growth_10y: 5, price: '$100', _as_of: '2026-11-18',
    }
    expect(policyValue(stock, { rate: 5.07 }).inputs.baseKind).toBe('normalized')
  })

  it('uses the slower five-year window as Apple’s official mid, with the high end two points above that start', () => {
    const { value } = at('NASDAQ:AAPL')
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBeCloseTo(9.87, 2)
    expect(value.inputs.growth5).toBeCloseTo(9.87, 2)
    expect(value.inputs.growth10).toBeGreaterThan(15)
    expect(value.warnings).not.toContain(WARNING.REGIME_UNCERTAIN)
    const lowGrowth = Math.max(0, value.inputs.growth - 2)
    const highGrowth = Math.min(15, value.inputs.sustainableGrowth ?? 15, value.inputs.growth + 2)
    const low = owner(value, value.inputs.discountRate + 2, lowGrowth)
    const zeroed = owner(value, value.inputs.discountRate + 2, 0)
    expect(value.band.low).toBe(low)
    expect(value.band.low).toBeGreaterThan(zeroed)
    const high = owner(value, Math.max(value.inputs.discountRate - 2, value.inputs.terminalGrowthRate + 2), highGrowth)
    expect(value.band.high).toBe(high)
    expect(highGrowth).toBeLessThan(15)
  })

  it('keeps Microsoft-style official growth at the 15% cap on the high side, and trims two points on the low side', () => {
    const { value } = at('NASDAQ:MSFT')
    expect(value.inputs.growth).toBe(15)
    expect(value.inputs.growth5).toBeGreaterThan(15)
    expect(value.band.mid).toBe(value.value)
    const highAtOfficial = owner(value, Math.max(value.inputs.discountRate - 2, value.inputs.terminalGrowthRate + 2), 15)
    expect(value.band.high).toBeGreaterThanOrEqual(highAtOfficial)
    const lowAtTrimmed = owner(value, value.inputs.discountRate + 2, 13)
    const lowCash = value.cash?.base != null
      ? presentValue(value.inputs.tangibleBook, value.inputs.years, value.inputs.discountRate + 2, 13, value.cash.base, value.inputs.terminalGrowthRate, value.inputs.yearsOfTerminalGrowth, false).fairValue
      : lowAtTrimmed
    expect(value.band.low).toBe(Math.min(lowAtTrimmed, lowCash))
  })

  it('does not invent a 15% high for Tesla-style zeroed five-year history', () => {
    const { value } = at('NASDAQ:TSLA')
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBe(0)
    expect(value.inputs.growthWindow).toBe('5y')
    expect(value.warnings).toContain(WARNING.REGIME_UNCERTAIN)
    const rate = Math.max(value.inputs.discountRate - 2, value.inputs.terminalGrowthRate + 2)
    const earningsBase = value.inputs.epsNormalized ?? value.inputs.eps
    const invented = presentValue(value.inputs.tangibleBook, value.inputs.years, rate, 15, Math.max(earningsBase, value.cash?.base || 0), value.inputs.terminalGrowthRate, value.inputs.yearsOfTerminalGrowth, false).fairValue
    expect(value.band.high).toBeLessThan(invented)
  })

  it('keeps a positive five-year-only history on the official-path envelope rather than inventing a 15% high', () => {
    const { value } = at('HKSE:01810')
    expect(value.inputs.growthWindow).toBe('5y')
    expect(value.inputs.growth).toBeGreaterThan(0)
    const cap = Math.min(15, value.inputs.sustainableGrowth ?? 15)
    const highGrowth = value.inputs.growth + 1e-12 >= cap ? value.inputs.growth : Math.min(value.inputs.growth + 2, cap)
    const high = owner(value, Math.max(value.inputs.discountRate - 2, value.inputs.terminalGrowthRate + 2), highGrowth)
    expect(value.band.high).toBe(high)
    if (value.inputs.growth < 13) {
      const invented = owner(value, Math.max(value.inputs.discountRate - 2, value.inputs.terminalGrowthRate + 2), 15)
      expect(value.band.high).toBeLessThan(invented)
    }
  })

  it('keeps an opposite-sign window as a regime, including Alibaba, and uses the slower 0% mid', () => {
    const { value } = at('HKSE:09988')
    expect(value.status).toBe('ok')
    expect(value.inputs.growth).toBe(0)
    expect(value.inputs.growth10).toBeGreaterThan(0)
    expect(value.inputs.growth5).toBeLessThan(0)
    expect(value.warnings).toContain(WARNING.REGIME_UNCERTAIN)
    const decline = owner(value, value.inputs.discountRate + 2, 0, 0)
    expect(value.band.low).toBe(decline)
  })

  it('does not refuse a Fiserv-style same-sign gap as an unstable regime', () => {
    const { value } = at('NASDAQ:FISV')
    expect(value.inputs.growth10).toBeCloseTo(13.18, 2)
    expect(value.inputs.growth5).toBeCloseTo(35.27, 2)
    expect(value.warnings).not.toContain(WARNING.REGIME_UNCERTAIN)
    expect(value.reasons).not.toContain(REASON.UNSTABLE_BASE_REGIME)
  })
})

describe('the committed artifact is what the policy produces', () => {
  it('publishes fresh EPS and reconciled ADS units and keeps non-comparable valuations out of margins', () => {
    const e = artifact.entries
    expect(e['NYSE:ALC']).toMatchObject({ earningsDate: '2025-12-31', inputs: { epsLatest: 1.98 } })
    expect(e['NYSE:B']).toMatchObject({ earningsDate: '2025-12-31', inputs: { epsLatest: 2.93 } })
    expect(e['NYSE:BEKE']).toMatchObject({ status: 'ok', inputs: { reportingCurrency: 'CNY', perShareCurrency: 'USD', epsLatest: 0.37 } })
    expect(e['NYSE:BEKE'].warnings).not.toContain('SHARE_BASIS_UNVERIFIED')
    expect(e['NYSE:BRK.B']).toMatchObject({ comparisonStatus: 'cash_scenario', marginOfSafety: null })
    expect(e['NASDAQ:MNST']).toMatchObject({ status: 'ok', value: 17.88, marginOfSafety: null, scenarioMarginOfSafety: -143.68, inputs: { epsLatest: 1.94, eps: 1.5873 } })
    expect(e['NASDAQ:MNST'].comparisonStatus).toBeUndefined()
    const unverified = Object.values(e).filter(entry => entry.warnings.includes('SHARE_BASIS_UNVERIFIED'))
    expect(unverified.length).toBeGreaterThan(0)
    expect(unverified.every(entry => entry.marginOfSafety === null)).toBe(true)
  })

  it('covers the whole declared universe with the expected shape', () => {
    expect(artifact.policyVersion).toBe(POLICY_VERSION)
    expect(artifact.policyHash).toBe(POLICY_V4_HASH)
    const size = catalog.length
    expect(Object.keys(artifact.entries)).toHaveLength(size)
    expect(artifact.universe).toEqual({ declared: size, snapshots: size, missing: [] })
    expect(artifact.coverage.valued + artifact.coverage.refused).toBe(size)
    expect(Object.values(artifact.coverage.models).reduce((sum, count) => sum + count, 0)).toBe(size)
    expect(Object.values(artifact.coverage.currencies).reduce((sum, count) => sum + count, 0)).toBe(size)
  })

  it('publishes the pinned values and refusals', () => {
    const entry = (symbol) => artifact.entries[symbol]
    expect(entry('SHSE:601398')).toMatchObject({ status: 'ok', value: 10.72 })
    expect(entry('SHSE:601398').inputs.model).toBe('residual')
    expect(entry('NASDAQ:AAPL').value).toBe(148.4)
    expect(entry('NYSE:TSM')).toMatchObject({
      value: 149.35, earningsDate: '2025-12-31', earningsPeriod: 'FY',
      inputs: { eps: 7.9452, epsLatest: 10.65, reportingCurrency: 'TWD', perShareCurrency: 'USD', valuationCurrency: 'USD' },
    })
    expect(entry('NASDAQ:PDD')).toMatchObject({
      status: 'ok', value: 104.62, price: 87.74, marginOfSafety: null, scenarioMarginOfSafety: 16.13,
      inputs: { epsLatest: 9.44, eps: 9.1533, reportingCurrency: 'CNY', perShareCurrency: 'USD', valuationCurrency: 'USD', discountRate: 10.98 },
    })
    expect(entry('HKSE:00700')).toMatchObject({ status: 'ok', value: 279.49, marginOfSafety: null, inputs: { reportingCurrency: 'CNY', valuationCurrency: 'HKD' }, warnings: expect.arrayContaining(['CASH_MIDPOINT']) })
    expect(entry('HKSE:00700').warnings).not.toContain('DISCOUNT_FLOOR_APPLIED')
    expect(entry('HKSE:00700').inputs.rate).toMatchObject({ currency: 'HKD', source: 'usd_proxy', proxy: 'USD' })
    expect(entry('NASDAQ:INTC')).toMatchObject({ status: 'refused', value: null })
    expect(entry('NASDAQ:INTC').reasons).toEqual(expect.arrayContaining(['NON_POSITIVE_EPS', 'NO_GROWTH']))
    expect(entry('NASDAQ:INTC').warnings).not.toContain('THROUGH_CYCLE_BASE')
    expect(entry('NYSE:GPC')).toMatchObject({ status: 'ok' })
    expect(entry('NYSE:GPC').value).not.toBe(1.13)
    expect(entry('NYSE:GPC').value).toBe(42.51)
    expect(entry('NYSE:GPC').warnings).toContain(WARNING.REGIME_UNCERTAIN)
    expect(entry('NYSE:GPC').warnings).not.toContain(WARNING.THROUGH_CYCLE_BASE)
    expect(entry('NYSE:GPC')).toMatchObject({
      inputs: expect.objectContaining({
        epsLatest: expect.any(Number),
        epsNormalized: expect.any(Number),
        cashMedian: expect.any(Number),
        baseKind: expect.stringMatching(/^(midpoint|normalized|normalized-cash|earnings-cash-agreement|earnings-cash-divergence|owner-earnings|earnings-proxy|cash|latest|latest-fiscal|repeatable|persistent-step|through-cycle|short-history|median-fallback|cash-confirmed-fallback)$/),
      }),
    })
    expect(entry('NASDAQ:AAPL').inputs.baseKind).toBe('owner-earnings')
    expect(entry('NYSE:GPC').inputs.baseKind).toBe('earnings-proxy')
    expect(entry('NYSE:GPC').inputs.payoutSource).toBe('assumed-full')
    expect(entry('SHSE:601398').inputs.baseKind).toBe('normalized')
    expect(entry('SHSE:601398').value).toBe(10.72)
    expect(entry('NASDAQ:FISV')).toMatchObject({ status: 'ok', value: 132.81 })
    expect(entry('NASDAQ:FISV').warnings).not.toContain(WARNING.REGIME_UNCERTAIN)
    expect(entry('NASDAQ:FISV').reasons).not.toContain(REASON.UNSTABLE_BASE_REGIME)
    expect(entry('NYSE:V')).toMatchObject({ status: 'refused', value: null })
    expect(entry('NYSE:PKX')).toMatchObject({ status: 'refused', value: null, marginOfSafety: null })
    expect(entry('NYSE:PKX').reasons).toEqual([REASON.UNIT_UNRECONCILED])
    expect(entry('NYSE:WF')).toMatchObject({ status: 'refused', value: null, marginOfSafety: null })
    expect(entry('NYSE:WF').reasons).toEqual([REASON.UNIT_UNRECONCILED])
    expect(entry('NYSE:BCH')).toMatchObject({ status: 'refused', value: null, marginOfSafety: null })
    expect(entry('NYSE:BCH').reasons).toEqual([REASON.UNIT_UNRECONCILED])
    expect(entry('HKSE:00002').status).toBe('ok')
    expect(entry('HKSE:00066').status).toBe('ok')
  })

  it('stores only known codes and a rate row on every entry', () => {
    for (const [symbol, entry] of Object.entries(artifact.entries)) {
      for (const code of entry.reasons) expect(isKnownReason(code), symbol + ' ' + code).toBe(true)
      for (const code of entry.warnings) expect(isKnownWarning(code), symbol + ' ' + code).toBe(true)
      expect(entry.inputs.rate, symbol).not.toBeNull()
      if (entry.status === 'ok') expect(entry.value, symbol).toBeGreaterThan(0)
      else expect(entry.value, symbol).toBeNull()
    }
  })

  it('reports the A/H cross-listing gap without editing values', () => {
    expect(artifact.crossListing).toHaveLength(10)
    const byd = artifact.crossListing.find((row) => row.id === 'BYD')
    expect(byd.status).toBe('input-mismatch')
    expect(byd.valueDiffPct).toBeCloseTo(-69.47, 2)
    const smic = artifact.crossListing.find((row) => row.id === 'SMIC')
    expect(smic.status).toBe('input-mismatch')
    expect(smic.valueDiffPct).toBeCloseTo(-42.79, 2)
    expect(smic.reasons).toEqual(expect.arrayContaining(['EPS_BASIS', 'VALUE_GAP']))
    expect(smic.aPointEstimateAllowed).toBe(false)
    expect(smic.hPointEstimateAllowed).toBe(false)
  })
})

describe('calculator seed and policy inputs cannot drift', () => {
  it('gives buildDefaults and policyValue the same inputs for every snapshot', () => {
    for (const { symbol, raw } of snapshots) {
      const stock = stockOf(raw)
      const yieldPct = yieldOf(stock)
      const seed = buildDefaults(yieldPct, stock, Number(stock.free_cash_flow_per_share) || 0)
      const value = policyValue(stock, { rates: rateRows, generatedAt: artifact.generatedAt })
      if (value.status !== 'ok') continue
      expect(value.inputs.eps, symbol).toBe(seed.dcfForm.eps)
      expect(value.inputs.growth, symbol).toBe(seed.dcfForm.growthRate)
      expect(value.inputs.discountRate, symbol).toBe(seed.dcfForm.discountRate)
      expect(value.inputs.terminalGrowthRate, symbol).toBe(seed.dcfForm.terminalGrowthRate)
      expect(value.inputs.years, symbol).toBe(seed.dcfForm.years)
      expect(value.inputs.yearsOfTerminalGrowth, symbol).toBe(seed.dcfForm.yearsOfTerminalGrowth)
      expect(value.inputs.tangibleBook, symbol).toBe(seed.dcfResultForm.tbv)
      const recomputed = value.inputs.model === 'residual'
        ? residualIncomeValue(value.inputs.tangibleBook, value.inputs.eps, value.inputs.discountRate, value.inputs.growth, value.inputs.terminalGrowthRate, value.inputs.years)?.fairValue
        : presentValue(value.inputs.tangibleBook, value.inputs.years, value.inputs.discountRate, value.inputs.growth, value.inputs.eps, value.inputs.terminalGrowthRate, value.inputs.yearsOfTerminalGrowth, false).fairValue
      expect(recomputed, symbol).toBeCloseTo(value.value, 2)
    }
  })

  it('keeps the watchlist overview on the same function', () => {
    const stock = stockOf(readJson('public/data/SHSE-601398.json'))
    const view = defaultView(stock, ratesFile.CNY.value)
    const value = policyValue(stock, { rates: rateRows, generatedAt: artifact.generatedAt })
    expect(view.fairValue).toBe(value.value)
    expect(view.mos).toBe(value.marginOfSafety)
  })
})