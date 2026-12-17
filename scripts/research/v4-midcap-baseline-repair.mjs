// Diagnostic evaluator for the new V3-baseline evidence in
// v4-evidence/midcap-400-baseline-claim-paths-2013.json.
//
// Reads only existing frozen artifacts plus the new evidence file, applies the
// repairs / terminal claim paths, and prints the resulting outcomes. It writes
// nothing. Run with:
//   npx vite-node --script scripts/research/v4-midcap-baseline-repair.mjs
//   npx vite-node --script scripts/research/v4-midcap-baseline-repair.mjs --check
//
// --check asserts the expected classifications/values and that the repairs
// reconcile with the preview. The helper is also a reference implementation for
// the terminal-claim PV rule: annual FCF per entry share (same cashRowsForEntry
// proration as the preview) plus the discounted per-share settlement at the
// effective date, with no post-event continuation.

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { policyDiscountRate } from '../../src/lib/policy.js'
import { V4_RESEARCH_PROTOCOL } from './v4-research-protocol.mjs'
import { buildTenYearOutcome, cashRowsForEntry, classifyTenYearCash } from './v4-ten-year-safety-margin.mjs'

const read = (relativePath) => {
  const bytes = readFileSync(new URL(relativePath, import.meta.url))
  return { sha256: createHash('sha256').update(bytes).digest('hex'), data: JSON.parse(bytes.toString('utf8')) }
}
const DAY = 86400000
const days = (later, earlier) => (Date.parse(later + 'T00:00:00Z') - Date.parse(earlier + 'T00:00:00Z')) / DAY
const round4 = (value) => Number.isFinite(Number(value)) ? Math.round(Number(value) * 10000) / 10000 : null
const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))

const evidence = read('./v4-evidence/midcap-400-baseline-claim-paths-2013.json')
const preview = read('./v4-evidence/midcap-400-v4-outcome-preview-2013.json')
const ownership = read('./v4-evidence/midcap-400-ownership-cash-2013.json')
const registration = read('./v4-confirmatory-preregistration-2013-midcap-v4.json')
const sourceRoster = read('./v4-continuation-preregistration-2013-midcap.json')
const entries = read('./v4-evidence/midcap-400-v4-entry-replay-2013.json')

assert.equal(evidence.data.decisionAt, '2013-01-30')
assert.equal(preview.data.decisionAt, '2013-01-30')
assert.equal(ownership.data.decisionAt, '2013-01-30')
assert.equal(registration.data.universe.decisionAt, '2013-01-30')
assert.equal(entries.data.decisionAt, '2013-01-30')

const TARGETS = ['ACI', 'ASNA', 'CNL', 'DLX', 'DST', 'XLS', 'ESI']
assert.deepEqual(evidence.data.scope.startsWith('V3 baseline'), true)
assert.deepEqual([...preview.data.baselineSignalCounts.unresolvedTickers].sort(), [...TARGETS].sort())

const discountPct = policyDiscountRate(sourceRoster.data.rate.yieldPct)
assert.equal(discountPct, 10)
const rate = discountPct / 100

const ownershipByCik = new Map(ownership.data.issuers.map((issuer) => [issuer.cik, issuer]))
const previewRowByTicker = new Map(preview.data.baselineSignalRows.map((row) => [row.ticker, row]))
const repairByKey = new Map(evidence.data.repairs.map((repair) => [repair.cik + ':' + repair.periodEnd, repair]))
const claimByTicker = new Map(evidence.data.claimPaths.map((claimPath) => [claimPath.ticker, claimPath]))

const observationsFor = (ticker) => {
  const previewRow = previewRowByTicker.get(ticker)
  assert.ok(previewRow, 'missing preview row for ' + ticker)
  const claimPath = claimByTicker.get(ticker)
  if (claimPath) {
    assert.equal(claimPath.entryCik, previewRow.cik, ticker + ' claim path cik mismatch')
    assert.equal(claimPath.attributionStatus, 'resolved')
    return {
      observations: claimPath.observations.map((row) => ({
        periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt,
        source: row.source, ocf: Number(row.ocfUSD), capex: Number(row.capexUSD),
        terminalZeroStub: row.terminalZeroStub === true,
      })),
      claimPath,
    }
  }
  const ownershipRow = ownershipByCik.get(previewRow.cik)
  assert.ok(ownershipRow, 'missing ownership row for ' + ticker)
  return {
    observations: ownershipRow.filings.map((filing) => {
      const repair = repairByKey.get(previewRow.cik + ':' + filing.periodEnd)
      return {
        periodStart: filing.periodStart ?? repair?.periodStart ?? null,
        periodEnd: filing.periodEnd,
        availableAt: filing.filed ?? repair?.filed ?? null,
        source: filing.source ?? repair?.url ?? null,
        ocf: filing.cfoUSD != null ? Number(filing.cfoUSD) : repair ? Number(repair.ocfUSD) : null,
        capex: filing.capexUSD != null ? Number(filing.capexUSD) : repair ? Number(repair.capexUSD) : null,
      }
    }),
    claimPath: null,
  }
}

