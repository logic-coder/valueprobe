import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { parseDailySource, reconcileDecisionQuoteUnit, selectDecisionDailyClose, validateMarketInputsBundle } from '../../scripts/research/fetch-v4-decision-market-inputs.mjs'

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const ordinarySecurity = () => ({ securityPath: 'ordinary-common', quoteCurrency: 'USD', financialCurrency: 'USD', adrRatio: 1, spinOffs: [] })

function raw (date, price) {
  return { d: date, o: price, h: price + 1, l: price - 1, c: price, v: 1000, a: price * 1000 }
}

function series (ticker, quoteSymbol, rawRows, security = ordinarySecurity(), windowStart = '2014-06-01', windowEnd = '2014-06-30') {
  const rows = rawRows.map((row) => ({ asOf: row.d, price: row.c }))
  return {
    ticker, quoteSymbol, exchange: ticker === 'HORMEL' ? 'NYSE' : 'NASDAQ', security, source: 'sina-usstock-daily',
    sourceUrl: `https://stock.finance.sina.com.cn/usstock/api/jsonp.php/var/US_MinKService.getDailyK/US_MinKService.getDailyK?symbol=${quoteSymbol}`,
    rawCloseField: 'c', interval: 'daily', adjustment: 'none', windowStart, windowEnd,
    sourcePayloadSha256: 'payload', sourcePayloadBytes: 100, rawRowsSha256: hash(rawRows), rawRows, rows, sha256: hash(rows),
  }
}

function request (ticker, overrides = {}) {
  return { ticker, exchange: ticker === 'HORMEL' ? 'NYSE' : 'NASDAQ', decisionAt: '2014-06-08', effectiveDate: '2014-06-07', selectionMode: 'on-or-after-effective', quoteSecurity: ordinarySecurity(), ...overrides }
}

function quote (source, req) {
  const selected = selectDecisionDailyClose(source.rows, req)
  const unitAudit = reconcileDecisionQuoteUnit(req, source.rawRows.find((row) => row.d === selected.selected.asOf).c)
  return {
    ticker: source.ticker, quoteSymbol: source.quoteSymbol, decisionAt: req.decisionAt, effectiveDate: req.effectiveDate,
    selectionMode: req.selectionMode, asOf: selected.selected.asOf, price: unitAudit.price,
    nextTradingDay: selected.nextTradingDay, currency: 'USD', adjustment: 'none', interval: 'daily', source: 'sina-usstock-daily',
    sourceUrl: source.sourceUrl, seriesSha256: source.sha256,
    method: req.selectionMode === 'prior-close' ? 'unadjusted-daily-close-on-or-before-decision' : 'unadjusted-daily-close-first-session-on-or-after-effective-date',
    quoteLagCalendarDays: selected.quoteLagCalendarDays, unitAudit,
  }
}

function bundle () {
  const apple = series('AAPL', 'AAPL', [raw('2014-06-06', 645.57), raw('2014-06-09', 93.70)])
  const hormel = series('HORMEL', 'HRL', [raw('2014-06-06', 49.27), raw('2014-06-09', 49.57)])
  const appleRequest = request('AAPL')
  const hormelRequest = request('HORMEL')
  return {
    schemaVersion: 4, quoteInterval: 'daily',
    splitControl: { ticker: 'AAPL', splitDate: '2014-06-09', before: 645.57, after: 93.70 },
    series: [apple, hormel], quotes: [quote(apple, appleRequest), quote(hormel, hormelRequest)], missingQuotes: [],
    rateSeries: [{ asOf: '2014-06-06', yieldPct: 2.60 }],
    rates: [{ decisionAt: '2014-06-08', asOf: '2014-06-06', yieldPct: 2.60 }],
  }
}

const requests = () => [request('AAPL'), request('HORMEL')]

