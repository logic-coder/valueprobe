import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { policyDiscountRate } from '../../src/lib/policy.js'
import { v3Forecast } from './build-v4-research-panel.mjs'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { continuationFairValue } from './v4-ten-year-safety-margin.mjs'

const read = (path) => {
  const bytes = readFileSync(new URL(path, import.meta.url))
  return {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    data: JSON.parse(path.endsWith('.gz') ? gunzipSync(bytes) : bytes),
  }
}
const registration = read('./v4-continuation-preregistration-2015.json')
const source = read('./v4-evidence/select-sector-companyfacts-asof-2015.json.gz')
const lineage = read('./v4-evidence/select-sector-security-lineage-2015.json')
const covers = read('./v4-evidence/select-sector-share-cover-2015.json')
const marketEvidence = read('./v4-evidence/decision-market-inputs.json')
const { decisionAt } = registration.data.universe
assert.deepEqual(registration.data.candidate, CONTINUATION_CANDIDATE)
assert.equal(source.data.role, 'entry-company-facts-before-valuation-and-share-unit-audit')
assert.equal(source.data.decisionAt, decisionAt)
assert.equal(lineage.data.decisionAt, decisionAt)
assert.equal(covers.data.decisionAt, decisionAt)
assert.equal(covers.data.role, 'historical-share-counts-reviewed-against-filing-cover')
assert.equal(source.data.inputSha256['v4-continuation-preregistration-2015.json'], registration.sha256)
const publishedRate = { asOf: '2015-02-27', yieldPct: 2, publishedAt: '2015-03-02',
  source: 'Federal Reserve H.15', sourceUrl: 'https://www.federalreserve.gov/releases/h15/20150302/' }
assert.ok(publishedRate.asOf < publishedRate.publishedAt && publishedRate.publishedAt < decisionAt)
assert.equal(marketEvidence.data.rateSeries.find(({ asOf }) => asOf === publishedRate.asOf)?.yieldPct, publishedRate.yieldPct)
const legacyRate = marketEvidence.data.rateSeries.find(({ asOf }) => asOf === decisionAt)
assert.ok(legacyRate && Number.isFinite(legacyRate.yieldPct))
const market = { bundle: { rates: [{ ...publishedRate, decisionAt }], quotes: [] }, sha256: marketEvidence.sha256 }
const byIssuer = new Map(source.data.issuers.map((issuer) => [issuer.cik, issuer]))
assert.equal(byIssuer.size, source.data.issuers.length)
const coversByCik = new Map(covers.data.securities.map((row) => [row.cik, row]))
assert.equal(coversByCik.size, lineage.data.securities.length)
assert.equal(coversByCik.size, covers.data.securities.length)

const shareAudit = (identity, issuer) => {
  const cover = coversByCik.get(identity.cik)
  assert.equal(cover.ticker, identity.ticker)
  assert.equal(cover.shareClass, identity.shareClass)
  assert.ok(Number.isSafeInteger(cover.shares) && cover.shares > 0)
  assert.equal(new URL(cover.source).hostname, 'www.sec.gov')
  assert.ok(new URL(cover.source).pathname.startsWith(`/Archives/edgar/data/${identity.cik}/${cover.accession.replaceAll('-', '')}/`))
  const facts = issuer?.facts.dei?.EntityCommonStockSharesOutstanding?.units.shares ?? []
  const latestEnd = facts.map(({ end }) => end).sort().at(-1)
  const latest = facts.filter(({ end }) => end === latestEnd)
    .map(({ val, end, accn, filed }) => ({ shares: val, asOf: end, accession: accn, filed }))
  assert.ok(latest.every(({ shares, asOf, filed }) => Number.isSafeInteger(shares) && shares > 0 && asOf <= filed && filed < decisionAt))
  assert.ok(cover.asOf < decisionAt)
  const matches = latest.length > 0 && latest.every(({ shares, asOf, accession }) =>
    shares === cover.shares && asOf === cover.asOf && accession === cover.accession)
  return { status: matches ? 'cover-matched' : latest.length ? 'cover-conflict' : 'structured-count-missing', cover, latestStructuredFacts: latest }
}

