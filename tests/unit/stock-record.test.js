import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { toStock } from '../../src/lib/stockRecord'
import { officialGrowth } from '../../src/lib/assumptions'
import { reportingCurrency, reportingCurrencySource } from '../../src/lib/riskFree'
import { policyGrowth, policyValue } from '../../src/lib/policy'
import { REASON } from '../../src/lib/reasons'

const read = (symbol) => JSON.parse(readFileSync('public/data/' + symbol.replace(':', '-') + '.json', 'utf8'))

it('corroborates a column-only route while preserving an explicitly classified bank', () => {
  const raw = { exchange_: 'NYSE', symbol: 'OLD-OPERATING-ISSUER', company: 'Operating Company',
    financials: { annual: [{ date: '2014-12-31', book_value_per_share: 10, eps_without_nri: 1 }] } }
  expect(toStock(raw).classification_basis).toBe('columns')
  expect(toStock(raw, { corroboratedOperatingSic: 6798 }).classification_basis).toBe('columns')
  const operating = toStock(raw, { corroboratedOperatingSic: 1311 })
  expect(operating.classification_basis).toBe('historical-sic')
  expect(operating.financial_institution).toBeUndefined()
  const bank = toStock({ ...raw, symbol: 'WFC' }, { corroboratedOperatingSic: 1311 })
  expect(bank.classification_basis).toBe('industry')
  expect(bank.financial_institution).toBe(true)
})

describe('quote and reporting currency provenance', () => {
  it('does not turn a Hong Kong vendor report flag into verified reporting currency', () => {
    const stock = toStock({ exchange_: 'HKSE', symbol: '00700', currency: 'HK$', price: 'HK$373.6', report_currency: 'HKD', reporting_currency: null, reporting_currency_source: null })
    expect(stock.reporting_currency).toBeNull()
    expect(reportingCurrency(stock)).toBe('HKD')
    expect(reportingCurrencySource(stock)).toBe('quote-fallback')
    expect(stock.per_share_currency).toBe('HKD')
    expect(stock.per_share_fx_to_quote).toBe(1)
  })
})

describe('official growth is recomputed from annual series', () => {
  it('walks HSBC past the 2016 trough and publishes a ten-year rate from the annuals', () => {
    const raw = read('HKSE:00005')
    // Vendor 10y (13.16) may be present on the raw snapshot; official growth is still
    // recomputed from the annuals, walking past the 2016 0.57 trough to 2017.
    expect(raw.earning_growth_10y).toBe(13.16)
    const stock = toStock(raw)
    expect(stock.earning_growth_10y).toBeCloseTo((Math.pow(9.9014 / 3.6818, 1 / 8) - 1) * 100, 2)
    expect(policyGrowth(stock.earning_growth_10y).adopted).toBe(stock.earning_growth_10y)
    const value = policyValue(stock, { rate: 5.07 })
    expect(value.reasons).not.toContain(REASON.NO_GROWTH)
    expect(value.inputs.growth).toBe(stock.earning_growth_10y)
  })

  it('does not null Roper after a one-off earnings spike while revenue per share stays up', () => {
    const raw = read('NASDAQ:ROP')
    expect(raw.earning_growth_10y).toBe(9.2)
    const stock = toStock(raw)
    expect(stock.growth_refused?.eps).toBeUndefined()
    expect(stock.earning_growth_10y).toBeGreaterThan(0)
    const value = policyValue(stock, { rate: 5.07 })
    expect(value.reasons).not.toContain(REASON.NO_GROWTH)
    expect(value.inputs.growth).toBe(policyGrowth(stock.earning_growth_10y).adopted)
  })

  it('walks CR Beer and Li Ning forward from 2016, not back to 2010 or 2006', () => {
    const beer = toStock(read('HKSE:00291'))
    expect(beer.earning_growth_10y).toBeCloseTo((Math.pow(1.2241 / 0.2589, 1 / 9) - 1) * 100, 2)
    expect(beer.earning_growth_10y).not.toBe(-4.29)
    const lining = toStock(read('HKSE:02331'))
    expect(lining.earning_growth_10y).toBeCloseTo((Math.pow(1.3359 / 0.3407, 1 / 9) - 1) * 100, 2)
    expect(lining.earning_growth_10y).not.toBe(7.6)
    expect(policyGrowth(beer.earning_growth_10y).adopted).toBe(15)
    expect(policyGrowth(lining.earning_growth_10y).adopted).toBe(15)
    const official = officialGrowth({ growth10: lining.earning_growth_10y, growth5: lining.earning_growth_5y, hasPositiveBase: true })
    expect(official.adopted).toBeCloseTo(10.92, 2)
    expect(official.window).toBe('5y')
    expect(official.highGrowth).toBeCloseTo(12.92, 2)
    expect(lining.earning_growth_5y).toBeCloseTo(10.92, 2)
    const value = policyValue(lining, { rate: 5.07 })
    expect(value.inputs.growth).toBeCloseTo(10.92, 2)
  })
})