function terminalPresentValue(claimPath, observations, entryAt, entryShares) {
  const annualRows = cashRowsForEntry(observations, entryAt, entryShares)
  const annualPV = annualRows.reduce((sum, row) => sum + row.cashPerEntryShare / (1 + rate) ** row.years, 0)
  const effectiveAt = claimPath.effectiveAt
  const terminalYears = days(effectiveAt, entryAt) / 365.25
  const settlement = finite(claimPath.settlementUSDPerShare) ? Number(claimPath.settlementUSDPerShare) : 0
  const settlementPV = settlement / (1 + rate) ** terminalYears
  return {
    annualRows,
    annualPV: round4(annualPV),
    terminalYears: round4(terminalYears),
    settlementUSDPerShare: settlement,
    settlementPV: round4(settlementPV),
    explicitOperatingValue: round4(annualPV + settlementPV),
    continuationValue: 0,
    totalOperatingValue: round4(annualPV + settlementPV),
  }
}

const evaluations = TARGETS.map((ticker) => {
  const previewRow = previewRowByTicker.get(ticker)
  const { observations, claimPath } = observationsFor(ticker)
  if (claimPath?.terminalClaim === true) {
    assert.ok(claimPath.effectiveAt, ticker + ' terminal claim needs effectiveAt')
    assert.ok(observations.every((row) => row.periodEnd <= claimPath.effectiveAt), ticker + ' has cash observations after the terminal event')
    const terminal = terminalPresentValue(claimPath, observations.filter((row) => row.terminalZeroStub !== true), '2013-01-30', previewRow.entryShares)
    let standardBuilder = null
    if (observations.length >= 10) {
      const outcome = buildTenYearOutcome({
        ticker, cik: previewRow.cik, decisionAt: '2013-01-30', entryAt: '2013-01-30', entryShares: previewRow.entryShares,
        status: 'eligible', corporateActionAttribution: { status: 'resolved' },
      }, observations, discountPct, { requireFullDecade: true, decoupleEligibility: true })
      standardBuilder = {
        status: outcome.status,
        classification: outcome.status === 'resolved'
          ? (previewRow.price <= outcome.values.explicitOperatingValue ? 'supported' : 'overturned')
          : 'insufficient-evidence',
        explicitOperatingValue: outcome.values?.explicitOperatingValue ?? null,
      }
      assert.equal(outcome.status, 'resolved', ticker + ' standard builder did not resolve')
      assert.equal(standardBuilder.classification, previewRow.price <= terminal.explicitOperatingValue ? 'supported' : 'overturned')
    }
    return {
      ticker, cik: previewRow.cik, entryAt: '2013-01-30', price: previewRow.price, entryShares: previewRow.entryShares,
      status: 'resolved', classification: previewRow.price <= terminal.explicitOperatingValue ? 'supported' : 'overturned',
      method: 'terminal-claim-explicit-PV', kind: claimPath.kind,
      effectiveAt: claimPath.effectiveAt, settlementUSDPerShare: terminal.settlementUSDPerShare,
      outcomeYears: observations.length, cashPeriods: observations.length,
      standardBuilderCompatible: observations.length >= 10, standardBuilder,
      annualPV: terminal.annualPV, terminalYears: terminal.terminalYears, settlementPV: terminal.settlementPV,
      explicitOperatingValue: terminal.explicitOperatingValue, continuationValue: 0, totalOperatingValue: terminal.totalOperatingValue,
      annualRows: terminal.annualRows.map((row) => ({ periodStart: row.periodStart, periodEnd: row.periodEnd, cashPerEntryShare: row.cashPerEntryShare, years: row.years })),
      terminalPolicy: claimPath.terminalPolicy,
      remainingBlockers: observations.length >= 10 ? [] : ['unmodified preview buildTenYearOutcome requires 10 observations; apply the terminal-claim evaluator (this helper) or add an equivalent terminal branch'],
    }
  }
  const outcome = buildTenYearOutcome({
    ticker, cik: previewRow.cik, decisionAt: '2013-01-30', entryAt: '2013-01-30', entryShares: previewRow.entryShares,
    status: 'eligible', corporateActionAttribution: { status: 'resolved' },
  }, observations, discountPct, { requireFullDecade: true, decoupleEligibility: true })
  assert.equal(outcome.status, 'resolved', ticker + ' ten-year outcome did not resolve: ' + outcome.reasons.join(','))
  assert.equal(outcome.outcomeYears, 10)
  return {
    ticker, cik: previewRow.cik, entryAt: '2013-01-30', price: previewRow.price, entryShares: previewRow.entryShares,
    status: 'resolved', classification: classifyTenYearCash(previewRow.price, outcome.values),
    method: 'ten-annual-10K', kind: null, outcomeYears: outcome.outcomeYears, cashPeriods: outcome.outcomeYears,
    standardBuilderCompatible: true,
    explicitOperatingValue: outcome.values.explicitOperatingValue,
    continuationValue: outcome.values.continuationValue,
    totalOperatingValue: outcome.values.totalOperatingValue,
    annualRows: outcome.annualRows.map((row) => ({ periodStart: row.periodStart, periodEnd: row.periodEnd, cashPerEntryShare: row.cashPerEntryShare, years: row.years })),
    remainingBlockers: [],
  }
})