const replay = (issuer, { cik, ticker, exchange }) => {
  assert.equal(Number(issuer.cik), cik)
  return v3Forecast(issuer, `${exchange}:${ticker}`, ticker, decisionAt, market, new Map(), {
    cik, exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 },
  })
}
const summary = ({ status, value, growth, baseKind, baseMethod, reasons, warnings, kernel, discountRate }) => ({
  status, value, growth, baseKind, baseMethod, reasons, warnings, kernel, discountRate,
})
const anchors = [{ cik: 320193, ticker: 'AAPL', exchange: 'NASDAQ' }, { cik: 66740, ticker: 'MMM', exchange: 'NYSE' }]
const controls = anchors.map((anchor) => {
  const evidence = source.data.controls.find(({ cik }) => cik === anchor.cik)
  const officialAnchor = read(`./v4-source-facts/${anchor.cik}.json.gz`)
  assert.equal(officialAnchor.sha256, evidence.sourceSha256)
  const expected = summary(replay(officialAnchor.data, anchor))
  const actual = summary(replay(byIssuer.get(anchor.cik), anchor))
  assert.deepEqual(actual, expected, `Mirror and original Company Facts differ on the ${anchor.ticker} replay control`)
  return { ...evidence, ticker: anchor.ticker, replayStatus: expected.status, replayValue: expected.value, replayReasons: expected.reasons }
})
assert.ok(controls.some(({ replayValue }) => replayValue > 0))

const securities = lineage.data.securities.map((identity) => {
  const { cik, ticker, exchange, shareClass } = identity
  const issuer = byIssuer.get(cik)
  const row = { cik, ticker, exchange, shareClass, securitySource: identity.filing, entryShareAudit: shareAudit(identity, issuer) }
  if (shareClass !== 'ordinary-common') return { ...row, status: 'share-class-bridge-required' }
  if (!issuer?.counts?.reconciledFacts) return { ...row, status: 'pre-entry-facts-missing' }
  const forecast = replay(issuer, identity)
  const candidate = continuationFairValue(forecast.value, forecast.kernel)
  assert.equal(forecast.price, null)
  assert.equal(forecast.marginOfSafety, null)
  assert.ok(candidate === forecast.value || candidate > 0 && candidate < forecast.value)
  return { ...row, status: forecast.status, filingCount: issuer.counts.matchedFilings,
    v3: summary(forecast), [CONTINUATION_CANDIDATE.id]: candidate }
})
const counts = {
  historicalSecurities: securities.length,
  v3Values: securities.filter(({ status }) => status === 'ok').length,
  candidateValues: securities.filter((row) => row[CONTINUATION_CANDIDATE.id] > 0).length,
  continuationChanged: securities.filter((row) => row.v3 && row.v3.value !== row[CONTINUATION_CANDIDATE.id]).length,
  shortHistoryValues: securities.filter((row) => row.status === 'ok' && row.v3.warnings.includes('SHORT_HISTORY')).length,
  shareCoversMatched: securities.filter((row) => row.entryShareAudit.status === 'cover-matched').length,
  shareCoverConflicts: securities.filter((row) => row.entryShareAudit.status === 'cover-conflict').length,
  scoredIssuers: 0,
}
const report = {
  schemaVersion: 1, role: 'entry-value-replay-before-quote-share-and-outcome-reconciliation', decisionAt,
  candidate: CONTINUATION_CANDIDATE, rate: { ...market.bundle.rates[0], discountRatePct: policyDiscountRate(publishedRate.yieldPct),
    sameDayObservationForComparison: { ...legacyRate, discountRatePct: policyDiscountRate(legacyRate.yieldPct) } },
  sourceSha256: { facts: source.sha256, historicalSecurity: lineage.sha256, shareCovers: covers.sha256, market: marketEvidence.sha256 },
  controls, counts, securities,
}
const output = new URL('./v4-evidence/select-sector-entry-replay-2015.json', import.meta.url)
const content = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(output, 'utf8'), content)
} else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, content)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ counts, controls }, null, 2))
