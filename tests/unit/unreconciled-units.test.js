import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { policyValue } from '../../src/lib/policy'
import { toStock } from '../../src/lib/stockRecord'
import { REASON } from '../../src/lib/reasons'
import { quoteUnitReconciliation, quoteUnitUnreconciled } from '../../src/lib/unreconciledUnits'

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const ratesFile = readJson('public/data/rates.json')
const rateRows = {
  CNY: { value: ratesFile.CNY.value, asOf: ratesFile.CNY.as_of, source: 'snapshot' },
  USD: { value: ratesFile.USD.value, asOf: ratesFile.USD.as_of, source: 'snapshot' },
}
const load = (symbol) => readJson('public/data/' + symbol.replace(':', '-') + '.json')
const valueOf = (raw) => policyValue(toStock(raw), { rates: rateRows, generatedAt: '2026-11-26' })

describe('quote units are reconciled from metadata, not symbol names', () => {
  it('refuses local-currency ADR figures without an explicit conversion', () => {
    for (const symbol of ['NASDAQ:TCOM', 'NYSE:AMX', 'NYSE:BCH', 'NYSE:IX', 'NYSE:PKX', 'NYSE:SBS', 'NYSE:WF']) {
      const raw = load(symbol)
      expect(quoteUnitReconciliation(raw), symbol).toMatchObject({ ok: false, metadataComplete: true })
      const stock = toStock(raw)
      expect(stock.base_refusal).toBe(REASON.UNIT_UNRECONCILED)
      const value = policyValue(stock, { rates: rateRows, generatedAt: '2026-11-26' })
      expect(value, symbol).toMatchObject({ status: 'refused', value: null, marginOfSafety: null })
      expect(value.reasons, symbol).toContain(REASON.UNIT_UNRECONCILED)
    }
  })

  it('reconciles GRAB after market-cap/share-count evidence proves its 1:1 ordinary basis', () => {
    const raw = load('NASDAQ:GRAB')
    expect(raw.unit_unreconciled).toBe(false)
    expect(quoteUnitReconciliation(raw)).toMatchObject({ ok: true, metadataComplete: true })
    expect(policyValue(toStock(raw), { rates: rateRows, generatedAt: '2026-11-26' }).reasons).toEqual(expect.arrayContaining(['NON_POSITIVE_BASE', 'NO_GROWTH']))
  })
  it('does not let renaming a symbol bypass the same unit evidence', () => {
    const raw = { ...load('NYSE:SBS'), symbol: 'FAKE' }
    expect(quoteUnitUnreconciled(raw)).toBe(true)
    const value = valueOf(raw)
    expect(value.reasons).toContain(REASON.UNIT_UNRECONCILED)
    expect(value.status).toBe('refused')
    expect(value.value).toBeNull()
  })

  it('fails closed when currency metadata is missing or ambiguous', () => {
    expect(quoteUnitReconciliation({ currency: '$', exchange_: 'NASDAQ', symbol: 'FAKE' }))
      .toMatchObject({ ok: false, metadataComplete: false })
    expect(quoteUnitReconciliation({ currency: '$', reporting_currency: 'BRL', per_share_currency: 'USD', unit_unreconciled: true }))
      .toMatchObject({ ok: false })
  })

  it('withholds executable inputs for unit refusals without disabling other manual trials', () => {
    const artifact = readJson('public/data/intrinsic/v3.json')
    const unitRefused = artifact.entries['NYSE:SBS']
    expect(unitRefused.reasons).toContain(REASON.UNIT_UNRECONCILED)
    expect(unitRefused.inputs).not.toHaveProperty('eps')
    expect(unitRefused.inputs).not.toHaveProperty('growth')
    expect(unitRefused.inputs).not.toHaveProperty('tangibleBook')

    const cashRefused = artifact.entries['NASDAQ:CART']
    expect(cashRefused.reasons).toContain('CASH_UNRECONCILED')
    expect(cashRefused.inputs.eps).toBeGreaterThan(0)
  })

  it('leaves a reconciled ordinary listing and a checked ADR scale alone', () => {
    const tsm = valueOf(load('NYSE:TSM'))
    expect(quoteUnitUnreconciled(load('NYSE:TSM'))).toBe(false)
    expect(tsm.status).toBe('ok')
    expect(tsm.value).toBeGreaterThan(0)
    expect(tsm.reasons).not.toContain(REASON.UNIT_UNRECONCILED)
    const aapl = valueOf(load('NASDAQ:AAPL'))
    expect(aapl.status).toBe('ok')
    expect(aapl.value).toBeGreaterThan(0)
    expect(aapl.reasons).not.toContain(REASON.UNIT_UNRECONCILED)
  })

  it('converts per-share figures once before the valuation currency gate', () => {
    const original = load('NASDAQ:AAPL')
    const raw = { ...original, per_share_currency: 'CNY', per_share_fx_to_quote: 0.14 }
    expect(quoteUnitReconciliation(raw).ok).toBe(false)
    const stock = toStock(raw)
    const originalStock = toStock(original)
    expect(stock.per_share_currency).toBe('USD')
    expect(stock.per_share_fx_to_quote).toBe(1)
    expect(stock.earnings_base).toBeCloseTo(originalStock.earnings_base * 0.14, 10)
    expect(stock.cash_base).toBeCloseTo(originalStock.cash_base * 0.14, 3)
    expect(stock.tangible_book).toBeCloseTo(originalStock.tangible_book * 0.14, 10)
    const converted = policyValue(stock, { rates: rateRows, generatedAt: '2026-11-26' })
    const baseline = valueOf(original)
    expect(converted.status).toBe('ok')
    expect(converted.value).toBeCloseTo(baseline.value * 0.14, 2)
    expect(converted.inputs).toMatchObject({ currency: 'USD', perShareCurrency: 'USD', perShareFxToQuote: 1 })
  })
})
