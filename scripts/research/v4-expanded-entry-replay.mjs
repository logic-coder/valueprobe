import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { v3Forecast } from './build-v4-research-panel.mjs'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { continuationFairValue } from './v4-ten-year-safety-margin.mjs'

const inputSha256 = {}
const read = (name) => {
  const bytes = readFileSync(new URL(`./v4-evidence/${name}`, import.meta.url))
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(name.endsWith('.gz') ? gunzipSync(bytes) : bytes)
}
const entry = read('select-sector-entry-replay-2015.json')
const settlement = read('select-sector-settlement-identity-audit-2015.json')
const listings = read('select-sector-exchange-cover-evidence-2015.json')
const initialQuotes = read('select-sector-historical-quote-audit-2015.json')
const facts = read('select-sector-companyfacts-asof-2015.json.gz')
const { decisionAt } = entry
assert.equal(settlement.role, 'security-identity-and-price-evidence-before-valuation-and-cash-scoring')
assert.equal(listings.role, 'entry-exchanges-and-common-share-covers')
assert.ok([settlement, listings, initialQuotes, facts].every((row) => row.decisionAt === decisionAt))
assert.equal(listings.inputSha256['select-sector-settlement-identity-audit-2015.json'], inputSha256['select-sector-settlement-identity-audit-2015.json'])
assert.equal(initialQuotes.inputSha256['select-sector-entry-replay-2015.json'], inputSha256['select-sector-entry-replay-2015.json'])
assert.equal(inputSha256['select-sector-companyfacts-asof-2015.json.gz'], entry.sourceSha256.facts)
assert.deepEqual(entry.candidate, CONTINUATION_CANDIDATE)

const byCik = (rows) => {
  const map = new Map(rows.map((row) => [row.cik, row]))
  assert.equal(map.size, rows.length)
  return map
}
const known = byCik(entry.securities)
const listed = byCik(listings.securities)
const oldQuotes = byCik(initialQuotes.securities)
const rawFacts = byCik(facts.issuers)
const market = { bundle: { rates: [entry.rate], quotes: [] }, sha256: entry.sourceSha256.market }
const filingTimes = new Map()

const issuers = settlement.securities.map((security) => {
  const { cik } = security
  const previous = known.get(cik)
  const cover = listed.get(cik)
  const originalQuote = oldQuotes.get(cik)
  const ticker = previous?.ticker ?? security.ticker ?? null
  const exchange = previous?.exchange ?? cover?.exchange ?? null
  const info = { cik, ticker, exchange, compilationStatus: security.status,
    listingSource: previous?.securitySource ?? cover?.filing?.source ?? null, quoteProof: null, price: null }
  if (security.independenceExclusion) return { ...info, modelStatus: 'related-to-prior-issuer', independenceExclusion: security.independenceExclusion }
  assert.ok(!cover?.exchange || !previous || cover.exchange === previous.exchange)
  if (!ticker || !exchange || (previous ? previous.shareClass !== 'ordinary-common' : cover?.status !== 'ordinary-listing-verified')) {
    return { ...info, modelStatus: 'historical-listing-or-share-class-pending' }
  }
  const settlementPrice = security.withTwoSourceEntryClose && security.status === 'fund-share-price-match' && security.ticker === ticker
    ? security.wikiEntryBar.close : null
  if (originalQuote?.reconciledQuote && settlementPrice) assert.equal(originalQuote.reconciledQuote, settlementPrice)
  info.price = originalQuote?.reconciledQuote ?? settlementPrice
  info.quoteProof = originalQuote?.reconciledQuote ? 'original-security-quote-audit' : settlementPrice ? 'fund-and-ownership-identity-plus-two-market-closes' : null

  const forecast = v3Forecast(rawFacts.get(cik), `${exchange}:${ticker}`, ticker, decisionAt, market, filingTimes, {
    cik, exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 },
  })
  const value = forecast.value
  const candidate = continuationFairValue(value, forecast.kernel)
  if (previous?.v3) {
    assert.equal(forecast.status, previous.v3.status)
    assert.equal(value, previous.v3.value)
    assert.equal(candidate, previous[CONTINUATION_CANDIDATE.id])
  }
  assert.ok((value === null) === (candidate === null))
  const comparable = value > 0 && info.price > 0
  return { ...info, modelStatus: forecast.status, reasons: forecast.reasons, warnings: forecast.warnings,
    forecast: { v3: value, [CONTINUATION_CANDIDATE.id]: candidate, basis: forecast.baseKind, kernel: forecast.kernel },
    signals: comparable ? { v3: value > info.price, [CONTINUATION_CANDIDATE.id]: candidate > info.price } : null }
})
const counts = {
  registeredIssuerLeads: issuers.length,
  priorEconomicSuccessorExclusions: issuers.filter(({ independenceExclusion }) => independenceExclusion).length,
  ordinaryListingReplayed: issuers.filter(({ forecast }) => forecast).length,
  estimates: issuers.filter(({ forecast }) => forecast?.v3 > 0).length,
  priceComparableEstimates: issuers.filter(({ signals }) => signals).length,
  v3Positive: issuers.filter(({ signals }) => signals?.v3).length,
  candidatePositive: issuers.filter(({ signals }) => signals?.[CONTINUATION_CANDIDATE.id]).length,
  scoredIssuers: 0,
}
const report = { schemaVersion: 1, role: 'expanded-entry-value-replay-before-cash-outcome-scoring', decisionAt,
  baseline: 'v3', candidate: CONTINUATION_CANDIDATE, inputSha256, counts, issuers }
const output = new URL('./v4-evidence/select-sector-expanded-entry-replay-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify(counts, null, 2))
