import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { POLICY_V1, POLICY_V4_HASH, POLICY_VERSION, publishedValue } from '../../src/lib/policy'
import { REASON, WARNING } from '../../src/lib/reasons'
import { standardizeStock } from '../../src/lib/stockRecord'
import { V4_POLICY } from '../../src/lib/valuationV4'

// Real-company regression for public policy v3: the committed snapshots the
// published site reads go through the same cleaning and valuation path as the
// artifact and must still carry the facts the public method rests on. Assertions
// target the published result (status, model, disclosed rate row) and the raw
// history a reviewer can check; no rate is invented and nothing touches the
// network. A policy version bump is expected to update this file together with
// the artifact golden.
const root = process.cwd()
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const artifact = readJson('public/data/intrinsic/' + POLICY_VERSION + '.json')
// The artifact stores exactly the rows the published values used, including the
// HKD -> USD proxy, so a recompute cannot silently use a different rate.
const rates = artifact.rates
const snapshotOf = (symbol) => readJson('public/data/' + symbol.replace(':', '-') + '.json')
const valueOf = (symbol) => publishedValue(standardizeStock(snapshotOf(symbol)), { rates, generatedAt: artifact.generatedAt })
const published = (symbol) => artifact.entries[symbol]
const discountFor = (rate) => Math.max(V4_POLICY.discountFloor, Math.min(V4_POLICY.discountMax, rate.yieldPct + V4_POLICY.equityPremium))

describe('public policy v3 regression runs on the committed artifact', () => {
  it('is written for the version and hash that produced the artifact', () => {
    expect(artifact.policyVersion).toBe(POLICY_VERSION)
    expect(artifact.policyHash).toBe(POLICY_V4_HASH)
  })
})

describe('SHSE:601398 - residual income on a real bank', () => {
  it('publishes the v4 value around 10.72 on the residual model', () => {
    const value = valueOf('SHSE:601398')
    expect(value.status).toBe('ok')
    expect(value.inputs.model).toBe(POLICY_V1.model.financialInstitution)
    // Public policy v3 golden for ICBC: update only with a policy version bump.
    expect(value.value).toBeCloseTo(10.72, 2)
    expect(value.value).toBe(published('SHSE:601398').value)
    expect(value.inputs.rate.proxy).toBeNull()
    expect(value.inputs.discountRate).toBe(10)
  })
})

describe('US listings keep a published value', () => {
  for (const symbol of ['NASDAQ:AAPL', 'NASDAQ:MSFT', 'NYSE:TSM']) {
    it(symbol + ' publishes a finite value in USD', () => {
      const value = valueOf(symbol)
      expect(value.status).toBe('ok')
      expect(Number.isFinite(value.value)).toBe(true)
      expect(value.value).toBeGreaterThan(0)
      expect(value.value).toBe(published(symbol).value)
      expect(value.inputs.currency).toBe('USD')
      if (symbol === 'NYSE:TSM') {
        expect(value.inputs.reportingCurrency).toBe('TWD')
        expect(value.inputs.valuationCurrency).toBe('USD')
        expect(value.inputs.rate).toMatchObject({ currency: 'USD', source: 'snapshot', proxy: null })
        expect(value.warnings).not.toContain(WARNING.RATE_FALLBACK)
        expect(value.inputs.discountRate).toBeCloseTo(discountFor(value.inputs.rate), 4)
      } else {
        expect(value.inputs.discountRate).toBeCloseTo(discountFor(value.inputs.rate), 4)
      }
    })
  }
})