const EXPECTED = {
  ACI: { classification: 'overturned', explicitOperatingValue: -3.2806, totalOperatingValue: -3.2806 },
  CNL: { classification: 'supported', explicitOperatingValue: 48.2899, totalOperatingValue: 48.2899 },
  DLX: { classification: 'overturned', explicitOperatingValue: 27.1027, totalOperatingValue: 33.7396 },
  ASNA: { classification: 'overturned', explicitOperatingValue: 0.9303, totalOperatingValue: 0.9303 },
  DST: { classification: 'supported', explicitOperatingValue: 116.1516, totalOperatingValue: 116.1516 },
  XLS: { classification: 'supported', explicitOperatingValue: 14.8366, totalOperatingValue: 14.8366 },
  ESI: { classification: 'overturned', explicitOperatingValue: 9.676, totalOperatingValue: 9.676 },
}
for (const row of evaluations) {
  const expected = EXPECTED[row.ticker]
  assert.equal(row.classification, expected.classification, row.ticker + ' classification')
  assert.equal(row.explicitOperatingValue, expected.explicitOperatingValue, row.ticker + ' explicit PV')
  assert.equal(row.totalOperatingValue, expected.totalOperatingValue, row.ticker + ' total')
}

const tally = (rows) => Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((key) => [key, rows.filter((row) => row.classification === key).length]))
const primaryRate = (counts) => {
  const resolved = counts.supported + counts.overturned + counts['continuation-dependent']
  return resolved ? counts.overturned / resolved : null
}
const newClassification = new Map(evaluations.map((row) => [row.ticker, row.classification]))
const apply = (rows) => rows.map((row) => newClassification.has(row.ticker)
  ? { ...row, status: 'resolved', classification: newClassification.get(row.ticker) }
  : row)

const baselineAfterRows = apply(preview.data.baselineSignalRows)
const candidateAfterRows = apply(preview.data.rows)
const baselineBeforeCounts = tally(preview.data.baselineSignalRows)
const baselineAfterCounts = tally(baselineAfterRows)
const candidateBeforeCounts = tally(preview.data.rows)
const candidateAfterCounts = tally(candidateAfterRows)

