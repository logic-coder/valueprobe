import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { publishedValue } from '../../src/lib/policy.js'
import { standardizeStock, toStock } from '../../src/lib/stockRecord.js'
import { withholdPublishedValue } from '../../src/lib/publicationWithholdings.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const rawOf = (symbol) => JSON.parse(readFileSync('public/data/' + symbol.replace(':', '-') + '.json', 'utf8'))
const perShare = (key) => key === 'tangible_book' || key.endsWith('_per_share') || /(^|_)eps($|_)/.test(key)
const scalePerShare = (row, multiplier) => Object.fromEntries(Object.entries(row).map(([key, value]) =>
  [key, typeof value === 'number' && perShare(key) ? value * multiplier : value]))
const contour = (value) => ({
  value: value.value, band: value.band, comparability: value.inputs?.comparability,
  margin: value.marginOfSafety, cash: value.cash?.value ?? null, eps: value.inputs?.eps,
  growth: value.inputs?.growth, discount: value.inputs?.discountRate,
})
const scaledMsft = (multiplier) => {
  const raw = rawOf('NASDAQ:MSFT')
  return {
    ...scalePerShare(raw, multiplier),
    per_share_currency: 'CNY',
    per_share_fx_to_quote: 1 / multiplier,
    financials: { ...raw.financials, annual: raw.financials.annual.map((row) => scalePerShare(row, multiplier)) },
  }
}
const valueBundle = (bundle) => publishedValue(bundle, { rates: artifact.rates, generatedAt: artifact.generatedAt })
const options = { rates: artifact.rates, generatedAt: artifact.generatedAt }

describe('explicit standardized bundle (W4)', () => {
  it('rejects stock-only or legacy calls instead of reading hidden state', () => {
    const raw = scaledMsft(2)
    const prepared = standardizeStock(raw)
    expect('_standardizedAnnual' in prepared.stock).toBe(false)
    expect('_unitContext' in prepared.stock).toBe(false)
    expect(() => publishedValue(toStock(raw), options)).toThrow(/explicit.*bundle/)
    expect(() => publishedValue(structuredClone(toStock(raw)), options)).toThrow(/explicit.*bundle/)
    expect(() => publishedValue(prepared.stock, raw.financials.annual.slice(), options)).toThrow(/explicit.*bundle/)
    expect(() => publishedValue({ ...prepared, kind: 'stock' }, options)).toThrow(/explicit.*bundle/)
    expect(Array.isArray(prepared.annual)).toBe(true)
    expect(typeof prepared.units).toBe('object')
  })

  it('uses the annual rows carried by the bundle rather than an object reference', () => {
    const raw = scaledMsft(2)
    const prepared = standardizeStock(raw)
    const baseline = valueBundle(prepared)
    expect(contour(baseline)).toMatchObject({ comparability: 'scenario', margin: null })
    const roundTrip = JSON.parse(JSON.stringify(prepared))
    for (const bundle of [prepared, roundTrip, structuredClone(prepared), { ...roundTrip, annual: roundTrip.annual.slice() }]) {
      expect(contour(valueBundle(bundle))).toEqual(contour(baseline))
    }
    const edited = { ...prepared, annual: prepared.annual.map((row) => ({ ...row, eps_without_nri: row.eps_without_nri * 10 })) }
    expect(contour(valueBundle(edited)).value).not.toBe(baseline.value)
  })

  it('keeps equivalent per-share units identical and still refuses a missing conversion', () => {
    const baseline = valueBundle(standardizeStock(rawOf('NASDAQ:MSFT')))
    for (const multiplier of [0.5, 2, 10]) {
      const prepared = standardizeStock(scaledMsft(multiplier))
      expect(prepared.units.fxApplied).toBe(true)
      expect(prepared.units.perShareToQuoteFx).toBe(1 / multiplier)
      expect(contour(valueBundle(prepared))).toEqual(contour(baseline))
    }
    const tsm = rawOf('NYSE:TSM')
    const missing = standardizeStock({ ...tsm, per_share_currency: 'CNY', per_share_fx_to_quote: undefined })
    const value = valueBundle(missing)
    expect(value.status).toBe('refused')
    expect(value.reasons).toContain('UNIT_UNRECONCILED')
    expect(value.marginOfSafety).toBeNull()
    expect(missing.units.issue).toBe('per-share-fx-missing')
  })

  it('keeps all 1,119 snapshot values stable when rebuilt from the standard bundle', () => {
    const names = readdirSync('public/data').filter((name) => /^[A-Z]{2,}-.+\.json$/.test(name))
    expect(names.length).toBe(1119)
    let mismatches = 0
    for (const name of names) {
      const raw = JSON.parse(readFileSync('public/data/' + name, 'utf8'))
      const bundle = standardizeStock(raw)
      const value = withholdPublishedValue(valueBundle(bundle), raw.exchange_ + ':' + raw.symbol)
      const saved = artifact.entries[raw.exchange_ + ':' + raw.symbol]
      if (!saved || value.status !== saved.status || value.value !== saved.value || JSON.stringify(value.band) !== JSON.stringify(saved.band)) mismatches++
      if (saved?.status === 'ok' && contour(value).margin !== contour(saved).margin) mismatches++
    }
    expect(mismatches).toBe(0)
  })

  it('removes the hidden state and old single-stock entry from the source', () => {
    const source = readFileSync('src/lib/stockRecord.js', 'utf8')
    expect(source).not.toContain('WeakMap')
    expect(source).not.toContain('UNIT_MEMORY')
    expect(source).not.toContain('_standardizedAnnual')
    expect(source).not.toContain('_unitContext')
    expect(source).not.toContain('unitContextOf')
    expect(source).not.toContain('standardizedAnnual')
  })
})
