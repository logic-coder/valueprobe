import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { parseDailySource, selectPriorDailyClose, validateMarketInputsBundle } from '../../scripts/research/fetch-v4-decision-market-inputs.mjs'

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

function raw (date, price) {
  return { d: date, o: price, h: price + 1, l: price - 1, c: price, v: 1000, a: price * 1000 }
}

function series (ticker, quoteSymbol, rawRows, windowStart = '2014-06-01', windowEnd = '2014-06-30') {
  const rows = rawRows.map((row) => ({ asOf: row.d, price: row.c }))
  return {
    ticker, quoteSymbol, exchange: ticker === 'HORMEL' ? 'NYSE' : 'NASDAQ', source: 'sina-usstock-daily',
    sourceUrl: `https://stock.finance.sina.com.cn/usstock/api/jsonp.php/var/US_MinKService.getDailyK/US_MinKService.getDailyK?symbol=${quoteSymbol}`,
    rawCloseField: 'c', interval: 'daily', adjustment: 'none', windowStart, windowEnd,
    sourcePayloadSha256: 'payload', sourcePayloadBytes: 100, rawRowsSha256: hash(rawRows), rawRows, rows, sha256: hash(rows),
  }
}

function bundle () {
  const apple = series('AAPL', 'AAPL', [raw('2014-06-06', 645.57), raw('2014-06-09', 93.70)])
  const hormel = series('HORMEL', 'HRL', [raw('2014-06-06', 49.27), raw('2014-06-09', 49.57)])
  const quote = (source, decisionAt = '2014-06-08') => {
    const selected = selectPriorDailyClose(source.rows, decisionAt)
    return {
      ticker: source.ticker, quoteSymbol: source.quoteSymbol, decisionAt, asOf: selected.prior.asOf, price: selected.prior.price,
      nextTradingDay: selected.nextTradingDay, currency: 'USD', adjustment: 'none', interval: 'daily', source: 'sina-usstock-daily',
      sourceUrl: source.sourceUrl, seriesSha256: source.sha256, method: 'unadjusted-daily-close-on-or-before-decision',
      priorCalendarDays: selected.priorCalendarDays,
    }
  }
  return {
    schemaVersion: 3, quoteInterval: 'daily',
    splitControl: { ticker: 'AAPL', splitDate: '2014-06-09', before: 645.57, after: 93.70 },
    series: [apple, hormel], quotes: [quote(apple), quote(hormel)], missingQuotes: [],
    rateSeries: [{ asOf: '2014-06-06', yieldPct: 2.60 }],
    rates: [{ decisionAt: '2014-06-08', asOf: '2014-06-06', yieldPct: 2.60 }],
  }
}

const requests = [
  { ticker: 'AAPL', exchange: 'NASDAQ', decisionAt: '2014-06-08' },
  { ticker: 'HORMEL', exchange: 'NYSE', decisionAt: '2014-06-08' },
]

describe('verified unadjusted daily market inputs', () => {
  it('parses the raw Sina close field without adjustment transforms', () => {
    const body = `/* script */ var([{"d":"2014-06-06","o":"645.57","h":"646.57","l":"644.57","c":"645.57","v":"1000","a":"645570"}])`
    expect(parseDailySource(body)).toEqual([raw('2014-06-06', 645.57)])
    expect(parseDailySource('var(null)')).toEqual([])
  })

  it('selects the actual prior trading day on a weekend and records the next session', () => {
    const selected = selectPriorDailyClose([
      { asOf: '2014-06-06', price: 645.57 },
      { asOf: '2014-06-09', price: 93.70 },
    ], '2014-06-08')
    expect(selected).toEqual({ prior: { asOf: '2014-06-06', price: 645.57 }, nextTradingDay: '2014-06-09', priorCalendarDays: 2 })
  })

  it('accepts raw daily evidence, split control, and the documented HORMEL to HRL alias', () => {
    expect(validateMarketInputsBundle(bundle(), requests)).toEqual([])
  })

  it('rejects weekly sampling disguised as daily evidence', () => {
    const value = bundle()
    value.series[0].interval = 'weekly'
    expect(validateMarketInputsBundle(value, requests)).toContain('invalid daily quote lineage AAPL')
  })

  it('rejects a quote that skips the actual prior trading day', () => {
    const value = bundle()
    value.quotes[0].asOf = '2014-06-09'
    value.quotes[0].price = 93.70
    expect(validateMarketInputsBundle(value, requests)).toContain('quote is not the latest verified trading-day close AAPL:2014-06-08')
  })

  it('rejects a derived price that no longer matches the raw close field', () => {
    const value = bundle()
    value.series[0].rows[0].price = 92.22
    value.series[0].sha256 = hash(value.series[0].rows)
    expect(validateMarketInputsBundle(value, requests)).toContain('daily rows do not match raw c field AAPL')
  })
})
