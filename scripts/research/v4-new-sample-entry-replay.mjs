import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { v3Forecast } from './build-v4-research-panel.mjs'
import { publishedValue } from '../../src/lib/policy.js'

const read = (path) => {
  const bytes = readFileSync(new URL(path, import.meta.url))
  return { sha256: createHash('sha256').update(bytes).digest('hex'), data: JSON.parse(path.endsWith('.gz') ? gunzipSync(bytes) : bytes) }
}
const registration = read('./v4-release-new-sample-preregistration.json')
const expanded = read('./v4-evidence/select-sector-expanded-entry-replay-2015.json')
const facts = read('./v4-evidence/select-sector-companyfacts-asof-2015.json.gz')
const entryRate = read('./v4-evidence/select-sector-entry-replay-2015.json')
const outcomeCash = read('./v4-evidence/select-sector-ownership-cash-evidence-2015.json')
assert.equal(registration.data.universe.decisionAt, expanded.data.decisionAt)
assert.equal(registration.data.universe.decisionAt, outcomeCash.data.decisionAt)
assert.equal(registration.data.candidate.policyVersion, 'v4-shadow-12')
assert.equal(registration.data.status, 'registered-before-scoring')
assert.equal(registration.data.scored, false)
const byCik = new Map(facts.data.issuers.map((issuer) => [issuer.cik, issuer]))
const outcomeByCik = new Map(outcomeCash.data.issuers.map((issuer) => [issuer.cik, issuer]))
const market = { bundle: { rates: [entryRate.data.rate], quotes: [] }, sha256: entryRate.data.sourceSha256?.market ?? null }
const rows = expanded.data.issuers.map((row) => {
  const issuer = byCik.get(row.cik)
  const base = { cik: row.cik, ticker: row.ticker, exchange: row.exchange, price: row.price ?? null,
    quoteProof: row.quoteProof ?? null, settlementStatus: row.compilationStatus ?? null, expandedModelStatus: row.modelStatus ?? null }
  if (!issuer) return { ...base, status: 'facts-missing' }
  let stock = null
  let annual = null
  let options = null
  let forecast
  try {
    forecast = v3Forecast(issuer, `${row.exchange}:${row.ticker}`, row.ticker, expanded.data.decisionAt, market, new Map(),
      { cik: row.cik, exchange: row.exchange, security: { securityClass: 'common-stock', securityPath: 'ordinary-common', adrRatio: 1 } }, null,
      (_cik, preparedStock, preparedAnnual, policyOptions) => { stock = preparedStock; annual = preparedAnnual; options = policyOptions })
  } catch (error) {
    return { ...base, status: 'forecast-failed', error: error.message }
  }
  const v3ReplayMismatch = Boolean(row.forecast) && (forecast.value ?? null) !== (row.forecast.v3 ?? null)
  if (!stock || !annual) {
    return {
      ...base,
      status: forecast.status === 'ok' ? 'ok' : 'refused',
      v3: { status: forecast.status, value: forecast.value, reasons: forecast.reasons, warnings: forecast.warnings },
      v4: { status: 'input-missing', value: null, comparability: null, pointEstimateAllowed: false,
        warnings: [], reasons: forecast.reasons, signal: false },
    }
  }
  const published = publishedValue(options.prepared, options)
  const candidateOk = published.status === 'ok'
  const pointEstimateAllowed = candidateOk && published.inputs?.pointEstimateAllowed === true
  const comparability = candidateOk ? published.inputs?.comparability ?? null : null
  const v4Signal = pointEstimateAllowed && Number(row.price) > 0 && published.value > row.price
  return {
    ...base,
    v3ReplayMismatch,
    v3RegisteredForecast: row.forecast?.v3 ?? null,
    outcomeContinuousHorizons: outcomeByCik.get(row.cik)?.continuousSourceHorizons ?? [],
    status: candidateOk ? 'ok' : 'refused',
    v3: { status: forecast.status, value: forecast.value, reasons: forecast.reasons, warnings: forecast.warnings },
    v4: { status: published.status, value: published.value, comparability, pointEstimateAllowed,
      warnings: published.warnings, reasons: published.reasons, signal: v4Signal },
  }
})
const count = (predicate) => rows.filter(predicate).length
const v4PositiveRows = rows.filter((row) => row.v4?.signal === true)
const v4PositiveWithTenYear = v4PositiveRows.filter((row) => outcomeByCik.get(row.cik)?.continuousSourceHorizons?.includes(10))
const minimumResolvedSignals = registration.data.gates?.minimumResolvedSignals ?? null
const maximumUnresolvedShare = registration.data.gates?.maximumUnresolvedShare ?? null
const requiredAtUnresolvedShare = Number.isFinite(maximumUnresolvedShare) && maximumUnresolvedShare < 1
  ? Math.ceil(v4PositiveRows.length * (1 - maximumUnresolvedShare))
  : null
