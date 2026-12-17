import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { policyDiscountRate } from '../../src/lib/policy.js'
import { buildTenYearOutcome, classifyTenYearCash } from './v4-ten-year-safety-margin.mjs'

const read = (path) => {
  const bytes = readFileSync(new URL(path, import.meta.url))
  return { sha256: createHash('sha256').update(bytes).digest('hex'), data: JSON.parse(path.endsWith('.gz') ? gunzipSync(bytes) : bytes) }
}
const registration = read('./v4-release-new-sample-preregistration.json')
const entries = read('./v4-evidence/select-sector-v4-entry-replay-2015.json')
const ownership = read('./v4-evidence/select-sector-ownership-cash-evidence-2015.json')
const facts = read('./v4-evidence/select-sector-companyfacts-asof-2015.json.gz')
const repairs = read('./v4-evidence/select-sector-outcome-capex-repairs-2015.json')
const decisionAt = registration.data.universe.decisionAt
assert.equal(entries.data.decisionAt, decisionAt)
assert.equal(ownership.data.decisionAt, decisionAt)
assert.equal(repairs.data.decisionAt, decisionAt)
const factsByCik = new Map(facts.data.issuers.map((issuer) => [issuer.cik, issuer]))
const ownershipByCik = new Map(ownership.data.issuers.map((issuer) => [issuer.cik, issuer]))
const repairByKey = new Map(repairs.data.repairs.map((row) => [`${row.cik}:${row.periodEnd}`, row]))
const entrySharesFor = (issuer) => {
  const rows = (issuer?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares ?? [])
    .filter((row) => row.filed < decisionAt && row.end < decisionAt)
    .sort((left, right) => right.end.localeCompare(left.end) || right.filed.localeCompare(left.filed))
  return rows[0]?.val ?? null
}
const rows = entries.data.rows.filter((row) => row.v4?.signal === true).map((entry) => {
  const issuer = factsByCik.get(entry.cik)
  const ownershipRow = ownershipByCik.get(entry.cik)
  if (!ownershipRow) return { ticker: entry.ticker, cik: entry.cik, status: 'no-outcome-evidence',
    classification: 'insufficient-evidence', reasons: ['V4_RESEARCH_INPUT_MISSING'], outcomeYears: 0 }
  const entryShares = entrySharesFor(issuer)
  const observations = ownershipRow.filings.map((filing) => {
    const repair = repairByKey.get(`${entry.cik}:${filing.periodEnd}`)
    return {
      periodStart: filing.periodStart, periodEnd: filing.periodEnd, availableAt: filing.filed, source: filing.source,
      ocf: Number(filing.cfoUSD),
      capex: filing.capexUSD != null ? Number(filing.capexUSD) : repair ? repair.capexUSD : null,
    }
  })
  const outcome = buildTenYearOutcome({
    ticker: entry.ticker, cik: entry.cik, decisionAt, entryAt: decisionAt, entryShares, status: 'eligible',
    corporateActionAttribution: { status: 'resolved' },
  }, observations, policyDiscountRate(2), { requireFullDecade: true, decoupleEligibility: true })
  const classification = outcome.status === 'resolved' ? classifyTenYearCash(entry.price, outcome.values) : 'insufficient-evidence'
  return {
    ticker: entry.ticker, cik: entry.cik, price: entry.price, entryShares, outcomeYears: outcome.outcomeYears,
    status: outcome.status, reasons: outcome.reasons, classification,
    repairedCapexYears: observations.filter((row) => row.capex != null && ownershipRow.filings.find((filing) => filing.periodEnd === row.periodEnd)?.capexUSD == null).map((row) => row.periodEnd),
  }
})
const positiveSignals = rows.length
const resolvedRows = rows.filter((row) => row.classification !== 'insufficient-evidence')
const minimumResolvedSignals = registration.data.gates.minimumResolvedSignals
const maximumUnresolvedShare = registration.data.gates.maximumUnresolvedShare
const requiredAtUnresolvedShare = Math.ceil(positiveSignals * (1 - maximumUnresolvedShare))
const requiredResolvedSignals = Math.max(minimumResolvedSignals, requiredAtUnresolvedShare)
const unresolved = rows.filter((row) => row.classification === 'insufficient-evidence')
const report = {
  schemaVersion: 1,
  role: 'new-sample-v4-outcome-preview',
  status: 'preview-not-a-sealed-score',
  decisionAt,
  candidate: registration.data.candidate,
  sourceSha256: { registration: registration.sha256, entryReplay: entries.sha256, ownershipCash: ownership.sha256, entryFacts: facts.sha256, repairs: repairs.sha256 },
  assumptions: [
    'entryShares uses the latest pre-entry dei EntityCommonStockSharesOutstanding; share-split and attribution review is not yet complete',
    'corporateActionAttribution is treated as resolved for this preview; it still needs the full share-basis/cash-lineage review',
    'ownership cash scope flags remain; only RRC 2019-2025 capex is overlaid from SEC companyfacts',
    'outcome discount uses policyDiscountRate(2) (the entry-period H.15 yield); this must be frozen before a sealed score',
  ],
  gatesConsidered: { minimumResolvedSignals, maximumUnresolvedShare, requiredResolvedSignals, requiredAtUnresolvedShare },
  counts: {
    positiveSignals,
    resolvedPositiveSignals: resolvedRows.length,
    unresolvedPositiveSignals: unresolved.length,
    unresolvedShare: resolvedRows.length ? Number((unresolved.length / positiveSignals).toFixed(4)) : null,
    classification: Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((key) => [key, rows.filter((row) => row.classification === key).length])),
    meetsMinimumResolvedSignals: resolvedRows.length >= minimumResolvedSignals,
    meetsMaximumUnresolvedShare: positiveSignals > 0 && unresolved.length / positiveSignals <= maximumUnresolvedShare,
  },
  rows,
}
const output = new URL('./v4-evidence/select-sector-v4-outcome-preview-2015.json', import.meta.url)
const content = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(output, 'utf8'), content)
} else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, content)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ counts: report.counts, requiredResolvedSignals }, null, 2))
