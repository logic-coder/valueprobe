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
const registration = read('./v4-confirmatory-preregistration-2013-midcap-v4.json')
const sourceRoster = read('./v4-continuation-preregistration-2013-midcap.json')
const entries = read('./v4-evidence/midcap-400-v4-entry-replay-2013.json')
const ownership = read('./v4-evidence/midcap-400-ownership-cash-2013.json')
const facts = read('./v4-evidence/midcap-400-companyfacts-asof-2013-restored.json.gz')
const repairs = read('./v4-evidence/midcap-400-outcome-repairs-2013.json')
const claimPaths = read('./v4-evidence/midcap-400-outcome-claim-paths-2013.json')
const decisionAt = registration.data.universe.decisionAt
assert.equal(entries.data.decisionAt, decisionAt)
assert.equal(ownership.data.decisionAt, decisionAt)
assert.equal(repairs.data.decisionAt, decisionAt)
assert.equal(claimPaths.data.decisionAt, decisionAt)
assert.equal(sourceRoster.data.universe.decisionAt, decisionAt)
const factsByCik = new Map(facts.data.issuers.map((issuer) => [issuer.cik, issuer]))
const ownershipByCik = new Map(ownership.data.issuers.map((issuer) => [issuer.cik, issuer]))
const repairByKey = new Map(repairs.data.repairs.map((repair) => [`${repair.cik}:${repair.periodEnd}`, repair]))
const claimPathByTicker = new Map(claimPaths.data.claimPaths.map((claimPath) => [claimPath.ticker, claimPath]))
const entrySharesFor = (issuer) => {
  const rows = (issuer?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares ?? [])
    .filter((row) => row.filed < decisionAt && row.end < decisionAt)
    .sort((left, right) => right.end.localeCompare(left.end) || right.filed.localeCompare(left.filed))
  return rows[0]?.val ?? null
}
const discountPct = policyDiscountRate(sourceRoster.data.rate.yieldPct)
const classifyEntry = (entry) => {
  const issuer = factsByCik.get(entry.cik)
  const ownershipRow = ownershipByCik.get(entry.cik)
  const claimPath = claimPathByTicker.get(entry.ticker)
  if (claimPath) {
    assert.equal(claimPath.entryCik, entry.cik)
    assert.equal(claimPath.attributionStatus, 'resolved')
  }
  if (!ownershipRow && !claimPath) return { ticker: entry.ticker, cik: entry.cik, status: 'no-outcome-evidence', classification: 'insufficient-evidence', reasons: ['V4_RESEARCH_INPUT_MISSING'], outcomeYears: 0 }
  const entryShares = entrySharesFor(issuer)
  const appliedRepairs = []
  const observations = claimPath
    ? claimPath.observations.map((row) => ({
        periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt,
        source: row.source, ocf: Number(row.ocfUSD), capex: row.capexUSD != null ? Number(row.capexUSD) : null,
      }))
    : ownershipRow.filings.map((filing) => {
        const repair = repairByKey.get(`${entry.cik}:${filing.periodEnd}`)
        if (repair) appliedRepairs.push(filing.periodEnd)
        return {
          periodStart: filing.periodStart ?? repair?.periodStart ?? null, periodEnd: filing.periodEnd,
          availableAt: filing.filed ?? repair?.filed ?? null, source: filing.source,
          ocf: filing.cfoUSD != null ? Number(filing.cfoUSD) : repair ? repair.ocfUSD : null,
          capex: filing.capexUSD != null ? Number(filing.capexUSD) : repair ? repair.capexUSD : null,
        }
      })
  const outcome = buildTenYearOutcome({
    ticker: entry.ticker, cik: entry.cik, decisionAt, entryAt: decisionAt, entryShares, status: 'eligible',
    corporateActionAttribution: { status: 'resolved', ...(claimPath ? { claimPathTicker: claimPath.ticker } : {}) },
  }, observations, discountPct, { requireFullDecade: true, decoupleEligibility: true })
  const terminalClaim = claimPath?.terminalClaim === true
  const classification = outcome.status === 'resolved'
    ? terminalClaim
      ? (entry.price <= outcome.values.explicitOperatingValue ? 'supported' : 'overturned')
      : classifyTenYearCash(entry.price, outcome.values)
    : 'insufficient-evidence'
  return {
    ticker: entry.ticker, cik: entry.cik, price: entry.price, entryShares, outcomeYears: outcome.outcomeYears,
    status: outcome.status, reasons: outcome.reasons, classification,
    ownershipFilings: ownershipRow?.filings.length ?? 0, continuousSourceHorizons: ownershipRow?.continuousSourceHorizons ?? [],
    appliedRepairs, appliedClaimPath: claimPath?.kind ?? null, terminalClaim,
  }
}
const v3Signal = (entry) => entry.v3?.status === 'ok' && Number(entry.price) > 0 && entry.v3.value > entry.price
const rows = entries.data.rows.filter((entry) => entry.v4?.signal === true).map(classifyEntry)
const baselineSignalRows = entries.data.rows.filter(v3Signal).map(classifyEntry)
const positiveSignals = rows.length
const unresolvedRows = rows.filter((row) => row.classification === 'insufficient-evidence')
const resolvedRows = rows.filter((row) => row.classification !== 'insufficient-evidence')
const baselineUnresolvedRows = baselineSignalRows.filter((row) => row.classification === 'insufficient-evidence')
const baselineResolvedRows = baselineSignalRows.filter((row) => row.classification !== 'insufficient-evidence')
const outputRows = entries.data.rows.filter((entry) => entry.v3?.status === 'ok' || entry.v4?.status === 'ok')
const outcomeCoverage = outputRows.map((entry) => ({ ...classifyEntry(entry), v3Status: entry.v3?.status ?? null, v4Status: entry.v4?.status ?? null }))
const bothOutputsResolved = outcomeCoverage.filter((row) => row.v3Status === 'ok' && row.v4Status === 'ok' && row.classification !== 'insufficient-evidence')
const bothOutputs = outcomeCoverage.filter((row) => row.v3Status === 'ok' && row.v4Status === 'ok')
const minimumResolvedSignals = registration.data.gates.minimumResolvedSignals
const maximumUnresolvedShare = registration.data.gates.maximumUnresolvedShare
const requiredAtUnresolvedShare = Math.ceil(positiveSignals * (1 - maximumUnresolvedShare))
const requiredResolvedSignals = Math.max(minimumResolvedSignals, requiredAtUnresolvedShare)
const report = {
  schemaVersion: 1,
  role: 'midcap-400-v4-outcome-preview',
  status: 'preview-not-a-sealed-score',
  decisionAt,
  candidate: registration.data.candidate,
  sourceSha256: { registration: registration.sha256, entryReplay: entries.sha256, ownershipCash: ownership.sha256, entryFacts: facts.sha256, sourceRosterRegistration: sourceRoster.sha256, outcomeRepairs: repairs.sha256, outcomeClaimPaths: claimPaths.sha256 },
  assumptions: [
    'entryShares uses the latest pre-entry dei EntityCommonStockSharesOutstanding; split and attribution review is not complete',
    'corporateActionAttribution is treated as resolved for preview; ENDP, JNS and MDP have sourced claim paths in this run; the other M&A and successor claim paths remain unresolved',
    'only the first ten periods after entry are used; MDP combines nine annual periods with a 2021-07-01..2021-12-01 terminal settlement stub; short-history and acquired issuers without a claim path remain unresolved',
    `outcome discount uses policyDiscountRate(${sourceRoster.data.rate.yieldPct}) = ${discountPct}% applied to the 2013 registration rate`,
    'UFS 2021 is filled from the same 10-K\'s two transition sub-periods (Jan-Nov and Dec 2021), summed to the calendar year; source accession 0001564590-22-009469.',
    'ENDP: 2014-02-28 one-for-one New Endo ordinary share exchange; 2013 old CIK 1100962 plus 2014-2022 successor CIK 1593034 first-filed annual 10-K values. JNS: 2017-05-30 0.47190 JHG exchange ratio; 2013-2016 first-filed JNS continuing-operations OCF and 2017-2022 JHG values adjusted by the ratio to the pre-merger entry-share basis.',
    'MDP: 2021-12-01 sequential cash merger; $59.17 per share ($16.99 Gray + $42.18 Dotdash) is the terminal claim. Classification for this terminal path compares entry price to explicit PV only; no post-acquisition perpetuity is credited and the 2021-07-01..2021-12-01 stub operating cash flow is conservatively omitted.',
  ],
  gatesConsidered: { minimumResolvedSignals, maximumUnresolvedShare, requiredResolvedSignals, requiredAtUnresolvedShare },
  counts: {
    positiveSignals,
    resolvedPositiveSignals: resolvedRows.length,
    unresolvedPositiveSignals: unresolvedRows.length,
    unresolvedShare: positiveSignals ? Number((unresolvedRows.length / positiveSignals).toFixed(4)) : null,
    classification: Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((key) => [key, rows.filter((row) => row.classification === key).length])),
    meetsMinimumResolvedSignals: resolvedRows.length >= minimumResolvedSignals,
    meetsMaximumUnresolvedShare: positiveSignals > 0 && unresolvedRows.length / positiveSignals <= maximumUnresolvedShare,
    missingRequiredResolvedSignals: Math.max(0, requiredResolvedSignals - resolvedRows.length),
    repairedTransitionRows: rows.reduce((sum, row) => sum + (row.appliedRepairs?.length ?? 0), 0),
    claimPathResolvedRows: rows.reduce((sum, row) => sum + (row.appliedClaimPath ? 1 : 0), 0),
    terminalClaimResolvedRows: rows.reduce((sum, row) => sum + (row.terminalClaim ? 1 : 0), 0),
  },
  baselineSignalCounts: {
    positiveSignals: baselineSignalRows.length,
    resolvedSignals: baselineResolvedRows.length,
    unresolvedSignals: baselineUnresolvedRows.length,
    unresolvedShare: baselineSignalRows.length ? Number((baselineUnresolvedRows.length / baselineSignalRows.length).toFixed(4)) : null,
    classification: Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((key) => [key, baselineSignalRows.filter((row) => row.classification === key).length])),
    unresolvedTickers: baselineUnresolvedRows.map((row) => row.ticker),
  },
  baselineSignalRows,
  outcomeCoverageSummary: {
    issuersWithAnyOutput: outcomeCoverage.length,
    resolvedOutcomes: outcomeCoverage.filter((row) => row.classification !== 'insufficient-evidence').length,
    unresolvedOutcomes: outcomeCoverage.filter((row) => row.classification === 'insufficient-evidence').length,
    classification: Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((key) => [key, outcomeCoverage.filter((row) => row.classification === key).length])),
    bothOutputs: bothOutputs.length,
    bothOutputsResolved: bothOutputsResolved.length,
    bothOutputsResolvedTickers: bothOutputsResolved.map((row) => row.ticker),
  },
  outcomeCoverage,
  rows,
}
const primaryRate = (counts) => {
  const denominator = counts.supported + counts.overturned + counts['continuation-dependent']
  return denominator ? Number((counts.overturned / denominator).toFixed(4)) : null
}
const candidatePrimaryRate = primaryRate(report.counts.classification)
const baselinePrimaryRate = primaryRate(report.baselineSignalCounts.classification)
const supportedOutcomes = outcomeCoverage.filter((row) => row.classification === 'supported')
const entryByTicker = new Map(entries.data.rows.map((row) => [row.ticker, row]))
const candidateMissed = supportedOutcomes.filter((row) => entryByTicker.get(row.ticker)?.v4?.signal !== true).length
const baselineMissed = supportedOutcomes.filter((row) => !(entryByTicker.get(row.ticker)?.v3?.status === 'ok' && entryByTicker.get(row.ticker).price > 0 && entryByTicker.get(row.ticker).v3.value > entryByTicker.get(row.ticker).price)).length
report.preliminaryGateView = {
  status: 'unsealed-precheck-not-the-registered-score',
  primaryRate: { candidate: candidatePrimaryRate, baseline: baselinePrimaryRate },
  economicMargin: candidatePrimaryRate !== null && baselinePrimaryRate !== null ? Number((baselinePrimaryRate - candidatePrimaryRate).toFixed(4)) : null,
  pairedOutcomeEligible: bothOutputsResolved.filter((row) => entryByTicker.get(row.ticker)?.v4?.pointEstimateAllowed === true).length,
  pairedOutcomeResolved: bothOutputsResolved.length,
  candidatePointEstimateAllowed: entries.data.counts.v4PointEstimates,
  baselineOutputs: entries.data.counts.v3Estimates,
  comparisonShortfallProxy: entries.data.counts.v4PointEstimates - entries.data.counts.v3Estimates,
  comparisonAllowedShortfall: Math.max(5, Math.ceil(entries.data.counts.v3Estimates * 0.05)),
  candidateMissedOpportunityRate: supportedOutcomes.length ? Number((candidateMissed / supportedOutcomes.length).toFixed(4)) : null,
  baselineMissedOpportunityRate: supportedOutcomes.length ? Number((baselineMissed / supportedOutcomes.length).toFixed(4)) : null,
  v4RefusalShareOfEntryRows: entries.data.rows.length ? Number(((entries.data.rows.length - entries.data.counts.v4Outputs) / entries.data.rows.length).toFixed(4)) : null,
  missingFromPrecheck: ['stage3 subgroup industry map', 'paired bootstrap', 'formal refusal-rate denominator'],
}

const output = new URL('./v4-evidence/midcap-400-v4-outcome-preview-2013.json', import.meta.url)
const content = `${JSON.stringify(report, null, 2)}\n`
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(output, 'utf8'), content)
} else {
  const temporary = new URL(`${output.href}.tmp`)
  writeFileSync(temporary, content)
  renameSync(temporary, output)
}
console.log(JSON.stringify({ counts: report.counts, baselineSignalCounts: report.baselineSignalCounts, requiredResolvedSignals, discountPct }, null, 2))
