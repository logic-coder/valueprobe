import { describe, expect, it } from 'vitest'
import {
  EXCLUSION_REASON_ORDER,
  PRODUCTION_SIGNAL_RULE,
  evaluateSignalEligibility,
  legacyV3AllowsComparison,
  meetsMarginThreshold,
  modelAllowsComparison,
  primaryExclusionReason,
  quoteAllowsComparison,
} from '../../src/lib/comparisonEligibility'

const complete = (overrides = {}) => ({
  status: 'ok', value: 120, price: 90, priceDate: '2026-12-11',
  marginOfSafety: 25, asOf: '2026-11-26', ratesAsOf: '2026-12-11',
  reasons: [], warnings: [],
  inputs: { currency: 'USD', reportingCurrency: 'USD', perShareCurrency: 'USD', pointEstimateAllowed: true, comparability: 'comparable' },
  ...overrides,
})
const legacy = (overrides = {}) => ({
  status: 'ok', value: 120, price: 90, priceDate: '2026-12-11', marginOfSafety: 25,
  asOf: '2026-11-26', ratesAsOf: '2026-12-11',
  inputs: { currency: 'USD', reportingCurrency: 'USD', perShareCurrency: 'USD' },
  ...overrides,
})

describe('margin threshold in integer decimal units', () => {
  it('accepts 100 against 90 and rejects 90.01 while 89.99 passes', () => {
    expect(meetsMarginThreshold(100, 90)).toBe(true)
    expect(meetsMarginThreshold(100, 90.01)).toBe(false)
    expect(meetsMarginThreshold(100, 89.99)).toBe(true)
  })

  it('keeps multi-decimal quote precision at the boundary', () => {
    expect(meetsMarginThreshold(80.08, 72.07)).toBe(true)
    expect(meetsMarginThreshold(80.08, 72.08)).toBe(false)
    expect(meetsMarginThreshold(8.455, 7.6)).toBe(true)
    expect(meetsMarginThreshold(8.455, 7.61)).toBe(false)
  })

  it('handles floating point values exactly', () => {
    expect(meetsMarginThreshold(0.3, 0.27)).toBe(true)
    expect(meetsMarginThreshold(0.1 + 0.2, 0.27)).toBe(true)
    expect(meetsMarginThreshold(0.1 + 0.2, 0.2700000000000001)).toBe(false)
  })

  it('supports other thresholds and rejects missing or non-positive values', () => {
    expect(meetsMarginThreshold(100, 95, 0.05)).toBe(true)
    expect(meetsMarginThreshold(100, 95.01, 0.05)).toBe(false)
    expect(meetsMarginThreshold(100, 80, 0.2)).toBe(true)
    expect(meetsMarginThreshold(100, 80.01, 0.2)).toBe(false)
    for (const [value, price] of [[null, 90], [100, null], [100, ''], [0, 0], [-1, -2], [Infinity, 1], [NaN, 1]]) {
      expect(meetsMarginThreshold(value, price), String(value) + '/' + String(price)).toBe(false)
    }
  })
})

