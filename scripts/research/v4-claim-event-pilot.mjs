import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { traceEntryClaim } from './v4-entry-claim-events.mjs'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'

const inputSha256 = {}
function read (relative) {
  const bytes = readFileSync(new URL(relative, import.meta.url))
  inputSha256[relative.split('/').at(-1)] = createHash('sha256').update(bytes).digest('hex')
  return JSON.parse(bytes)
}

const registration = read('./v4-continuation-preregistration-2015.json')
const evidence = read('./v4-evidence/select-sector-reviewed-action-terms-2015.json')
const entryReports = [read('./v4-evidence/select-sector-expanded-entry-replay-2015.json'),
  read('./v4-evidence/select-sector-supplemental-entry-replay-2015.json')]
const { decisionAt } = registration.universe
const anniversary = String(Number(decisionAt.slice(0, 4)) + registration.outcome.minimumElapsedYears) + decisionAt.slice(4)
assert.equal(evidence.role, 'reviewed-ordinary-share-transaction-terms')
assert.equal(evidence.decisionAt, decisionAt)
assert.equal(registration.panelSealed, false)
assert.deepEqual(registration.candidate, CONTINUATION_CANDIDATE)
for (const entry of entryReports) {
  assert.equal(entry.decisionAt, decisionAt)
  assert.deepEqual(entry.candidate, CONTINUATION_CANDIDATE)
}
const forecasts = entryReports.flatMap(({ issuers }) => issuers)
const byCik = new Map(forecasts.map((issuer) => [issuer.cik, issuer]))
assert.equal(byCik.size, forecasts.length)
assert.equal(new Set(evidence.cases.map(({ cik }) => cik)).size, evidence.cases.length)
const prior = new Set(registration.independence.priorIssuerCiks)

const cases = evidence.cases.map(({ cik, ticker, events }) => {
  const { price, forecast, signals, ticker: historicalTicker } = byCik.get(cik)
  assert.equal(ticker, historicalTicker)
  assert.ok(price > 0 && signals.v3 && !signals[CONTINUATION_CANDIDATE.id])
  const discountRatePct = forecast.kernel.discountRatePct
  const throughReviewed = [anniversary, ...events.map((event) => event.cashAt ?? event.effectiveAt)].sort().at(-1)
  const trace = (through) => traceEntryClaim({ cik, entryAt: decisionAt, through, discountRatePct, events }).map((path) => ({
    ...path, cashEntitlementsCoverQuote: path.cashEntitlementsPresentValueUSD >= price,
  }))
  const successors = new Map(events.flatMap((event) => event.terms.flatMap((term) => term.successors.map((successor) => [successor.cik, successor.ticker]))))
  const overlappingSuccessors = [...successors].filter(([cik]) => byCik.has(cik) || prior.has(cik)).map(([cik, ticker]) => ({
    cik, ticker, presentIn2015EntryReports: byCik.has(cik), priorResearchIssuer: prior.has(cik),
  }))
  return { cik, ticker, price, v3Value: forecast.v3, candidateValue: forecast[CONTINUATION_CANDIDATE.id],
    discountRatePct, overlappingSuccessors, atAnniversary: trace(anniversary),
    afterLaterReviewedEvent: throughReviewed === anniversary ? null : { through: throughReviewed, paths: trace(throughReviewed) } }
})

const report = { schemaVersion: 1, role: 'selected-shareholder-transaction-paths-separate-from-operating-cash-scoring',
  decisionAt, anniversary, inputSha256, scoredIssuers: 0, cases }
const output = new URL('./v4-evidence/select-sector-claim-event-pilot-2015.json', import.meta.url)
const body = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8'), body)
else {
  const temporary = new URL(`${output.href}.tmp`, output)
  writeFileSync(temporary, body)
  renameSync(temporary, output)
}
console.log(JSON.stringify(cases.map(({ ticker, price, overlappingSuccessors, atAnniversary, afterLaterReviewedEvent }) => ({
  ticker, price, overlappingSuccessors, cashEntitlementsPresentValueUSD: atAnniversary.map((row) => row.cashEntitlementsPresentValueUSD),
  laterCashUSD: afterLaterReviewedEvent?.paths.map((row) => row.cashEntitlementsPresentValueUSD) ?? null,
})), null, 2))