describe('NASDAQ:NVDA is published on a confirmed persistent step, not the single latest year', () => {
  it('uses the last three years of weighted earnings, not trailing earnings or the latest year alone', () => {
    const value = valueOf('NASDAQ:NVDA')
    expect(value.status).toBe('ok')
    expect(value.value).toBe(published('NASDAQ:NVDA').value)
    expect(value.inputs.officialEarningsBase).toBeCloseTo(3.6283, 4)
    expect(value.inputs.eps).toBeCloseTo(4.3171, 4)
    expect(value.inputs.epsLatest).toBeCloseTo(9.31, 2)
    expect(value.earningsDate).toBe('2026-10-25')
    expect(value.warnings).toContain(WARNING.PERSISTENT_STEP_BASE)
    expect(value.warnings).not.toContain(WARNING.LATEST_FY_BASE)
    expect(value.reasons).not.toContain(REASON.CASH_UNRECONCILED)
  })
})

describe('an unknown latest year with no clean positive year uses cash confirmation, not through-cycle', () => {
  it('publishes NYSE:PFE on the cash-confirmed fallback when the latest year is only unknown', () => {
    const value = valueOf('NYSE:PFE')
    expect(value.status).toBe('ok')
    expect(value.reasons).not.toContain(REASON.BASE_QUALITY_INSUFFICIENT)
    expect(value.warnings).toContain(WARNING.BASE_CASH_CONFIRMED)
    expect(value.warnings).not.toContain(WARNING.THROUGH_CYCLE_BASE)
    expect(value.inputs.baseKind).toBe('earnings-proxy')
    expect(value.value).toBe(published('NYSE:PFE').value)
    expect(published('NYSE:PFE').status).toBe('ok')
  })
})

describe('NYSE:PGR - an underwriting insurer uses residual income when a clean year exists', () => {
  it('refuses Progressive when whitelist pollution leaves no clean positive year, and does not invent adjusted EPS', () => {
    const value = valueOf('NYSE:PGR')
    expect(value.inputs.model).toBe(POLICY_V1.model.financialInstitution)
    expect(value.status).toBe('refused')
    expect(value.value).toBeNull()
    expect(value.reasons).toContain(REASON.BASE_QUALITY_INSUFFICIENT)
    expect(value.reasons).not.toContain(REASON.CASH_UNRECONCILED)
    expect(value.warnings).toContain(WARNING.BASE_QUALITY_REDUCED)
    expect(value.warnings).not.toContain(WARNING.THROUGH_CYCLE_BASE)
    expect(value.value).toBe(published('NYSE:PGR').value)
    expect(published('NYSE:PGR').status).toBe('refused')
  })

  it('refuses Assurant for the same quality-gate reason, and does not cash-bound a financial residual path', () => {
    const value = valueOf('NYSE:AIZ')
    expect(value.inputs.model).toBe(POLICY_V1.model.financialInstitution)
    expect(value.status).toBe('refused')
    expect(value.value).toBeNull()
    expect(value.reasons).toContain(REASON.BASE_QUALITY_INSUFFICIENT)
    expect(value.warnings).toContain(WARNING.BASE_QUALITY_REDUCED)
    expect(value.warnings).not.toContain(WARNING.BASE_CASH_CONFIRMED)
    expect(value.warnings).not.toContain(WARNING.THROUGH_CYCLE_BASE)
    expect(value.value).toBe(published('NYSE:AIZ').value)
    expect(published('NYSE:AIZ').status).toBe('refused')
  })
})
describe('refusals name the missing fact instead of inventing one', () => {
  it('NASDAQ:INTC is refused when known-quality years are not a positive official base', () => {
    const value = valueOf('NASDAQ:INTC')
    expect(value.status).toBe('refused')
    expect(value.value).toBeNull()
    expect(value.reasons).toEqual(expect.arrayContaining([REASON.NON_POSITIVE_EPS, REASON.NO_GROWTH]))
    expect(value.warnings).not.toContain(WARNING.THROUGH_CYCLE_BASE)
    expect(value.reasons).toEqual(published('NASDAQ:INTC').reasons)
    expect(published('NASDAQ:INTC').status).toBe('refused')
  })

  it('NYSE:V is refused after the EPS parser cannot recover a growth history', () => {
    const value = valueOf('NYSE:V')
    expect(value.status).toBe('refused')
    expect(value.value).toBeNull()
    expect(value.reasons).toContain(REASON.NO_GROWTH)
    expect(value.reasons).toEqual(published('NYSE:V').reasons)
  })
})

