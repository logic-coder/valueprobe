import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { publishedValue } from '../../src/lib/policy.js'
import { v3Forecast } from './build-v4-research-panel.mjs'

const read = (path) => {
  const bytes = readFileSync(new URL(path, import.meta.url))
  return { sha256: createHash('sha256').update(bytes).digest('hex'), data: JSON.parse(path.endsWith('.gz') ? gunzipSync(bytes) : bytes) }
}
const registration = read('./v4-confirmatory-preregistration-2013-midcap-v4.json')
const covers = read('./v4-evidence/midcap-400-covers-2013.json')
const quotes = read('./v4-evidence/midcap-400-quote-evidence-2013.json')
const facts = read('./v4-evidence/midcap-400-companyfacts-asof-2013-restored.json.gz')
const existing = read('./v4-evidence/midcap-400-entry-replay-2013.json')
const decisionAt = registration.data.universe.decisionAt
assert.equal(quotes.data.decisionAt, decisionAt)
assert.equal(existing.data.decisionAt, decisionAt)
assert.equal(registration.data.status, 'registered-before-v4-scoring')
const listingByCik = new Map(covers.data.securities.map((row) => [row.cik, row]))
const quoteByCik = new Map(quotes.data.securities.map((row) => [row.cik, row]))
const factsByCik = new Map(facts.data.issuers.map((row) => [row.cik, row]))
const registeredByCik = new Map(existing.data.issuers.map((row) => [row.cik, row]))
const market = {
  bundle: {
    rates: [{ ...existing.data.rate, decisionAt }],
    quotes: [...quoteByCik.values()].filter((row) => row.status === 'entry-quote-evidence-ready' && row.ticker && row.wikiEntryCloseUSD > 0)
      .map((row) => ({ cik: row.cik, ticker: row.ticker, decisionAt, price: row.wikiEntryCloseUSD }))
  },
  sha256: null,
}
const rows = covers.data.securities.map((listing) => {
  const cik = listing.cik
  const quote = quoteByCik.get(cik)
  const pack = factsByCik.get(cik)
  const ticker = listing.ticker ?? quote?.ticker ?? null
  const exchange = listing.exchange ?? null
  const price = quote?.status === 'entry-quote-evidence-ready' ? quote.wikiEntryCloseUSD : null
  const base = { cik, ticker, exchange, price, listingStatus: listing.status, quoteStatus: quote?.status ?? null }
  if (listing.status !== 'ordinary-listing-verified') return { ...base, status: 'listing-not-verified' }
  if (!ticker || !exchange) return { ...base, status: 'ticker-or-exchange-missing' }
  if (!pack) return { ...base, status: 'entry-facts-missing' }
  let stock = null
  let annual = null
  let options = null
  let forecast
  try {
    forecast = v3Forecast(pack, `${exchange}:${ticker}`, ticker, decisionAt, market, new Map(),
      { cik, exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 } }, null,
      (_cik, preparedStock, preparedAnnual, policyOptions) => { stock = preparedStock; annual = preparedAnnual; options = policyOptions })
  } catch (error) {
    return { ...base, status: 'forecast-failed', error: error.message }
  }
  if (!stock || !annual) {
    return { ...base, status: 'input-missing', v3: { status: forecast.status, value: forecast.value, reasons: forecast.reasons, warnings: forecast.warnings },
      v4: { status: 'input-missing', value: null, comparability: null, pointEstimateAllowed: false, warnings: [], reasons: forecast.reasons, signal: false } }
  }
  const published = publishedValue(stock, annual, options)
  const publishedOk = published.status === 'ok'
  const pointEstimateAllowed = publishedOk && published.inputs?.pointEstimateAllowed === true
  const v4Signal = pointEstimateAllowed && Number(price) > 0 && published.value > price
  const registeredV3 = registeredByCik.get(cik)?.forecast?.v3 ?? null
  return {
    ...base,
    status: publishedOk ? 'ok' : 'refused',
    v3: { status: forecast.status, value: forecast.value, reasons: forecast.reasons, warnings: forecast.warnings },
    registeredV3,
    v3ReplayMismatch: registeredV3 !== null && (forecast.value ?? null) !== registeredV3,
    v4: { status: published.status, value: published.value, comparability: publishedOk ? published.inputs?.comparability ?? null : null,
      pointEstimateAllowed, warnings: published.warnings, reasons: published.reasons, signal: v4Signal },
  }
})
const count = (predicate) => rows.filter(predicate).length
const counts = {
  registeredRosterSize: registration.data.universe.size,
  entryRows: rows.length,
  listingVerifiedRows: count((row) => row.listingStatus === 'ordinary-listing-verified'),
  v3Estimates: count((row) => row.v3?.status === 'ok'),
  v3PositiveSignalsWithPrice: count((row) => row.v3?.status === 'ok' && Number(row.price) > 0 && row.v3.value > row.price),
  v3ReplayMismatches: count((row) => row.v3ReplayMismatch === true),
  v4Outputs: count((row) => row.status === 'ok'),
  v4PointEstimates: count((row) => row.v4?.pointEstimateAllowed === true),
  v4Comparable: count((row) => row.v4?.comparability === 'comparable'),
  v4Scenario: count((row) => row.v4?.comparability === 'scenario'),
  v4NonComparable: count((row) => row.v4?.comparability === 'non-comparable'),
  v4PositiveSignals: count((row) => row.v4?.signal === true),
  pricePresentRows: count((row) => Number(row.price) > 0),
  scoredIssuers: 0,
}
const report = { schemaVersion: 1, role: 'midcap-400-v4-entry-replay-before-outcome-scoring', decisionAt, status: 'preview-not-a-sealed-score',
  candidate: registration.data.candidate,
  sourceSha256: { registration: registration.sha256, covers: covers.sha256, quotes: quotes.sha256, facts: facts.sha256, existingContinuationReplay: existing.sha256 },
  notes: [
    'Facts were restored from SEC companyfacts snapshots for filing dates before 2013-01-30; the original continuation facts payload is not in the workspace.',
    'V3 baseline values are recomputed with current code on the restored facts; the prior continuation replay used possibly older code. Mismatches are recorded, not hidden.',
    'V4 outcomes and gate score are not computed yet.',
  ],
  counts, rows }
const output = new URL('./v4-evidence/midcap-400-v4-entry-replay-2013.json', import.meta.url)
const content = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(output, 'utf8'), content)
} else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, content)
  renameSync(temporary, output)
}
console.log(JSON.stringify(counts, null, 2))
