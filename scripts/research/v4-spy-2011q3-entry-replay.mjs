import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { publishedValue, policyValue } from '../../src/lib/policy.js'
import { evaluateSignalEligibility } from '../../src/lib/comparisonEligibility.js'
import { v3Forecast } from './build-v4-research-panel.mjs'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const quotes = read('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence-corrected.json')
const facts = JSON.parse(gunzipSync(fs.readFileSync('scripts/research/v4-evidence/spy-500-companyfacts-asof-2011q3.json.gz')))
const secExchange = read('scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json')
const secExchangeByCik = new Map()
for (const row of secExchange.data) { const cik = Number(row[0]); if (!secExchangeByCik.has(cik)) secExchangeByCik.set(cik, new Set()); secExchangeByCik.get(cik).add(String(row[3]).trim().toUpperCase()) }
const priorHistoricalExchange = new Map([[808362, 'NYSE'], [1054374, 'NASDAQ']])
const decisionAt = '2011-11-29'
// Last DGS10 observation before the decision date, matching the earlier SPY replay rule.
const rate = { decisionAt, asOf: '2011-11-28', yieldPct: 1.97, source: 'FRED DGS10', sourceUrl: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2011-11-01&coed=2011-12-15' }
const factsByCik = new Map(facts.issuers.map((row) => [Number(row.cik), row]))
const market = { bundle: { rates: [rate], quotes: quotes.securities.map((row) => ({ cik: Number(row.cik), ticker: row.ticker, decisionAt, price: row.previousCloseUSD, asOf: decisionAt })) }, sha256: null }
const round4 = (x) => x === null || x === undefined ? null : Math.round(x * 10000) / 10000
const rows = []
for (let i = 0; i < quotes.securities.length; i += 1) {
  const q = quotes.securities[i]; const cik = Number(q.cik); const pack = factsByCik.get(cik)
  const currentExchangeSet = secExchangeByCik.get(cik); const exchange = priorHistoricalExchange.get(cik) ?? [...(currentExchangeSet || [])].find((x) => x === 'NYSE' || x === 'NASDAQ') ?? null
  const exchangeSource = priorHistoricalExchange.has(cik) ? 'prior-cross-cohort-identity-replay' : 'sec-company-tickers-exchange-2026-12-18'
  const exchangeAssumedUS = exchange === null
  const exchangeKey = String(exchange || 'NYSE').toUpperCase(); const filingExchange = exchangeKey === 'NYSE' || exchangeKey === 'NASDAQ' ? exchangeKey : 'NYSE'
  const base = { cik, ticker: q.ticker, price: q.previousCloseUSD, exchange, exchangeSource, exchangeAssumedUS, filingExchange, settlementDate: q.settlementDate }
  if (!pack) { rows.push({ ...base, status: 'entry-facts-missing' }); continue }
  if (!exchange) { rows.push({ ...base, status: 'exchange-missing' }); continue }
  let stock, annual, options
  let forecast
  try { forecast = v3Forecast(pack, filingExchange + ':' + q.ticker, q.ticker, decisionAt, market, new Map(), { cik, exchange: filingExchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 } }, null, (_cik, s, a, o) => { stock = s; annual = a; options = o }) }
  catch (error) { rows.push({ ...base, status: 'forecast-failed', error: error.message }); continue }
  if (!stock || !annual) { rows.push({ ...base, status: 'input-missing', v3: { status: forecast.status, value: forecast.value, reasons: forecast.reasons, warnings: forecast.warnings }, v4: null, eligibility: null }); continue }
  const v3Full = policyValue(stock, options)
  const published = publishedValue(options.prepared, options)
  const publishedOk = published.status === 'ok'
  const pointEstimateAllowed = publishedOk && published.inputs?.pointEstimateAllowed === true
  // v3Forecast passes the frozen rate as a scalar to policyValue; attach the same
  // rate's observation date to the top-level comparison fields required by the
  // production signal-eligibility contract. No valuation value is changed.
  const v3Entry = { ...v3Full, value: forecast.value, ratesAsOf: v3Full.ratesAsOf ?? rate.asOf }
  const v4Entry = { ...published, value: published.value, ratesAsOf: published.ratesAsOf ?? rate.asOf }
  const eligibility = pointEstimateAllowed ? evaluateSignalEligibility({ v3Entry, v4Entry, symbol: filingExchange + ':' + q.ticker }) : { eligible: false, reasons: ['V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED'], margins: { v3: null, v4: null } }
  const v3Margin = v3Full.status === 'ok' ? round4(v3Full.marginOfSafety) : null
  const v4Margin = publishedOk ? round4(published.marginOfSafety) : null
  rows.push({ ...base, status: publishedOk ? 'ok' : 'refused',
    v3: { status: forecast.status, value: forecast.value, marginOfSafety: v3Margin, discountRate: v3Full.inputs?.discountRate ?? null, terminalGrowthRate: v3Full.inputs?.terminalGrowthRate ?? null, priceDate: v3Full.priceDate ?? null, asOf: v3Full.asOf ?? null, ratesAsOf: v3Full.ratesAsOf ?? rate.asOf, comparisonStatus: v3Full.comparisonStatus ?? null, reasons: forecast.reasons, warnings: forecast.warnings },
    v4: { status: published.status, value: published.value, marginOfSafety: v4Margin, discountRate: published.inputs?.discountRate ?? null, terminalGrowthRate: published.inputs?.terminalGrowthRate ?? null, comparability: publishedOk ? published.inputs?.comparability ?? null : null, pointEstimateAllowed, priceDate: published.priceDate ?? null, asOf: published.asOf ?? null, ratesAsOf: published.ratesAsOf ?? rate.asOf, comparisonStatus: published.comparisonStatus ?? null, warnings: published.warnings, reasons: published.reasons },
    eligibility: { eligible: eligibility.eligible, reasons: eligibility.reasons, margins: eligibility.margins },
    v44Signal: eligibility.eligible === true,
  })
  if ((i + 1) % 25 === 0) console.log('progress', i + 1)
}
const count = (fn) => rows.filter(fn).length
const exclusionReasons = {}; for (const r of rows) for (const x of (r.eligibility?.reasons || [])) exclusionReasons[x] = (exclusionReasons[x] || 0) + 1
const counts = { quoteMatchedRows: quotes.securities.length, restoredFactsCiks: facts.issuers.length, v3Estimates: count((r) => r.v3?.status === 'ok'), v4Outputs: count((r) => r.v4?.status === 'ok'), v4PointEstimates: count((r) => r.v4?.pointEstimateAllowed === true), v4ComparableBothMarginSignals: count((r) => r.v44Signal === true), v3PositiveSignalsWithPrice: count((r) => r.v3?.status === 'ok' && r.v3.value > r.price), v4PositiveSignalsWithPriceAndPoint: count((r) => r.v4?.status === 'ok' && r.v4.pointEstimateAllowed === true && r.v4.value > r.price), statuses: Object.fromEntries([...new Set(rows.map((r) => r.status))].map((s) => [s, count((r) => r.status === s)])), eligibilityExclusionReasons: Object.fromEntries(Object.entries(exclusionReasons).sort((a, b) => b[1] - a[1])) }
const candidateTickers = rows.filter((r) => r.v44Signal).map((r) => r.ticker)
const out = { schemaVersion: 1, role: 'spy-500-2011q3-v4.4-entry-replay', decisionAt, status: 'spy-500-2011q3-pre-outcome-entry-replay-v4.4', counts, candidateTickers, rate, notes: ['Only the 233 quote-matched, identity-corrected CIKs are represented; 500 common-stock lines total; 261 unmatched identity leads and 6 quote-not-found leads stay in the entry universe.', 'Quotes are 2011-11-30 settlement previousClose; decision date 2011-11-29. Corrected quotes/CIKs are in spy-500-2011q3-quote-evidence-corrected.json; six corrections audited in spy-500-2011q3-identity-corrections.json.', 'Facts filtered filed < 2011-11-29. The two wrong-CIK rows (BKR->BHI 808362 and AVGO->BRCM 1054374) use historical companyfacts, not the current namesakes.', 'DGS10 used is the last observation before the decision: 2011-11-28 1.97%; larger 2011-11-29 value was not used for entry valuation.', 'Exchange fallback: current SEC ticker/exchange snapshot, except the two historical CIKs whose NYSE/NASDAQ exchange follows the prior cross-cohort identity replay. FilingTimes is empty and exchange only routes the symbol.', 'V4.4 eligibility uses evaluateSignalEligibility: both V3 and V4 quote-comparable on same price/date/currency, V4 pointEstimateAllowed true, both exact-decimal margins >=10%. ratesAsOf attached from frozen DGS10 observation because v3Forecast passes rate as a scalar; no valuation value is changed.'], rows }
fs.writeFileSync('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json', JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(counts, null, 2)); console.log('candidates', candidateTickers.length, candidateTickers.join(','))
