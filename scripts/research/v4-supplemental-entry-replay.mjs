import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { reportingCurrencyFromFacts } from '../../src/data/providers/edgar-xbrl.js'
import { v3Forecast } from './build-v4-research-panel.mjs'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { continuationFairValue } from './v4-ten-year-safety-margin.mjs'

const inputSha256 = {}
function read (name, directory = './v4-evidence/') {
  const file = new URL(`${directory}${name}`, import.meta.url)
  const bytes = readFileSync(file)
  inputSha256[name] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}

const midcap = process.argv.includes('--midcap')
const registrationName = 'v4-continuation-preregistration-2013-midcap.json'
const quotesName = midcap ? 'midcap-400-quote-evidence-2013.json' : 'select-sector-supplemental-quote-evidence-2015.json'
const listingsName = midcap ? 'midcap-400-covers-2013.json' : 'select-sector-supplemental-covers-2015.json'
const original = midcap ? read(registrationName, './') : read('select-sector-entry-replay-2015.json')
const quotes = read(quotesName)
const listings = read(listingsName)
const factsName = midcap ? 'midcap-400-companyfacts-asof-2013.json.gz' : 'select-sector-supplemental-companyfacts-asof-2015.json.gz'
const factsFile = new URL(`../../tmp-sec-fsds/${factsName}`, import.meta.url)
const factsBytes = gunzipSync(readFileSync(factsFile))
const facts = JSON.parse(factsBytes)
const factsPayloadSha256 = createHash('sha256').update(factsBytes).digest('hex')
const decisionAt = midcap ? original.universe.decisionAt : original.decisionAt
const rate = midcap ? { ...original.rate, decisionAt } : original.rate
assert.ok([quotes, listings, facts].every((bundle) => bundle.decisionAt === decisionAt))
assert.equal(listings.role, 'entry-exchanges-and-common-share-covers')
assert.equal(quotes.role, `${midcap ? 'midcap' : 'supplemental'}-market-evidence-before-exchange-class-and-claim-verification`)
assert.equal(facts.role, 'entry-company-facts-before-valuation-and-share-unit-audit')
assert.equal(facts.inputSha256[listingsName], inputSha256[listingsName])
assert.equal(listings.inputSha256[quotesName], inputSha256[quotesName])
if (midcap) assert.equal(facts.inputSha256[registrationName], inputSha256[registrationName])
assert.deepEqual(original.candidate, CONTINUATION_CANDIDATE)
assert.ok(rate.publishedAt < decisionAt && rate.decisionAt === decisionAt)

const byCik = (rows) => {
  const indexed = new Map(rows.map((row) => [row.cik, row]))
  assert.equal(indexed.size, rows.length)
  return indexed
}
const listed = byCik(listings.securities)
const packs = byCik(facts.issuers)
const originalIssuers = new Set(read('select-sector-expanded-entry-replay-2015.json').issuers.map(({ cik }) => cik))
if (midcap) {
  for (const { cik } of read('select-sector-supplemental-entry-replay-2015.json').issuers) originalIssuers.add(cik)
}
const market = { bundle: { rates: [rate], quotes: [] }, sha256: midcap ? inputSha256[registrationName] : original.sourceSha256.market }
const filingTimes = new Map()
const candidateId = CONTINUATION_CANDIDATE.id

const issuers = quotes.securities.map(({ cik, ticker, sourceLine, sector, status, wikiEntryCloseUSD }) => {
  assert.ok(!originalIssuers.has(cik), `Original cohort includes ${cik}`)
  const listing = listed.get(cik)
  const row = { cik, ticker: ticker ?? null, sourceLine, sector, entryEvidence: status, exchange: listing?.exchange ?? null,
    price: status === 'entry-quote-evidence-ready' ? wikiEntryCloseUSD : null }
  assert.equal(Boolean(listing), status === 'entry-quote-evidence-ready')
  if (listing?.status !== 'ordinary-listing-verified') return { ...row, modelStatus: listing?.status ?? status }
  assert.equal(ticker, listing.ticker)
  assert.ok(row.price > 0 && listing.filing.filed < decisionAt)
  const pack = packs.get(cik)
  assert.ok(pack)
  const { currency } = reportingCurrencyFromFacts(pack, null, true)
  if (currency !== 'USD') return { ...row, modelStatus: 'statement-currency-unreconciled', reportingCurrency: currency }
  const forecast = v3Forecast(pack, `${listing.exchange}:${ticker}`, ticker, decisionAt, market, filingTimes, {
    cik, exchange: listing.exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 },
  })
  const v3 = forecast.value
  const candidate = continuationFairValue(v3, forecast.kernel)
  assert.ok((v3 === null) === (candidate === null))
  if (candidate !== null) assert.ok(candidate <= v3, `${ticker} candidate exceeded its matched baseline`)
  return { ...row, modelStatus: forecast.status, reasons: forecast.reasons, warnings: forecast.warnings,
    forecast: { v3, [candidateId]: candidate, basis: forecast.baseKind, kernel: forecast.kernel },
    signals: v3 > 0 ? { v3: v3 > row.price, [candidateId]: candidate > row.price } : null }
})
const counts = { issuerLeads: issuers.length, listingVerified: listings.counts['ordinary-listing-verified'],
  forecastsReplayed: issuers.filter(({ forecast }) => forecast).length,
  priceComparableEstimates: issuers.filter(({ signals }) => signals).length,
  v3Positive: issuers.filter(({ signals }) => signals?.v3).length,
  candidatePositive: issuers.filter(({ signals }) => signals?.[candidateId]).length,
  signalRemoved: issuers.filter(({ signals }) => signals?.v3 && !signals[candidateId]).length,
  scoredIssuers: 0 }
const report = { schemaVersion: 1, role: `${midcap ? 'midcap' : 'supplemental'}-entry-replay-before-successor-and-cash-outcome-verification`,
  decisionAt, baseline: 'v3', candidate: CONTINUATION_CANDIDATE, rate, inputSha256, factsPayloadSha256, counts, issuers }
const outputName = midcap ? 'midcap-400-entry-replay-2013.json' : 'select-sector-supplemental-entry-replay-2015.json'
const output = new URL(`./v4-evidence/${outputName}`, import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify(counts, null, 2))