// Mirrors bootstrap() in v4-midcap-gate-audit.mjs / v4-ten-year-safety-margin.mjs.
function bootstrap(rows, statistic, options = {}) {
  const groups = new Map()
  for (const row of rows) {
    if (!groups.has(row.issuer)) groups.set(row.issuer, [])
    groups.get(row.issuer).push(row)
  }
  const values = [...groups.values()]
  if (values.length < 2) return { estimate: round4(statistic(rows)), lower95: null, upper95: null, clusters: values.length, replicates: 0, validReplicates: 0 }
  const safety = V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin
  const replicates = options.replicates ?? safety.bootstrapReplicates
  let state = (options.seed ?? safety.bootstrapSeed) >>> 0
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  const samples = []
  for (let iteration = 0; iteration < replicates; iteration += 1) {
    const sampled = Array.from({ length: values.length }, () => values[Math.floor(random() * values.length)]).flat()
    const value = statistic(sampled)
    if (finite(value)) samples.push(value)
  }
  const quantile = (values, probability) => {
    const ordered = values.filter(finite).sort((left, right) => left - right)
    if (!ordered.length) return null
    const position = (ordered.length - 1) * probability
    const lower = Math.floor(position)
    const upper = Math.ceil(position)
    return ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower)
  }
  const usable = samples.length >= Math.ceil(replicates * 0.9)
  return {
    estimate: round4(statistic(rows)),
    lower95: usable ? round4(quantile(samples, 0.05)) : null,
    upper95: usable ? round4(quantile(samples, 0.95)) : null,
    clusters: values.length,
    replicates,
    validReplicates: samples.length,
  }
}

const entryByCik = new Map(entries.data.rows.map((row) => [row.cik, row]))
const v3Signal = (entry) => entry?.v3?.status === 'ok' && Number(entry?.price) > 0 && Number(entry?.v3?.value) > Number(entry?.price)
const pairedRowFor = (row) => {
  const entry = entryByCik.get(row.cik)
  return { issuer: String(row.cik), ticker: row.ticker, baselineSignal: v3Signal(entry), candidateSignal: entry?.v4?.signal === true, classification: row.classification }
}
const pairedStatistic = (sample) => {
  const baselineSignals = sample.filter((row) => row.baselineSignal)
  const candidateSignals = sample.filter((row) => row.candidateSignal)
  if (!baselineSignals.length || !candidateSignals.length) return null
  return baselineSignals.filter((row) => row.classification === 'overturned').length / baselineSignals.length
    - candidateSignals.filter((row) => row.classification === 'overturned').length / candidateSignals.length
}
const candidateSignalCiks = new Set(preview.data.rows.map((row) => row.cik))
const baselineSignalCiks = new Set(preview.data.baselineSignalRows.map((row) => row.cik))
const missedOpportunityFor = (coverageRows) => {
  const supported = coverageRows.filter((row) => row.classification === 'supported')
  const candidateMissed = supported.filter((row) => !candidateSignalCiks.has(row.cik))
  const baselineMissed = supported.filter((row) => !baselineSignalCiks.has(row.cik))
  const candidateRate = supported.length ? candidateMissed.length / supported.length : null
  const baselineRate = supported.length ? baselineMissed.length / supported.length : null
  const regression = candidateRate !== null && baselineRate !== null ? candidateRate - baselineRate : null
  return {
    supportedOutcomes: supported.map((row) => row.ticker),
    candidateMissed: candidateMissed.map((row) => row.ticker),
    baselineMissed: baselineMissed.map((row) => row.ticker),
    candidateRate: round4(candidateRate),
    baselineRate: round4(baselineRate),
    regression: round4(regression),
    threshold: registration.data.gates.maximumMissedOpportunityRegression,
    passes: regression !== null && regression <= registration.data.gates.maximumMissedOpportunityRegression,
  }
}
const pairedFor = (coverageRows) => {
  const eligible = coverageRows.filter((row) => {
    const entry = entryByCik.get(row.cik)
    return row.classification !== 'insufficient-evidence' && entry?.v3?.status === 'ok' && entry?.v4?.pointEstimateAllowed === true
  })
  const pairedBootstrap = bootstrap(eligible.map(pairedRowFor).sort((a, b) => a.issuer.localeCompare(b.issuer)), pairedStatistic)
  return {
    clusters: pairedBootstrap.clusters,
    minimumPaired: registration.data.gates.minimumPaired,
    passesMinimumPaired: pairedBootstrap.clusters >= registration.data.gates.minimumPaired,
    passesOneSidedConfidence: pairedBootstrap.clusters >= registration.data.gates.minimumPaired && pairedBootstrap.estimate > 0 && pairedBootstrap.lower95 !== null && pairedBootstrap.lower95 >= 0,
    pairedBootstrap,
  }
}
const coverageAfter = apply(preview.data.outcomeCoverage)
const fullPaired = pairedFor(coverageAfter)
const allResolvedAfter = coverageAfter.filter((row) => row.classification !== 'insufficient-evidence')
const allResolvedBootstrapAfter = bootstrap(allResolvedAfter.map(pairedRowFor).sort((a, b) => a.issuer.localeCompare(b.issuer)), pairedStatistic)

