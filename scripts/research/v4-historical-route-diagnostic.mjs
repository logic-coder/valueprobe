import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { v3Forecast } from './build-v4-research-panel.mjs'
import { continuationFairValue } from './v4-ten-year-safety-margin.mjs'

const hashes = {}
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
function read (relative, unzip = false) {
  const raw = readFileSync(new URL(relative, import.meta.url))
  const bytes = unzip ? gunzipSync(raw) : raw
  hashes[relative.split('/').at(-1)] = hash(bytes)
  return { record: JSON.parse(bytes), rawHash: hash(raw) }
}
const evidence = read('./v4-evidence/historical-residual-entry-sic-2013-2015.json').record
assert.equal(evidence.role, 'pre-entry-sic-of-residual-model-issuers')
const sicByCik = new Map(evidence.rows.map((row) => [row.cik, row]))
assert.equal(sicByCik.size, evidence.rows.length)
const originalRate = read('./v4-evidence/select-sector-entry-replay-2015.json').record.rate
const cohorts = [
  ['select-sector-expanded-entry-replay-2015.json', './v4-evidence/select-sector-companyfacts-asof-2015.json.gz'],
  ['select-sector-supplemental-entry-replay-2015.json', '../../tmp-sec-fsds/select-sector-supplemental-companyfacts-asof-2015.json.gz'],
  ['midcap-400-entry-replay-2013.json', '../../tmp-sec-fsds/midcap-400-companyfacts-asof-2013.json.gz'],
]
const sample = cohorts.flatMap(([file, factsFile], index) => {
  const { record: entry } = read(`./v4-evidence/${file}`)
  const { record: facts, rawHash } = read(factsFile, true)
  const factsName = factsFile.split('/').at(-1)
  assert.equal(hashes[file], evidence.inputSha256[file])
  if (index === 0) assert.equal(rawHash, entry.inputSha256[factsName])
  else assert.equal(hashes[factsName], entry.factsPayloadSha256)
  const { decisionAt } = entry
  assert.equal(facts.decisionAt, decisionAt)
  const issuerFacts = new Map(facts.issuers.map((row) => [row.cik, row]))
  const rate = { ...(entry.rate ?? originalRate), decisionAt }
  const market = { bundle: { quotes: [], rates: [rate] }, sha256: hashes[file] }
  return entry.issuers.filter(({ signals, forecast }) => signals && forecast.kernel.model === 'residual').map((row) => {
    const sic = sicByCik.get(row.cik)
    assert.equal(sic.ticker, row.ticker)
    assert.equal(sic.decisionAt, decisionAt)
    const identity = { cik: row.cik, exchange: row.exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 } }
    const args = [issuerFacts.get(row.cik), `${row.exchange}:${row.ticker}`, row.ticker, decisionAt, market, new Map(), identity]
    const baseline = v3Forecast(...args, {})
    assert.equal(baseline.model, row.forecast.kernel.model)
    assert.equal(baseline.value, row.forecast.v3)
    const alternative = v3Forecast(...args, { corroboratedOperatingSic: sic.sic })
    const routeChanged = baseline.model !== alternative.model
    if (routeChanged) {
      assert.equal(baseline.classification, 'columns')
      assert.equal(alternative.classification, 'historical-sic')
      assert.equal(alternative.model, 'owner')
    } else assert.equal(alternative.value, baseline.value)
    const continuationCapped = continuationFairValue(alternative.value, alternative.kernel)
    return { ...sic, priceUSD: row.price, routeChanged,
      baseline: { model: baseline.model, classification: baseline.classification, value: baseline.value, positive: row.signals.v3 },
      alternative: { model: alternative.model, classification: alternative.classification, value: alternative.value,
        positive: alternative.value === null ? null : alternative.value > row.price,
        continuationCapped, status: alternative.status, reasons: alternative.reasons, warnings: alternative.warnings } }
  })
})
assert.equal(sample.length, evidence.rows.length)
const changed = sample.filter(({ routeChanged }) => routeChanged)
const report = { schemaVersion: 1, role: 'historical-cash-model-route-diagnostic-not-a-published-policy', scoredIssuers: 0,
  inputSha256: hashes, summary: { audited: sample.length, sicKnown: sample.filter(({ sic }) => sic !== null).length,
    routeChanged: changed.length, valuationRetained: changed.filter(({ alternative }) => alternative.value !== null).length,
    valuationWithheld: changed.filter(({ alternative }) => alternative.value === null).length,
    positiveBefore: changed.filter(({ baseline }) => baseline.positive).length,
    positiveAfter: changed.filter(({ alternative }) => alternative.positive).length }, sample }
const output = new URL('./v4-evidence/historical-route-diagnostic-2013-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ summary: report.summary, changed: changed.map(({ ticker, sic, priceUSD, baseline, alternative }) => ({
  ticker, sic, priceUSD, before: baseline.value, after: alternative.value, capped: alternative.continuationCapped,
})) }, null, 2))