const requiredResolvedSignals = Number.isFinite(minimumResolvedSignals)
  ? Math.max(minimumResolvedSignals, requiredAtUnresolvedShare ?? minimumResolvedSignals)
  : requiredAtUnresolvedShare
const counts = {
  registeredRosterSize: registration.data.universe.size,
  entryRows: rows.length,
  resolvedEntryRows: count((row) => row.status === 'ok' || row.status === 'refused'),
  v3Estimates: count((row) => row.v3?.status === 'ok'),
  v3PositiveSignals: count((row) => row.v3?.status === 'ok' && Number(row.price) > 0 && row.v3.value > row.price),
  v4Outputs: count((row) => row.status === 'ok'),
  v3ReplayMismatches: count((row) => row.v3ReplayMismatch === true),
  v4PointEstimates: count((row) => row.v4?.pointEstimateAllowed === true),
  v4Comparable: count((row) => row.v4?.comparability === 'comparable'),
  v4Scenario: count((row) => row.v4?.comparability === 'scenario'),
  v4NonComparable: count((row) => row.v4?.comparability === 'non-comparable'),
  v4PositiveSignals: count((row) => row.v4?.signal === true),
  v4PositiveSignalsWithContinuousTenYearOutcome: v4PositiveWithTenYear.length,
  priceComparableRows: count((row) => Number.isFinite(row.price) && row.price > 0),
  outcomeEvidenceRows: rows.filter((row) => outcomeByCik.has(row.cik)).length,
  continuousTenYearOutcomeRows: rows.filter((row) => outcomeByCik.get(row.cik)?.continuousSourceHorizons?.includes(10)).length,
  scoredIssuers: 0,
}
const signalOutcomeReadiness = {
  candidatePositiveSignals: v4PositiveRows.length,
  withContinuousTenYearOutcome: v4PositiveWithTenYear.length,
  requiredResolvedSignalsAtCurrentSignalCount: requiredResolvedSignals,
  additionalResolvedSignalsNeeded: Number.isFinite(requiredResolvedSignals)
    ? Math.max(0, requiredResolvedSignals - v4PositiveWithTenYear.length)
    : null,
  missingContinuousTenYearOutcome: v4PositiveRows
    .filter((row) => !outcomeByCik.get(row.cik)?.continuousSourceHorizons?.includes(10))
    .map((row) => row.ticker),
  missingAnyOutcomeEvidence: v4PositiveRows.filter((row) => !outcomeByCik.has(row.cik)).map((row) => row.ticker),
}
const report = { schemaVersion: 1, role: 'new-sample-v4-entry-replay-before-outcome-scoring', registeredAt: registration.data.registeredAt,
  decisionAt: expanded.data.decisionAt, candidate: { model: 'symmetricBlend', policyVersion: registration.data.candidate.policyVersion,
  policySha256: registration.data.candidate.policySha256 },
  sourceSha256: { registration: registration.sha256, expandedEntryReplay: expanded.sha256, entryFacts: facts.sha256, entryRate: entryRate.sha256, outcomeCash: outcomeCash.sha256 },
  counts, signalOutcomeReadiness, rows }
const output = new URL('./v4-evidence/select-sector-v4-entry-replay-2015.json', import.meta.url)
const content = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(output, 'utf8'), content)
} else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, content)
  renameSync(temporary, output)
}
console.log(JSON.stringify(counts, null, 2))
