import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { publishedValue } from '../../src/lib/policy.js'
import { v3Forecast } from './build-v4-research-panel.mjs'
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const quotes = read('./v4-evidence/midcap-400-quote-evidence-2015.json')
const facts = JSON.parse(gunzipSync(readFileSync(new URL('./v4-evidence/midcap-400-companyfacts-asof-2015.json.gz', import.meta.url))))
const covers = read('./v4-evidence/midcap-400-covers-2013.json')
const secExchange = read('./v4-evidence/sec-company-tickers-exchange-2026-12-18.json')
const secExchangeByCik = new Map(secExchange.data.map((row) => [Number(row[0]), row[3]]))
const decisionAt = '2016-01-25'
const rate = { decisionAt, asOf: '2016-01-22', yieldPct: 2.07, source: 'FRED DGS10', sourceUrl: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2016-01-01&coed=2016-02-05' }
const factsByCik = new Map(facts.issuers.map((row) => [Number(row.cik), row]))
const coverByCik = new Map((covers.securities ?? []).map((row) => [Number(row.cik), row]))
const market = { bundle: { rates: [rate], quotes: quotes.securities.map((row) => ({ cik: Number(row.cik), ticker: row.ticker, decisionAt, price: row.previousCloseUSD })) }, sha256: null }
const rows = []
for (const q of quotes.securities) {
  const cik = Number(q.cik); const pack = factsByCik.get(cik); const cover = coverByCik.get(cik)
  const exchange = cover?.exchange ?? cover?.exchanges?.[0] ?? secExchangeByCik.get(cik) ?? 'US' // fallback symbol prefix only; filingTimes is empty
  const exchangeAssumedUS = !cover?.exchange && !cover?.exchanges?.[0] && !secExchangeByCik.get(cik)
  const exchangeKey = String(exchange).toUpperCase()
  const filingExchange = exchangeKey === 'NYSE' || exchangeKey === 'NASDAQ' ? exchangeKey : 'NYSE'
  const base = { cik, ticker: q.ticker, price: q.previousCloseUSD, exchange, exchangeAssumedUS, filingExchange, settlementDate: q.settlementDate }
  if (!pack) { rows.push({ ...base, status: 'entry-facts-missing' }); continue }
  if (!exchange) { rows.push({ ...base, status: 'exchange-missing' }); continue }
  let stock, annual, options, forecast
  try {
    forecast = v3Forecast(pack, `${filingExchange}:${q.ticker}`, q.ticker, decisionAt, market, new Map(), { cik, exchange: filingExchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 } }, null, (_cik, s, a, o) => { stock = s; annual = a; options = o })
  } catch (error) { rows.push({ ...base, status: 'forecast-failed', error: error.message }); continue }
  if (!stock || !annual) { rows.push({ ...base, status: 'input-missing', v3: { status: forecast.status, value: forecast.value, reasons: forecast.reasons, warnings: forecast.warnings } }); continue }
  const published = publishedValue(options.prepared, options)
  const publishedOk = published.status === 'ok'
  const pointEstimateAllowed = publishedOk && published.inputs?.pointEstimateAllowed === true
  rows.push({ ...base, status: publishedOk ? 'ok' : 'refused', v3: { status: forecast.status, value: forecast.value, reasons: forecast.reasons, warnings: forecast.warnings }, v4: { status: published.status, value: published.value, comparability: publishedOk ? published.inputs?.comparability ?? null : null, pointEstimateAllowed, warnings: published.warnings, reasons: published.reasons, signal: pointEstimateAllowed && q.previousCloseUSD > 0 && published.value > q.previousCloseUSD } })
}
const count = (fn) => rows.filter(fn).length
const counts = { quoteMatchedRows: quotes.securities.length, restoredFactsCiks: facts.issuers.length, v3Estimates: count((r) => r.v3?.status === 'ok'), v4Outputs: count((r) => r.v4?.status === 'ok'), v4PointEstimates: count((r) => r.v4?.pointEstimateAllowed === true), v4PositiveSignals: count((r) => r.v4?.signal === true), v3PositiveSignalsWithPrice: count((r) => r.v3?.status === 'ok' && r.v3.value > r.price), statuses: Object.fromEntries([...new Set(rows.map((r) => r.status))].map((s) => [s, count((r) => r.status === s)])) }
const out = { schemaVersion: 1, role: 'midcap-400-2015-entry-replay-partial', decisionAt, status: 'entry-replay-pre-outcome-quote-coverage-235-of-400', counts, rate, notes: ['Only the 225 quote-matched CIKs are represented; 175 of 400 have no settlement quote yet.', 'Quotes are 2016-01-26 settlement previousClose; decision date 2016-01-25.', 'Facts are filed < 2016-01-25; no 2015 outcomes have been read.', 'DGS10 used is the last observation before the decision (2016-01-22, 2.69%); 2016-01-25 closed at 2.72%.', 'Exchange is 2013 covers if present, otherwise the current SEC company_tickers_exchange map, otherwise symbol prefix US; it is used only for symbol routing and filingTimes is empty.'], rows }
const outUrl = new URL('./v4-evidence/midcap-400-v4-entry-replay-2015-partial.json', import.meta.url)
writeFileSync(outUrl, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(counts, null, 2))