describe('model and quote comparison eligibility', () => {
  it('requires explicit point-estimate permission on v4 entries', () => {
    expect(modelAllowsComparison(complete())).toEqual({ eligible: true, reasons: [] })
    expect(modelAllowsComparison(complete({ inputs: { ...complete().inputs, pointEstimateAllowed: undefined } })).eligible).toBe(false)
    expect(modelAllowsComparison(complete({ inputs: { ...complete().inputs, pointEstimateAllowed: 'true' } })).eligible).toBe(false)
    expect(modelAllowsComparison(complete({ inputs: { ...complete().inputs, pointEstimateAllowed: false } })).reasons).toContain('MODEL_POINT_ESTIMATE_NOT_ALLOWED')
    expect(modelAllowsComparison(complete({ inputs: { ...complete().inputs, comparability: 'scenario' } })).reasons).toContain('MODEL_COMPARABILITY_NOT_COMPARABLE')
  })

  it('rejects refused, missing, zero, negative and non-finite values or prices', () => {
    expect(modelAllowsComparison(complete({ status: 'refused' })).reasons).toContain('MODEL_STATUS_NOT_OK')
    for (const value of [null, 0, -5, NaN, Infinity, '120']) {
      expect(modelAllowsComparison(complete({ value })).reasons, String(value)).toContain('MODEL_VALUE_MISSING')
    }
    for (const price of [null, 0, -1, NaN, Infinity, '90']) {
      expect(quoteAllowsComparison(complete({ price })).reasons, String(price)).toContain('QUOTE_PRICE_MISSING')
    }
  })

  it('requires a complete, aligned quote and finite published margin', () => {
    expect(quoteAllowsComparison(complete())).toEqual({ eligible: true, reasons: [] })
    expect(quoteAllowsComparison(complete({ comparisonStatus: 'unit_unverified' })).reasons).toContain('QUOTE_UNIT_UNVERIFIED')
    expect(quoteAllowsComparison(complete({ comparisonStatus: 'historical' })).reasons).toContain('QUOTE_HISTORICAL')
    expect(quoteAllowsComparison(complete({ priceDate: '' })).reasons).toContain('QUOTE_DATE_MISSING')
    expect(quoteAllowsComparison(complete({ asOf: null })).reasons).toContain('EARNINGS_AS_OF_MISSING')
    expect(quoteAllowsComparison(complete({ ratesAsOf: null })).reasons).toContain('RATE_DATE_MISSING')
    expect(quoteAllowsComparison(complete({ marginOfSafety: null })).reasons).toContain('PUBLISHED_MARGIN_MISSING')
    expect(quoteAllowsComparison(complete({ inputs: { ...complete().inputs, currency: null } })).reasons).toContain('QUOTE_CURRENCY_MISSING')
    expect(quoteAllowsComparison(complete({ inputs: { ...complete().inputs, reportingCurrency: null } })).reasons).toContain('REPORTING_CURRENCY_MISSING')
    expect(quoteAllowsComparison(complete({ inputs: { ...complete().inputs, perShareCurrency: 'HKD' } })).reasons).toContain('PER_SHARE_UNIT_MISMATCH')
  })

  it('rejects a snapshot quote that disagrees with the published entry', () => {
    const matching = { price: 90, priceDate: '2026-12-11', currency: 'USD', asOf: '2026-11-26' }
    expect(quoteAllowsComparison(complete(), matching).eligible).toBe(true)
    expect(quoteAllowsComparison(complete(), { ...matching, price: 90.01 }).reasons).toContain('QUOTE_PRICE_MISMATCH')
    expect(quoteAllowsComparison(complete(), { ...matching, priceDate: '2026-12-10' }).reasons).toContain('QUOTE_DATE_MISMATCH')
    expect(quoteAllowsComparison(complete(), { ...matching, currency: 'HKD' }).reasons).toContain('QUOTE_CURRENCY_MISMATCH')
    expect(quoteAllowsComparison(complete(), { ...matching, asOf: '2026-11-25' }).reasons).toContain('EARNINGS_AS_OF_MISMATCH')
  })

  it('adapts frozen v3 entries explicitly without inventing v4 fields', () => {
    expect(legacyV3AllowsComparison(legacy())).toEqual({ eligible: true, reasons: [] })
    expect(legacyV3AllowsComparison(legacy({ comparisonStatus: 'unit_unverified' })).reasons).toContain('V3_QUOTE_UNIT_UNVERIFIED')
    expect(legacyV3AllowsComparison(legacy({ marginOfSafety: null })).reasons).toContain('V3_PUBLISHED_MARGIN_MISSING')
    expect(legacyV3AllowsComparison(null).reasons).toContain('V3_ENTRY_MISSING')
  })
})

