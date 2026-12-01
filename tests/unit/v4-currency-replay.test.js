import { describe, expect, it } from 'vitest'
import { reconcileReportingCurrency } from '../../scripts/research/v4-currency-replay.mjs'
import { toStock } from '../../src/lib/stockRecord.js'

const raw = {
  exchange_: 'HKSE', symbol: '00000', currency: 'HK$', per_share_currency: 'HKD', per_share_fx_to_quote: 1,
  fundamentals_currency: 'CNY', fx_to_quote: 1.15,
  financials: { annual: [{ date: '2024-12', eps_without_nri: 1.288 }, { date: '2025-12', eps_without_nri: 1.219 }] },
}
const filing = {
  symbol: 'HKSE:00000', presentationCurrency: 'CNY', filedAt: '2026-04-08', source: 'https://example.com/filed-report',
  annualDilutedEps: [{ periodEnd: '2024-12-31', value: 1.12, decimals: 2 }, { periodEnd: '2025-12-31', value: 1.06, decimals: 2 }],
}

describe('reporting currency evidence replay', () => {
  it('reconciles filing amounts to the stored quote units and keeps the stock inputs in quote currency', () => {
    const result = reconcileReportingCurrency(raw, filing, '2026-04-08')
    expect(result.status).toBe('reporting-currency-verified')
    expect(result.stock).toEqual({ ...toStock(raw), reporting_currency: 'CNY', reporting_currency_source: filing.source })
    expect(raw.reporting_currency).toBeUndefined()
  })

  it('checks dates, issuer identity, and conflicting currency evidence', () => {
    expect(reconcileReportingCurrency(raw, filing, '2026-04-07').status).toBe('invalid-filing-evidence')
    expect(reconcileReportingCurrency(raw, { ...filing, symbol: 'HKSE:99999' }, '2026-05-01').status).toBe('invalid-filing-evidence')
    expect(reconcileReportingCurrency({ ...raw, reporting_currency: 'HKD' }, filing, '2026-05-01').status).toBe('conflicting-reporting-currency')
  })

  it('can supply the missing reporting unit when the US listing and its converted EPS are already aligned', () => {
    const listed = { ...raw, exchange_: 'NYSE', symbol: 'UNIT', currency: '$', per_share_currency: 'USD' }
    const result = reconcileReportingCurrency(listed, { ...filing, symbol: 'NYSE:UNIT' }, '2026-05-01')
    expect(result.status).toBe('reporting-currency-verified')
    expect(result.stock.per_share_currency).toBe('USD')
    expect(result.stock.base_refusal).not.toBe('UNIT_UNRECONCILED')
  })

  it('withholds a repair when FX metadata or the matched fiscal inputs disagree', () => {
    expect(reconcileReportingCurrency({ ...raw, fx_to_quote: 0 }, filing, '2026-05-01').status).toBe('unverified-per-share-conversion')
    expect(reconcileReportingCurrency({ ...raw, fx_to_quote: 1.25 }, filing, '2026-05-01').status).toBe('filing-eps-mismatch')
    const badPeriod = { ...filing, annualDilutedEps: [{ periodEnd: 20251231, value: 1.06, decimals: 2 }] }
    expect(reconcileReportingCurrency(raw, badPeriod, '2026-05-01').status).toBe('invalid-fiscal-anchors')
  })
})
