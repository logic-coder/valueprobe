// Second quote feed for the snapshot refresh. The primary feed (East Money)
// rate-limits a caller by closing the connection and leaves the quote timestamp
// unset for some listings, which is how a snapshot ends up with a price and no
// trading date. This feed is used only when the primary one cannot return a
// dated quote; the record then carries `quote_source` so the switch is visible.
//
// The row is an unadjusted daily candle: [date, open, close, high, low, volume].
// Only the date and the close are read. Nothing here writes today's date.
import { POLICY_V1 } from '../../src/lib/policy.js'

const TENCENT_SUFFIX = { NASDAQ: 'OQ', NYSE: 'N' }
const INDICATIVE_MAX_AGE_MS = POLICY_V1.price.marginWarningDays * 86400000

// The fallback's daily candle carries no company size, but its sibling `qt`
// row has the same total market cap East Money reports as f116, in units of
// 1e8 USD (qt[45]). The row also exposes price (qt[3]), quote time (qt[30])
// and shares (qt[62]). Require all three to agree with the chosen candle;
// this turns a quote-only fallback into evidence for the share-basis gate.
// Do not use a market cap from another session or from a different security.
function tencentUSMarketCap (listed, symbol, close, date) {
  const qt = listed?.qt?.[symbol]
  if (!Array.isArray(qt)) return NaN
  const cap = Number(qt[45]) * 1e8
  const quotePrice = Number(qt[3])
  const quoteDate = String(qt[30] ?? '').slice(0, 10)
  const shares = Number(qt[62])
  if (!Number.isFinite(cap) || !(cap > 0)) return NaN
  if (quotePrice !== close || quoteDate !== date || !(shares > 0)) return NaN
  // qt[45] is rounded; allow rounding noise, not a different share count.
  if (Math.abs(cap / close - shares) > shares * 1e-4) return NaN
  return cap
}

/** An indicative feed timestamp outside the fresh quote window must fall back to a dated close. */
export function indicativeQuoteDate (seconds, zone, now = Date.now()) {
  const time = Number(seconds) * 1000
  if (!Number.isFinite(time) || time <= 0 || time < now - INDICATIVE_MAX_AGE_MS || time > now + 60000) return null
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date(time))
}

/** The feed's own symbol form, or null for a market whose suffix is unverified. */
export function tencentKlineSymbol (market, code) {
  if (market === 'SHSE') return 'sh' + code
  if (market === 'SZSE') return 'sz' + code
  if (market === 'HKSE') return 'hk' + code
  return TENCENT_SUFFIX[market] ? 'us' + code + '.' + TENCENT_SUFFIX[market] : null
}

/** Shape the feed's response like the primary quote, or throw the reason it cannot be used. */
export function tencentKlineQuote (body, market, code) {
  const symbol = tencentKlineSymbol(market, code)
  if (!symbol) throw new Error('market not on the fallback quote feed')
  // The response is keyed by the symbol that was asked for, so a missing key means
  // the listing is not on this feed rather than a different security's price.
  const listed = body?.data?.[symbol]
  const row = Array.isArray(listed?.day) ? listed.day.at(-1) : null
  if (!Array.isArray(row)) throw new Error('empty fallback quote')
  const [date, , rawClose] = row.map(String)
  const close = Math.round(Number(rawClose) * 100) / 100
  if (!(close > 0)) throw new Error('empty fallback quote')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('quote date missing')
  const us = market in TENCENT_SUFFIX
  const currency = market === 'HKSE' ? 'HK$' : us ? '$' : '¥'
  return {
    price: currency + close,
    currency,
    company: listed.qt?.[symbol]?.[1] || '',
    marketCap: us ? tencentUSMarketCap(listed, symbol, close, date) : NaN,
    asOf: date,
    source: 'tencent-kline',
  }
}