describe('verified unadjusted daily market inputs', () => {
  it('parses the raw Sina close field without adjustment transforms', () => {
    const body = `/* script */ var([{"d":"2014-06-06","o":"645.57","h":"646.57","l":"644.57","c":"645.57","v":"1000","a":"645570"}])`
    expect(parseDailySource(body)).toEqual([raw('2014-06-06', 645.57)])
    expect(parseDailySource('var(null)')).toEqual([])
  })

  it('selects the actual prior trading day for a fixed weekend decision', () => {
    const selected = selectDecisionDailyClose([
      { asOf: '2014-06-06', price: 645.57 },
      { asOf: '2014-06-09', price: 93.70 },
    ], request('AAPL', { decisionAt: '2014-06-08', effectiveDate: '2014-06-08', selectionMode: 'prior-close' }))
    expect(selected).toEqual({ selected: { asOf: '2014-06-06', price: 645.57 }, nextTradingDay: '2014-06-09', quoteLagCalendarDays: 2 })
  })

  it('uses the first actual session on or after a weekend effective date', () => {
    const selected = selectDecisionDailyClose([
      { asOf: '2014-06-06', price: 645.57 },
      { asOf: '2014-06-09', price: 93.70 },
    ], request('AAPL', { effectiveDate: '2014-06-07' }))
    expect(selected).toEqual({ selected: { asOf: '2014-06-09', price: 93.70 }, nextTradingDay: null, quoteLagCalendarDays: 2 })
  })

  it('accepts post-effective daily evidence, split control, and the HORMEL to HRL alias', () => {
    expect(validateMarketInputsBundle(bundle(), requests())).toEqual([])
  })

  it('reports quotes outside the request inventory without crashing', () => {
    const value = bundle()
    value.quotes.push({ ...value.quotes[0], ticker: 'UNKNOWN' })
    value.missingQuotes.push({ ticker: 'UNKNOWN', decisionAt: '2014-06-08' })
    expect(validateMarketInputsBundle(value, requests())).toEqual(expect.arrayContaining([
      'unexpected quote UNKNOWN:2014-06-08', 'unexpected missing quote UNKNOWN:2014-06-08',
    ]))
  })

  it('rejects weekly sampling disguised as daily evidence', () => {
    const value = bundle()
    value.series[0].interval = 'weekly'
    expect(validateMarketInputsBundle(value, requests())).toContain('invalid daily quote lineage AAPL')
  })

  it('rejects a quote before the timestamp-adjusted effective date', () => {
    const value = bundle()
    value.quotes[0].asOf = '2014-06-06'
    value.quotes[0].price = 645.57
    expect(validateMarketInputsBundle(value, requests()).join('\n')).toContain('AAPL:2014-06-08')
  })

  it('rejects a derived price that no longer matches the raw close field', () => {
    const value = bundle()
    value.series[0].rows[0].price = 92.22
    value.series[0].sha256 = hash(value.series[0].rows)
    expect(validateMarketInputsBundle(value, requests())).toContain('daily rows do not match raw c field AAPL')
  })

  it('converts an ADR quote once and retains the spin-off policy', () => {
    const security = { securityPath: 'adr', quoteCurrency: 'USD', financialCurrency: 'USD', adrRatio: 5, spinOffs: [{ distributed: { SPIN: 0.25 }, effectiveAt: '2014-06-09' }] }
    const req = request('TSM', { quoteSecurity: security })
    expect(reconcileDecisionQuoteUnit(req, 50)).toMatchObject({ reconciled: true, price: 10, rawUnit: 'USD/ADR', targetUnit: 'USD/ordinary-share', adrRatio: 5 })
  })

  it('fails closed when ADR scale or quote currency is unresolved', () => {
    const req = request('TSM', { quoteSecurity: { ...ordinarySecurity(), securityPath: 'adr', adrRatio: null } })
    expect(reconcileDecisionQuoteUnit(req, 50)).toMatchObject({ reconciled: false, price: null, reasons: ['V4_RESEARCH_QUOTE_UNIT_UNRECONCILED'] })
  })
})