const baselinePrimaryAfter = primaryRate(baselineAfterCounts)
const candidatePrimaryAfter = primaryRate(candidateAfterCounts)
const economicMarginAfter = round4(baselinePrimaryAfter - candidatePrimaryAfter)

// Alternative if only outcomes that pass the unmodified 10-observation builder count.
const tenRowClassification = new Map(evaluations.filter((row) => row.standardBuilderCompatible).map((row) => [row.ticker, row.classification]))
const applyTenRowOnly = (rows) => rows.map((row) => tenRowClassification.has(row.ticker)
  ? { ...row, status: 'resolved', classification: tenRowClassification.get(row.ticker) }
  : row)
const baselineTenRowRows = applyTenRowOnly(preview.data.baselineSignalRows)
const candidateTenRowRows = applyTenRowOnly(preview.data.rows)
const baselineTenRowCounts = tally(baselineTenRowRows)
const candidateTenRowCounts = tally(candidateTenRowRows)
const coverageTenRow = applyTenRowOnly(preview.data.outcomeCoverage)
const tenRowPaired = pairedFor(coverageTenRow)
const tenRowEconomicMargin = round4(primaryRate(baselineTenRowCounts) - primaryRate(candidateTenRowCounts))

const candidateComparisons = entries.data.rows.filter((row) => row.v4?.pointEstimateAllowed === true).length
const baselineComparisons = entries.data.rows.filter((row) => row.v3?.status === 'ok').length
const allowedComparisonShortfall = Math.max(5, Math.ceil(baselineComparisons * 0.05))
const comparisonCoverageUnchanged = {
  candidateComparisons,
  baselineComparisons,
  allowedShortfall: allowedComparisonShortfall,
  minimumCandidateComparisons: baselineComparisons - allowedComparisonShortfall,
  passes: candidateComparisons >= baselineComparisons - allowedComparisonShortfall,
}

const candidateResolvedAfter = candidateAfterRows.filter((row) => row.classification !== 'insufficient-evidence').length
const candidateUnresolvedAfter = candidateAfterRows.filter((row) => row.classification === 'insufficient-evidence').length
const unresolvedShareAfter = candidateAfterRows.length ? candidateUnresolvedAfter / candidateAfterRows.length : null
const missedAfter = missedOpportunityFor(coverageAfter)
const gateStatusAfterConsistentApplication = {
  minimumResolvedSignals: { observed: candidateResolvedAfter, threshold: registration.data.gates.minimumResolvedSignals, passes: candidateResolvedAfter >= registration.data.gates.minimumResolvedSignals },
  maximumUnresolvedShare: { observed: round4(unresolvedShareAfter), threshold: registration.data.gates.maximumUnresolvedShare, passes: unresolvedShareAfter !== null && unresolvedShareAfter <= registration.data.gates.maximumUnresolvedShare },
  economicMargin: { observed: economicMarginAfter, threshold: registration.data.gates.economicMargin, passes: economicMarginAfter >= registration.data.gates.economicMargin },
  oneSidedConfidence: { observed: { estimate: fullPaired.pairedBootstrap.estimate, lower95: fullPaired.pairedBootstrap.lower95 }, passes: fullPaired.passesOneSidedConfidence },
  maximumMissedOpportunityRegression: { observed: missedAfter.regression, threshold: registration.data.gates.maximumMissedOpportunityRegression, passes: missedAfter.passes },
  minimumPaired: { observed: fullPaired.clusters, threshold: registration.data.gates.minimumPaired, passes: fullPaired.passesMinimumPaired },
  comparisonCoverageSizing: { observed: { candidateComparisons, baselineComparisons, shortfall: candidateComparisons - baselineComparisons }, passes: comparisonCoverageUnchanged.passes },
  maximumRefusalRate: 'pending',
  maximumSubgroupOverturnRegression: 'pending',
  minimumSectorSignals: 'pending',
}

