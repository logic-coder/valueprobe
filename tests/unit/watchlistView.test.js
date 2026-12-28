import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultView, publishedRow } from '../../src/lib/watchlistView'
import { policyValue } from '../../src/lib/policy'
import { toStock } from '../../src/lib/stockRecord'

describe('watchlist default view', () => {
  it('reproduces the public policy value for a real payload', () => {
    const rates = JSON.parse(readFileSync('public/data/rates.json', 'utf8'))
    const stock = toStock(JSON.parse(readFileSync('public/data/SHSE-601398.json', 'utf8')))
    const view = defaultView(stock, rates.CNY.value)
    const value = policyValue(stock, { rate: rates.CNY.value, generatedAt: '2026-11-23' })
    expect(view.fairValue).toBe(value.value)
    expect(view.mos).toBe(value.marginOfSafety)
    expect(view.fairValue).toBeGreaterThan(0)
  })

  it('keeps a value when the price is missing and only drops the margin', () => {
    const view = defaultView({ exchange_: 'NYSE', symbol: 'X', currency: '$', reporting_currency: 'USD', per_share_currency: 'USD', earnings_base: 1.08, ttm_eps: 1.08, earning_growth_10y: 3, tangible_book: 11.24 })
    expect(view.fairValue).toBeGreaterThan(0)
    expect(view.mos).toBeNull()
  })

  it('degrades when the policy refuses the record', () => {
    expect(defaultView({ price: '¥ 9.00', ttm_eps: 0 })).toEqual({ fairValue: null, mos: null })
    expect(defaultView(null)).toEqual({ fairValue: null, mos: null })
  })
})

const comparableEntry = (overrides = {}) => ({
  status: 'ok',
  name: '工商银行', price: 9.03, priceDate: new Date().toISOString().slice(0, 10), asOf: '2026-11-19', ratesAsOf: '2026-11-18',
  value: 11.86, marginOfSafety: 23.86, reasons: [],
  inputs: { currency: 'CNY', reportingCurrency: 'CNY', perShareCurrency: 'CNY', pointEstimateAllowed: true, comparability: 'comparable' },
  ...overrides,
})

it('uses the released estimate and reference quote even if a separate stock fetch differs', () => {
  const stockRow = { name: 'ICBC', currency: '¥', price: 8.85, pe: 8.2, asOf: '2026-09-30' }
  const released = comparableEntry()
  expect(publishedRow(stockRow, released, String)).toMatchObject({
    name: '工商银行', currency: '¥', price: 9.03, fairValue: 11.86, mos: 23.86,
    pe: null, quoteNote: '', comparisonEligible: true,
  })
  expect(publishedRow(stockRow, null, String, true)).toMatchObject({
    fairValue: null, mos: null, policyNote: 'official_load_failed',
  })
})

it('drops the margin when quote metadata or comparison status is incomplete', () => {
  const stockRow = { name: 'ICBC', currency: '¥', price: 9.03 }
  expect(publishedRow(stockRow, comparableEntry({ comparisonStatus: 'unit_unverified' }), String)).toMatchObject({
    fairValue: 11.86, mos: null, comparisonEligible: false,
  })
  expect(publishedRow(stockRow, comparableEntry({ priceDate: '' }), String).mos).toBeNull()
  expect(publishedRow(stockRow, comparableEntry({ inputs: { ...comparableEntry().inputs, pointEstimateAllowed: undefined } }), String).mos).toBeNull()
  expect(publishedRow(stockRow, comparableEntry({ comparisonStatus: 'historical' }), String).mos).toBeNull()
})

it.each(['scenario', 'non-comparable'])('keeps %s estimates out of margin displays and rankings', (comparability) => {
  const released = comparableEntry({
    price: 10, priceDate: null,
    inputs: { currency: 'USD', reportingCurrency: 'USD', perShareCurrency: 'USD', comparability, pointEstimateAllowed: false },
    value: 12, marginOfSafety: 20, reasons: [],
  })
  expect(publishedRow({ name: 'X', currency: '$' }, released, String)).toMatchObject({
    fairValue: 12, mos: null, comparisonLabel: 'comparability_' + comparability.replace('-', '_'), pointEstimateAllowed: false,
    comparisonEligible: false,
  })
})

it('labels a refused entry as having no published value in list pages', () => {
  const released = comparableEntry({
    status: 'refused', value: null, marginOfSafety: null, price: 10, priceDate: null,
    inputs: { currency: 'CNY', reportingCurrency: 'CNY', perShareCurrency: 'CNY', comparability: 'refused', pointEstimateAllowed: false },
    reasons: ['NON_POSITIVE_BASE'],
  })
  const row = publishedRow({ name: 'X', currency: '¥' }, released, String)
  expect(row).toMatchObject({ fairValue: null, mos: null, comparisonLabel: 'policy_refused_title', comparisonEligible: false, pointEstimateAllowed: false })
})

it('shows a cash-flow scenario value consistently and explains its missing margin label', () => {
  const released = comparableEntry({
    price: 10, priceDate: null, value: 12, marginOfSafety: null, scenarioMarginOfSafety: -20,
    inputs: { currency: 'USD', reportingCurrency: 'USD', perShareCurrency: 'USD', comparability: 'scenario', pointEstimateAllowed: false },
    comparisonStatus: 'cash_scenario',
  })
  const row = publishedRow({ name: 'X', currency: '$' }, released, String)
  expect(row).toMatchObject({ fairValue: 12, mos: null, comparisonLabel: 'comparison_short_cash_scenario', comparisonEligible: false })
})