describe('HKSE listings use quote-currency values with evidence-backed reporting currencies', () => {
  for (const symbol of ['HKSE:00002', 'HKSE:00066']) {
    it(symbol + ' publishes a finite value', () => {
      const value = valueOf(symbol)
      expect(value.status).toBe('ok')
      expect(Number.isFinite(value.value)).toBe(true)
      expect(value.value).toBeGreaterThan(0)
      expect(value.value).toBe(published(symbol).value)
      expect(value.inputs.currency).toBe('HKD')
      expect(value.inputs.reportingCurrency).toBe('HKD')
      expect(value.inputs.currencyBasis.reporting.code).toBe('HKD')
      expect(value.inputs.rate.currency).toBe('HKD')
      expect(value.inputs.rate.proxy).toBe('USD')
      expect(value.inputs.discountRate).toBeCloseTo(discountFor(value.inputs.rate), 4)
    })
  }
})

describe('a negative growth history is published with a default terminal and a regime warning', () => {
  it('keeps a valued company whose official path starts at 0% and fades to the default terminal', () => {
    const candidates = Object.keys(artifact.entries).filter((symbol) =>
      artifact.entries[symbol].status === 'ok'
      && artifact.entries[symbol].warnings.includes(WARNING.REGIME_UNCERTAIN)
      && artifact.entries[symbol].inputs.growth === 0)
    expect(candidates.length).toBeGreaterThan(0)
    const symbol = candidates[0]
    const value = valueOf(symbol)
    expect(value.status).toBe('ok')
    expect(value.value).toBeGreaterThan(0)
    expect(value.inputs.growth).toBe(0)
    expect(value.inputs.terminalGrowthRate).toBe(published(symbol).inputs.terminalGrowthRate)
    expect(value.inputs.terminalGrowthRate).toBeGreaterThan(0)
    expect(value.inputs.terminalGrowthRate).toBeLessThanOrEqual(4)
    expect(value.warnings).toContain(WARNING.REGIME_UNCERTAIN)
    expect(value.warnings).not.toContain(WARNING.NEGATIVE_HISTORY_ZEROED)
    expect(value.warnings).not.toContain(WARNING.NEGATIVE_HISTORY_GROWTH)
    expect(value.value).toBe(published(symbol).value)
  })
})

describe('Hong Kong dividends stay empty rather than repeating one current payout', () => {
  it('stores null dividends_per_share on every HKSE annual row', () => {
    const symbols = Object.keys(artifact.entries).filter((symbol) => symbol.startsWith('HKSE:'))
    expect(symbols.length).toBeGreaterThan(0)
    for (const symbol of symbols) {
      const annual = snapshotOf(symbol).financials?.annual || []
      expect(annual.length).toBeGreaterThan(0)
      for (const row of annual) expect(row.dividends_per_share).toBeNull()
    }
  })
})

describe('raw history facts survive the cleaning path', () => {
  it('NASDAQ:NVDA keeps FY2023 EPS at the restated 0.17', () => {
    // NVIDIA's fiscal year ends in January, so the FY2023 row is dated 2023-01.
    const row = snapshotOf('NASDAQ:NVDA').financials.annual.find((item) => item.date === '2023-01')
    expect(row).toBeDefined()
    expect(row.eps_without_nri).toBeCloseTo(0.17, 4)
    expect(row.operating_income_per_share).toBeGreaterThan(0) // a real year, not a tagging hole
  })

  it('NASDAQ:AAPL keeps FY2017 EPS at 2.3025', () => {
    // Apple's fiscal year ends in September, so the FY2017 row is dated 2017-09.
    const row = snapshotOf('NASDAQ:AAPL').financials.annual.find((item) => item.date === '2017-09')
    expect(row).toBeDefined()
    expect(row.eps_without_nri).toBeCloseTo(2.3025, 4)
  })
})