describe('production signal eligibility', () => {
  it('requires both arms comparable, aligned and at least 10%', () => {
    const result = evaluateSignalEligibility({ v3Entry: legacy(), v4Entry: complete(), symbol: 'TEST:X' })
    expect(result.eligible).toBe(true)
    expect(result.reasons).toEqual([])
    expect(result.margins.v3).toBeCloseTo(0.25, 12)
    expect(result.margins.v4).toBeCloseTo(0.25, 12)
  })

  it('rejects a missing v4 point estimate even when the v3 margin passes', () => {
    const result = evaluateSignalEligibility({
      v3Entry: legacy(), symbol: 'TEST:X',
      v4Entry: complete({ inputs: { ...complete().inputs, pointEstimateAllowed: false, comparability: 'scenario' } }),
    })
    expect(result.eligible).toBe(false)
    expect(result.reasons).toContain('V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED')
  })

  it('rejects a unit-unverified arm instead of using the fallback value', () => {
    const result = evaluateSignalEligibility({ v3Entry: legacy(), v4Entry: complete({ comparisonStatus: 'unit_unverified' }), symbol: 'TEST:X' })
    expect(result.eligible).toBe(false)
    expect(result.reasons).toContain('V4_QUOTE_UNIT_UNVERIFIED')
  })

  it('requires the two arms to share price, quote date and currency', () => {
    expect(evaluateSignalEligibility({ v3Entry: legacy({ price: 90.01 }), v4Entry: complete(), symbol: 'TEST:X' }).reasons).toContain('ARMS_PRICE_MISMATCH')
    expect(evaluateSignalEligibility({ v3Entry: legacy({ priceDate: '2026-12-10' }), v4Entry: complete(), symbol: 'TEST:X' }).reasons).toContain('ARMS_QUOTE_DATE_MISMATCH')
    expect(evaluateSignalEligibility({ v3Entry: legacy({ inputs: { ...legacy().inputs, currency: 'HKD' } }), v4Entry: complete(), symbol: 'TEST:X' }).reasons).toContain('ARMS_CURRENCY_MISMATCH')
  })

  it('reports each arm threshold separately at the boundary', () => {
    const boundary = { value: 100, price: 90, marginOfSafety: 10 }
    const atBoundary = evaluateSignalEligibility({ v3Entry: legacy(boundary), v4Entry: complete(boundary), symbol: 'TEST:X' })
    expect(atBoundary.eligible).toBe(true)
    const v4Below = evaluateSignalEligibility({ v3Entry: legacy(boundary), v4Entry: complete({ ...boundary, price: 90.01, marginOfSafety: 9.99 }), symbol: 'TEST:X' })
    expect(v4Below.reasons).toContain('V4_MARGIN_BELOW_THRESHOLD')
    const v3Below = evaluateSignalEligibility({ v3Entry: legacy({ ...boundary, price: 90.01, marginOfSafety: 9.99 }), v4Entry: complete(boundary), symbol: 'TEST:X' })
    expect(v3Below.reasons).toContain('V3_MARGIN_BELOW_THRESHOLD')
  })

  it('reports missing entries and picks a deterministic primary reason', () => {
    expect(evaluateSignalEligibility({ v3Entry: null, v4Entry: complete(), symbol: 'TEST:X' }).reasons).toContain('V3_ENTRY_MISSING')
    expect(evaluateSignalEligibility({ v3Entry: legacy(), v4Entry: null, symbol: 'TEST:X' }).reasons).toContain('V4_ENTRY_MISSING')
    expect(primaryExclusionReason(['V4_MARGIN_BELOW_THRESHOLD', 'V4_QUOTE_UNIT_UNVERIFIED'])).toBe('V4_QUOTE_UNIT_UNVERIFIED')
    expect(primaryExclusionReason(['V3_MARGIN_BELOW_THRESHOLD'])).toBe('V3_MARGIN_BELOW_THRESHOLD')
    expect(EXCLUSION_REASON_ORDER.length).toBeGreaterThan(20)
  })

  it('freezes the new production rule and its V4.3 parent', () => {
    expect(PRODUCTION_SIGNAL_RULE.version).toBe('v4.4-comparable-both-margin-10')
    expect(PRODUCTION_SIGNAL_RULE.parent.version).toBe('v4.3-both-margin-10')
    expect(PRODUCTION_SIGNAL_RULE.parent.specSha256).toBe('548c6af8b5f8990ca6161da379ba15beff59a8ecd2c83e1b6fb3a8cafcb921c4')
  })
})