const report = {
  schemaVersion: 1,
  role: 'midcap-400-v3-baseline-outcome-repair-evaluation',
  status: 'diagnostic-not-integrated-into-preview',
  evidenceSha256: evidence.sha256,
  decisionAt: '2013-01-30',
  entryAt: '2013-01-30',
  discountPct,
  targets: evaluations,
  baselineBefore: { counts: baselineBeforeCounts, resolvedSignals: preview.data.baselineSignalCounts.resolvedSignals, unresolvedSignals: preview.data.baselineSignalCounts.unresolvedSignals, primaryRate: round4(primaryRate(baselineBeforeCounts)) },
  baselineAfter: { counts: baselineAfterCounts, resolvedSignals: baselineAfterRows.filter((row) => row.classification !== 'insufficient-evidence').length, unresolvedSignals: baselineAfterRows.filter((row) => row.classification === 'insufficient-evidence').length, primaryRate: round4(baselinePrimaryAfter) },
  advisoryIfOnlyTenRowBuilderCompatibleOutcomesCount: {
    note: 'DLX and ASNA pass the existing 10-observation buildTenYearOutcome; ACI, CNL, DST, XLS and ESI are terminal claims with fewer than ten observations and remain insufficient-evidence until a terminal-claim branch is wired in.',
    baselineAfter: { counts: baselineTenRowCounts, resolvedSignals: baselineTenRowRows.filter((row) => row.classification !== 'insufficient-evidence').length, unresolvedSignals: baselineTenRowRows.filter((row) => row.classification === 'insufficient-evidence').length, primaryRate: round4(primaryRate(baselineTenRowCounts)) },
    candidateAfter: { counts: candidateTenRowCounts, resolvedSignals: candidateTenRowRows.filter((row) => row.classification !== 'insufficient-evidence').length, unresolvedSignals: candidateTenRowRows.filter((row) => row.classification === 'insufficient-evidence').length, primaryRate: round4(primaryRate(candidateTenRowCounts)) },
    economicMarginAfter: tenRowEconomicMargin,
    economicMarginPasses: tenRowEconomicMargin >= registration.data.gates.economicMargin,
    maximumMissedOpportunityRegressionAfter: missedOpportunityFor(coverageTenRow),
    paired: tenRowPaired,
  },
  advisoryIfEvidenceAppliedConsistentlyToCandidateOutcomes: {
    candidateBefore: { counts: candidateBeforeCounts, primaryRate: round4(primaryRate(candidateBeforeCounts)) },
    candidateAfter: { counts: candidateAfterCounts, resolvedSignals: candidateAfterRows.filter((row) => row.classification !== 'insufficient-evidence').length, primaryRate: round4(candidatePrimaryAfter) },
    economicMarginAfter,
    economicMarginPasses: economicMarginAfter >= registration.data.gates.economicMargin,
    maximumMissedOpportunityRegressionAfter: missedOpportunityFor(coverageAfter),
    pairedOutcomeGatesAfter: fullPaired,
    allResolvedPairedClustersAfter: allResolvedBootstrapAfter.clusters,
    allResolvedBootstrapAfter,
    comparisonCoverageSizingUnchanged: comparisonCoverageUnchanged,
    gateStatusAfterConsistentApplication,
    pendingGates: ['maximumRefusalRate', 'maximumSubgroupOverturnRegression', 'minimumSectorSignals'],
    note: 'Advisory only: not a sealed gate audit. Applying the same ticker outcomes to the candidate rows also resolves candidate ASNA/DST/XLS. economicMargin becomes -0.0090 (still < 0.02) and the paired estimate is -0.0385 with lower95 -0.1154 (still fails). maximumMissedOpportunityRegression becomes 0.20 because CNL is supported but is not a V4 candidate signal (supported outcomes THG, MDP, CNL, DST, XLS; candidate misses THG and CNL; baseline misses THG) - it fails the 0.05 threshold. The modelMetric resolved-non-signal sensitivity is 2/28 vs 1/24 = 0.0298 and would pass. In the 10-row-only scenario (DLX, ASNA) economicMargin is -0.0530, missed-opportunity stays 0, the paired clusters are 23 with estimate -0.0364 and lower95 -0.1190, and minimumPaired passes. comparisonCoverageSizing is entry-only and unchanged (51 vs 100; shortfall -49); sector and refusal gates remain pending.',
  },
}
console.log(JSON.stringify(report, null, 2))
