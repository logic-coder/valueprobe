import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { V4_RESEARCH_PROTOCOL, v4ResearchProtocolHash } from './v4-research-protocol.mjs'
import { STAGE3_SUBGROUP_PROTOCOL } from './v4-stage3-subgroup.mjs'

// Exact, deterministic precheck of the ten preregistered 2013 MidCap gates.
// Reads the frozen registration, outcome preview and V4 entry replay only.
// This is an unsealed precheck, not the registered score artifact.

const INPUTS = Object.freeze({
  registration: './v4-confirmatory-preregistration-2013-midcap-v4.json',
  preview: './v4-evidence/midcap-400-v4-outcome-preview-2013.json',
  entryReplay: './v4-evidence/midcap-400-v4-entry-replay-2013.json',
  protocol: './v4-research-protocol.mjs',
  stage3: './v4-stage3-subgroup.mjs',
})
const OUTPUT_PATH = './v4-evidence/midcap-400-gate-audit-2013.json'

// Task order. Membership is asserted against the registration below.
const GATE_ORDER = Object.freeze([
  'minimumResolvedSignals',
  'maximumUnresolvedShare',
  'economicMargin',
  'maximumRefusalRate',
  'oneSidedConfidence',
  'maximumMissedOpportunityRegression',
  'maximumSubgroupOverturnRegression',
  'minimumSectorSignals',
  'comparisonCoverageSizing',
  'minimumPaired',
])
const CLASSIFICATIONS = Object.freeze(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'])

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
const round4 = (value) => finite(value) ? Math.round(Number(value) * 10000) / 10000 : null
const ratio = (numerator, denominator) => finite(numerator) && finite(denominator) && denominator !== 0 ? numerator / denominator : null

function readBytes (relativePath) {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)))
}
function readJson (relativePath) {
  const bytes = readBytes(relativePath)
  return { sha256: sha256(bytes), data: JSON.parse(bytes.toString('utf8')) }
}
function quantile (values, probability) {
  const rows = values.filter(finite).sort((left, right) => left - right)
  if (!rows.length) return null
  const position = (rows.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return rows[lower] + (rows[upper] - rows[lower]) * (position - lower)
}

// Mirrors bootstrap() in scripts/research/v4-ten-year-safety-margin.mjs exactly:
// issuer-cluster resampling, xorshift32 seeded PRNG, linear-interpolated 5th/95th quantiles.
function bootstrap (rows, statistic, options = {}) {
  const groups = new Map()
  for (const row of rows) {
    if (!groups.has(row.issuer)) groups.set(row.issuer, [])
    groups.get(row.issuer).push(row)
  }
  const values = [...groups.values()]
  if (values.length < 2) return { estimate: round4(statistic(rows)), lower95: null, upper95: null, clusters: values.length, replicates: 0, validReplicates: 0 }
  const replicates = options.replicates ?? V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin.bootstrapReplicates
  let state = (options.seed ?? V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin.bootstrapSeed) >>> 0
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

const classificationCounts = (rows) => Object.fromEntries(CLASSIFICATIONS.map((key) => [key, rows.filter((row) => row.classification === key).length]))
const gateRecord = (gate, passed, observed, threshold, assumption, extra = {}) => ({
  gate,
  passed,
  status: passed === true ? 'pass' : passed === false ? 'fail' : 'pending',
  observed,
  threshold,
  assumption,
  ...extra,
})

export function buildMidCapGateAudit () {
  const registrationRead = readJson(INPUTS.registration)
  const previewRead = readJson(INPUTS.preview)
  const entriesRead = readJson(INPUTS.entryReplay)
  const protocolSha256 = sha256(readBytes(INPUTS.protocol))
  const stage3Sha256 = sha256(readBytes(INPUTS.stage3))
  const registration = registrationRead.data
  const preview = previewRead.data
  const entries = entriesRead.data
  const thresholds = registration.gates
  const safety = V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin
  const risk = V4_RESEARCH_PROTOCOL.gates.risk

  // Input identity and frozen-threshold checks; any drift throws instead of silently rescoring.
  assert.equal(registration.role, 'v4-confirmatory-sample-preregistration')
  assert.equal(registration.status, 'registered-before-v4-scoring')
  assert.equal(registration.scored, false)
  assert.equal(registration.panelSealed, false)
  assert.equal(preview.status, 'preview-not-a-sealed-score')
  assert.equal(preview.role, 'midcap-400-v4-outcome-preview')
  assert.equal(entries.role, 'midcap-400-v4-entry-replay-before-outcome-scoring')
  assert.equal(preview.sourceSha256.registration, registrationRead.sha256)
  assert.equal(preview.sourceSha256.entryReplay, entriesRead.sha256)
  assert.deepEqual(registration.candidate, preview.candidate)
  assert.deepEqual(registration.candidate, entries.candidate)
  assert.equal(registration.universe.decisionAt, preview.decisionAt)
  assert.equal(registration.universe.decisionAt, entries.decisionAt)
  assert.equal(registration.protocol.baseProtocolHash, v4ResearchProtocolHash())
  assert.equal(registration.protocol.stage3Addendum.minimumSubgroupSize, STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize)
  assert.equal(registration.protocol.stage3Addendum.underpoweredSectorsNeutral, true)
  assert.equal(registration.protocol.stage3Addendum.allUnderpoweredRequiresOtherGates, true)

  assert.deepEqual(Object.keys(thresholds).sort(), [...GATE_ORDER].sort())
  const protocolThresholds = {
    minimumResolvedSignals: safety.minimumResolvedSignals,
    maximumUnresolvedShare: safety.maximumUnresolvedShare,
    economicMargin: safety.economicMargin,
    maximumRefusalRate: risk.maximumRefusalRate,
    oneSidedConfidence: safety.oneSidedConfidence,
    maximumMissedOpportunityRegression: safety.maximumMissedOpportunityRegression,
    maximumSubgroupOverturnRegression: safety.maximumSubgroupOverturnRegression,
    minimumSectorSignals: STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize,
    comparisonCoverageSizing: safety.comparisonCoverageSizing,
    minimumPaired: risk.minimumPaired,
  }
  for (const name of GATE_ORDER) assert.equal(thresholds[name], protocolThresholds[name], 'preregistered threshold mismatch: ' + name)
  assert.equal(safety.bootstrapSeed, 7795529)
  assert.equal(safety.bootstrapReplicates, 2000)
  assert.equal(thresholds.oneSidedConfidence + 0.05, 1)

  const v3Signal = (entry) => entry?.v3?.status === 'ok' && Number(entry?.price) > 0 && finite(entry?.v3?.value) && Number(entry.v3.value) > Number(entry.price)
  const countEntries = (fn) => entries.rows.filter(fn).length
  assert.equal(entries.rows.length, 128)
  const entryCountRecompute = {
    registeredRosterSize: registration.universe.size,
    entryRows: entries.rows.length,
    listingVerifiedRows: countEntries((row) => row.listingStatus === 'ordinary-listing-verified'),
    v3Estimates: countEntries((row) => row.v3?.status === 'ok'),
    v3PositiveSignalsWithPrice: countEntries(v3Signal),
    v3ReplayMismatches: countEntries((row) => row.v3ReplayMismatch === true),
    v4Outputs: countEntries((row) => row.status === 'ok'),
    v4PointEstimates: countEntries((row) => row.v4?.pointEstimateAllowed === true),
    v4Comparable: countEntries((row) => row.v4?.comparability === 'comparable'),
    v4Scenario: countEntries((row) => row.v4?.comparability === 'scenario'),
    v4NonComparable: countEntries((row) => row.v4?.comparability === 'non-comparable'),
    v4PositiveSignals: countEntries((row) => row.v4?.signal === true),
    pricePresentRows: countEntries((row) => Number(row.price) > 0),
    scoredIssuers: 0,
  }
  assert.deepEqual(entries.counts, entryCountRecompute)

  const entryByCik = new Map(entries.rows.map((row) => [row.cik, row]))
  assert.equal(entryByCik.size, entries.rows.length)
  const candidateRows = preview.rows
  const baselineRows = preview.baselineSignalRows
  assert.equal(candidateRows.length, preview.counts.positiveSignals)
  assert.equal(baselineRows.length, preview.baselineSignalCounts.positiveSignals)
  assert.deepEqual(
    entries.rows.filter((row) => row.v4?.signal === true).map((row) => row.cik + ':' + row.ticker).sort(),
    candidateRows.map((row) => row.cik + ':' + row.ticker).sort(),
  )
  assert.deepEqual(
    entries.rows.filter(v3Signal).map((row) => row.cik + ':' + row.ticker).sort(),
    baselineRows.map((row) => row.cik + ':' + row.ticker).sort(),
  )

  const coverage = preview.outcomeCoverage
  assert.equal(coverage.length, 100)
  assert.equal(coverage.length, preview.outcomeCoverageSummary.issuersWithAnyOutput)
  assert.deepEqual(classificationCounts(coverage), preview.outcomeCoverageSummary.classification)
  assert.equal(classificationCounts(coverage)['insufficient-evidence'], preview.outcomeCoverageSummary.unresolvedOutcomes)
  assert.equal(coverage.length - classificationCounts(coverage)['insufficient-evidence'], preview.outcomeCoverageSummary.resolvedOutcomes)
  const outputEntries = entries.rows.filter((row) => row.v3?.status === 'ok' || row.v4?.status === 'ok')
  assert.deepEqual(coverage.map((row) => row.cik).sort((a, b) => a - b), outputEntries.map((row) => row.cik).sort((a, b) => a - b))
  for (const row of coverage) {
    const entry = entryByCik.get(row.cik)
    assert.ok(entry, 'coverage row without entry: ' + row.ticker)
    assert.equal(entry.ticker, row.ticker)
    assert.equal(entry.v3?.status, 'ok')
    assert.equal(entry.v4?.status, 'ok')
  }
  const coverageByCik = new Map(coverage.map((row) => [row.cik, row]))
  for (const row of candidateRows) {
    const outcome = coverageByCik.get(row.cik)
    assert.ok(outcome, 'candidate signal without outcome coverage: ' + row.ticker)
    assert.equal(outcome.classification, row.classification)
    assert.equal(outcome.status, row.status)
    assert.equal(entryByCik.get(row.cik)?.v4?.signal, true)
  }
  for (const row of baselineRows) {
    const outcome = coverageByCik.get(row.cik)
    assert.ok(outcome, 'baseline signal without outcome coverage: ' + row.ticker)
    assert.equal(outcome.classification, row.classification)
    assert.equal(outcome.status, row.status)
    assert.equal(v3Signal(entryByCik.get(row.cik)), true)
  }

  const candidateClassification = classificationCounts(candidateRows)
  const baselineClassification = classificationCounts(baselineRows)
  assert.deepEqual(candidateClassification, preview.counts.classification)
  assert.deepEqual(baselineClassification, preview.baselineSignalCounts.classification)
  const candidateResolvedRows = candidateRows.filter((row) => row.classification !== 'insufficient-evidence')
  const candidateUnresolvedRows = candidateRows.filter((row) => row.classification === 'insufficient-evidence')
  const baselineResolvedRows = baselineRows.filter((row) => row.classification !== 'insufficient-evidence')
  const baselineUnresolvedRows = baselineRows.filter((row) => row.classification === 'insufficient-evidence')
  assert.equal(candidateResolvedRows.length, preview.counts.resolvedPositiveSignals)
  assert.equal(candidateUnresolvedRows.length, preview.counts.unresolvedPositiveSignals)
  assert.equal(baselineResolvedRows.length, preview.baselineSignalCounts.resolvedSignals)
  assert.equal(baselineUnresolvedRows.length, preview.baselineSignalCounts.unresolvedSignals)
  assert.ok(candidateRows.every((row) => (row.status === 'resolved') === (row.classification !== 'insufficient-evidence')))
  assert.ok(baselineRows.every((row) => (row.status === 'resolved') === (row.classification !== 'insufficient-evidence')))
  const positiveSignals = candidateRows.length
  const unresolvedSignals = candidateUnresolvedRows.length
  const resolvedSignals = candidateResolvedRows.length
  const unresolvedShareRaw = ratio(unresolvedSignals, positiveSignals)
  const unresolvedShare = round4(unresolvedShareRaw)
  assert.equal(unresolvedShare, preview.counts.unresolvedShare)
  const requiredResolvedSignals = Math.max(thresholds.minimumResolvedSignals, Math.ceil(positiveSignals * (1 - thresholds.maximumUnresolvedShare)))
  assert.equal(requiredResolvedSignals, preview.gatesConsidered.requiredResolvedSignals)
  assert.equal(requiredResolvedSignals, 10)
  const candidatePrimaryRateRaw = ratio(candidateClassification.overturned, candidateResolvedRows.length)
  const baselinePrimaryRateRaw = ratio(baselineClassification.overturned, baselineResolvedRows.length)
  const candidatePrimaryRate = round4(candidatePrimaryRateRaw)
  const baselinePrimaryRate = round4(baselinePrimaryRateRaw)
  assert.equal(candidatePrimaryRate, preview.preliminaryGateView.primaryRate.candidate)
  assert.equal(baselinePrimaryRate, preview.preliminaryGateView.primaryRate.baseline)
  const economicMarginRaw = baselinePrimaryRateRaw - candidatePrimaryRateRaw
  const economicMargin = round4(economicMarginRaw)
  assert.equal(economicMargin, preview.preliminaryGateView.economicMargin)

  // Missed-opportunity basis: common supported outcomes as used by the preview gate view,
  // with two alternate denominators retained as sensitivities.
  const candidateSignalCiks = new Set(candidateRows.map((row) => row.cik))
  const baselineSignalCiks = new Set(baselineRows.map((row) => row.cik))
  const supportedOutcomes = coverage.filter((row) => row.classification === 'supported')
  const candidateMissed = supportedOutcomes.filter((row) => !candidateSignalCiks.has(row.cik))
  const baselineMissed = supportedOutcomes.filter((row) => !baselineSignalCiks.has(row.cik))
  const commonOpportunityCandidateRateRaw = ratio(candidateMissed.length, supportedOutcomes.length)
  const commonOpportunityBaselineRateRaw = ratio(baselineMissed.length, supportedOutcomes.length)
  const commonOpportunityCandidateRate = round4(commonOpportunityCandidateRateRaw)
  const commonOpportunityBaselineRate = round4(commonOpportunityBaselineRateRaw)
  assert.equal(commonOpportunityCandidateRate, preview.preliminaryGateView.candidateMissedOpportunityRate)
  assert.equal(commonOpportunityBaselineRate, preview.preliminaryGateView.baselineMissedOpportunityRate)
  const commonOpportunityRegressionRaw = commonOpportunityCandidateRateRaw - commonOpportunityBaselineRateRaw
  const commonOpportunityRegression = round4(commonOpportunityRegressionRaw)
  const resolvedOutcomeCount = coverage.filter((row) => row.classification !== 'insufficient-evidence').length
  const candidateResolvedNonSignals = coverage.filter((row) => row.classification !== 'insufficient-evidence' && !candidateSignalCiks.has(row.cik))
  const baselineResolvedNonSignals = coverage.filter((row) => row.classification !== 'insufficient-evidence' && !baselineSignalCiks.has(row.cik))
  const modelMetricCandidateMissed = candidateResolvedNonSignals.filter((row) => row.classification === 'supported')
  const modelMetricBaselineMissed = baselineResolvedNonSignals.filter((row) => row.classification === 'supported')
  const modelMetricCandidateRateRaw = ratio(modelMetricCandidateMissed.length, candidateResolvedNonSignals.length)
  const modelMetricBaselineRateRaw = ratio(modelMetricBaselineMissed.length, baselineResolvedNonSignals.length)
  const modelMetricCandidateRate = round4(modelMetricCandidateRateRaw)
  const modelMetricBaselineRate = round4(modelMetricBaselineRateRaw)
  const modelMetricRegression = round4(modelMetricCandidateRateRaw - modelMetricBaselineRateRaw)

  // The published-candidate quoteComparable filter is pointEstimateAllowed=true.
  const pairedEligibleRows = coverage.filter((row) => {
    const entry = entryByCik.get(row.cik)
    return row.classification !== 'insufficient-evidence' && entry?.v3?.status === 'ok' && entry?.v4?.pointEstimateAllowed === true
  })
  assert.equal(pairedEligibleRows.length, 22)
  assert.equal(pairedEligibleRows.length, preview.preliminaryGateView.pairedOutcomeEligible)
  assert.equal(resolvedOutcomeCount, preview.preliminaryGateView.pairedOutcomeResolved)
  const strictCandidateNonSignals = pairedEligibleRows.filter((row) => !candidateSignalCiks.has(row.cik))
  const strictCandidateMissed = strictCandidateNonSignals.filter((row) => row.classification === 'supported')
  const strictCandidateRateRaw = ratio(strictCandidateMissed.length, strictCandidateNonSignals.length)
  const strictCandidateRate = round4(strictCandidateRateRaw)
  const strictCandidateMinusBaseline = round4(strictCandidateRateRaw - modelMetricBaselineRateRaw)

  const pairedRowFor = (row) => {
    const entry = entryByCik.get(row.cik)
    return {
      issuer: String(row.cik),
      ticker: row.ticker,
      baselineSignal: v3Signal(entry),
      candidateSignal: entry?.v4?.signal === true,
      classification: row.classification,
    }
  }
  const sortByIssuer = (left, right) => left.issuer.localeCompare(right.issuer)
  const pairedRows = pairedEligibleRows.map(pairedRowFor).sort(sortByIssuer)
  assert.equal(pairedRows.filter((row) => row.baselineSignal).length, 9)
  assert.equal(pairedRows.filter((row) => row.candidateSignal).length, 10)
  const pairedStatistic = (sample) => {
    const baselineSignals = sample.filter((row) => row.baselineSignal)
    const candidateSignals = sample.filter((row) => row.candidateSignal)
    const baselineRate = ratio(baselineSignals.filter((row) => row.classification === 'overturned').length, baselineSignals.length)
    const candidateRate = ratio(candidateSignals.filter((row) => row.classification === 'overturned').length, candidateSignals.length)
    return finite(baselineRate) && finite(candidateRate) ? baselineRate - candidateRate : null
  }
  const bootstrapOptions = { replicates: safety.bootstrapReplicates, seed: safety.bootstrapSeed }
  const pairedBootstrap = bootstrap(pairedRows, pairedStatistic, bootstrapOptions)
  assert.equal(pairedBootstrap.clusters, 22)
  assert.equal(pairedBootstrap.replicates, 2000)
  assert.equal(pairedBootstrap.validReplicates, 2000)
  assert.equal(pairedBootstrap.estimate, -0.0444)
  assert.equal(pairedBootstrap.lower95, -0.1389)
  assert.equal(pairedBootstrap.upper95, 0)
  const allResolvedPairRows = coverage.filter((row) => row.classification !== 'insufficient-evidence').map(pairedRowFor).sort(sortByIssuer)
  const pairedBootstrapAllResolved = bootstrap(allResolvedPairRows, pairedStatistic, bootstrapOptions)
  assert.equal(pairedBootstrapAllResolved.clusters, 34)
  assert.equal(pairedBootstrapAllResolved.replicates, 2000)

  const signalInterval = (rows) => {
    const ordered = [...rows].sort((left, right) => String(left.cik).localeCompare(String(right.cik))).map((row) => ({ issuer: String(row.cik), classification: row.classification }))
    return bootstrap(ordered, (sample) => ratio(sample.filter((row) => row.classification === 'overturned').length, sample.length), bootstrapOptions)
  }
  const candidateSignalInterval = signalInterval(candidateResolvedRows)
  const baselineSignalInterval = signalInterval(baselineResolvedRows)
  const oneSidedPass = pairedBootstrap.clusters >= thresholds.minimumPaired && pairedBootstrap.estimate > 0 && pairedBootstrap.lower95 !== null && pairedBootstrap.lower95 >= 0
  assert.equal(oneSidedPass, false)

  // Refusal accounting: the sealed denominator does not exist; compute the preview proxy
  // and the plausible alternatives so the pending record carries observable values.
  const entryRows = entries.rows.length
  const v4Outputs = countEntries((row) => row.status === 'ok')
  const nonOutputRows = entries.rows.filter((row) => row.status !== 'ok')
  const refusedRows = entries.rows.filter((row) => row.status === 'refused')
  const inputMissingRows = entries.rows.filter((row) => row.status === 'input-missing')
  const listingNotVerifiedRows = entries.rows.filter((row) => row.status === 'listing-not-verified')
  assert.equal(v4Outputs + nonOutputRows.length, entryRows)
  assert.equal(refusedRows.length + inputMissingRows.length + listingNotVerifiedRows.length, nonOutputRows.length)
  const refusalProxyRaw = ratio(nonOutputRows.length, entryRows)
  const refusalProxy = round4(refusalProxyRaw)
  assert.equal(refusalProxy, preview.preliminaryGateView.v4RefusalShareOfEntryRows)
  const listingVerifiedRows = entries.counts.listingVerifiedRows
  const refusalSensitivity = [
    { definition: 'preview conservative proxy: all non-output v4 entry rows / entryRows', numerator: nonOutputRows.length, denominator: entryRows, rate: round4(ratio(nonOutputRows.length, entryRows)) },
    { definition: 'explicit v4 status refused / entryRows', numerator: refusedRows.length, denominator: entryRows, rate: round4(ratio(refusedRows.length, entryRows)) },
    { definition: '(refused + input-missing) / entryRows', numerator: refusedRows.length + inputMissingRows.length, denominator: entryRows, rate: round4(ratio(refusedRows.length + inputMissingRows.length, entryRows)) },
    { definition: '(refused + input-missing) / listingVerifiedRows', numerator: refusedRows.length + inputMissingRows.length, denominator: listingVerifiedRows, rate: round4(ratio(refusedRows.length + inputMissingRows.length, listingVerifiedRows)) },
    { definition: 'all non-output v4 entry rows / listingVerifiedRows', numerator: nonOutputRows.length, denominator: listingVerifiedRows, rate: round4(ratio(nonOutputRows.length, listingVerifiedRows)) },
    { definition: 'all non-output v4 entry rows / registeredRosterSize', numerator: nonOutputRows.length, denominator: registration.universe.size, rate: round4(ratio(nonOutputRows.length, registration.universe.size)) },
    { definition: 'explicit v4 status refused / registeredRosterSize', numerator: refusedRows.length, denominator: registration.universe.size, rate: round4(ratio(refusedRows.length, registration.universe.size)) },
  ].map((row) => ({ ...row, passesThreshold: row.rate !== null && row.rate <= thresholds.maximumRefusalRate }))
  assert.ok(refusalSensitivity.every((row) => row.passesThreshold === true))

  // Comparison coverage: entry comparisons from the replay; unresolved sealing is a caveat.
  const baselineComparisons = entries.rows.filter((row) => row.v3?.status === 'ok' && finite(row.price) && Number(row.price) > 0).length
  const candidateComparisons = entries.rows.filter((row) => row.v4?.pointEstimateAllowed === true && finite(row.price) && Number(row.price) > 0).length
  assert.equal(baselineComparisons, 100)
  assert.equal(candidateComparisons, 51)
  assert.equal(candidateComparisons, preview.preliminaryGateView.candidatePointEstimateAllowed)
  assert.equal(baselineComparisons, preview.preliminaryGateView.baselineOutputs)
  const comparisonShortfall = candidateComparisons - baselineComparisons
  assert.equal(comparisonShortfall, preview.preliminaryGateView.comparisonShortfallProxy)
  const comparisonAllowedShortfall = Math.max(5, Math.ceil(baselineComparisons * 0.05))
  assert.equal(comparisonAllowedShortfall, preview.preliminaryGateView.comparisonAllowedShortfall)
  const comparisonPass = comparisonShortfall >= -comparisonAllowedShortfall
  assert.equal(comparisonPass, false)
  const comparisonResolvedBaseline = resolvedOutcomeCount
  const comparisonResolvedCandidate = pairedEligibleRows.length
  const comparisonResolvedAllowed = Math.max(5, Math.ceil(comparisonResolvedBaseline * 0.05))
  const comparisonResolvedShortfall = comparisonResolvedCandidate - comparisonResolvedBaseline
  const comparisonResolvedPass = comparisonResolvedShortfall >= -comparisonResolvedAllowed
  assert.equal(comparisonResolvedPass, false)

  const gates = [
    gateRecord(
      'minimumResolvedSignals',
      resolvedSignals >= thresholds.minimumResolvedSignals,
      resolvedSignals,
      thresholds.minimumResolvedSignals,
      `Candidate resolved positive signals = preview.rows with classification != insufficient-evidence = 10. The preregistered minimum is 7; the coupled unresolved-share arithmetic requires max(7, ceil(13 * (1 - 0.25))) = 10 resolved signals. Observed 10 meets both exactly. Counts reconcile with preview.counts and with the entry-replay v4.signal rows.`,
      {
        decisionRule: 'resolved positive signals >= minimumResolvedSignals',
        evidence: {
          positiveSignals,
          resolvedSignals,
          unresolvedSignals,
          candidateUnresolvedTickers: candidateUnresolvedRows.map((row) => row.ticker),
          requiredResolvedSignalsFromUnresolvedShare: requiredResolvedSignals,
          candidateClassification,
        },
      },
    ),
    gateRecord(
      'maximumUnresolvedShare',
      unresolvedShareRaw !== null && unresolvedShareRaw <= thresholds.maximumUnresolvedShare,
      unresolvedShare,
      thresholds.maximumUnresolvedShare,
      `Unresolved share = unresolved positive signals / all positive signals = 3/13 = 0.230769... (round4 0.2308), per scoreSafetyMargin modelMetrics. Passes <= 0.25 with no integer cushion: 10 resolved of 13 is the smallest resolved count satisfying <= 25% unresolved. Unresolved signal tickers: ASNA, DST, XLS.`,
      {
        decisionRule: 'unresolved positive signals / positive signals <= maximumUnresolvedShare',
        evidence: {
          positiveSignals,
          resolvedSignals,
          unresolvedSignals,
          unresolvedShareRaw,
          unresolvedTickers: candidateUnresolvedRows.map((row) => row.ticker),
          resolvedSignalsNeededAtMaximumShare: requiredResolvedSignals,
          cushionResolvedSignals: resolvedSignals - requiredResolvedSignals,
        },
      },
    ),
    gateRecord(
      'economicMargin',
      economicMarginRaw !== null && economicMarginRaw >= thresholds.economicMargin,
      economicMargin,
      thresholds.economicMargin,
      `Diagnostic formula reused from diagnosticEffectivenessGates: economicMargin = baseline.primaryRate - candidate.primaryRate, where primaryRate = overturned / resolved positive signals. Baseline 5/10 = 0.5; candidate 6/10 = 0.6; observed -0.1 < 0.02. Candidate overturn rate is 10 percentage points higher than v3.`,
      {
        decisionRule: 'baseline.primaryRate - candidate.primaryRate >= economicMargin',
        evidence: {
          baselinePrimaryRate,
          candidatePrimaryRate,
          baselineOverturned: baselineClassification.overturned,
          candidateOverturned: candidateClassification.overturned,
          baselineResolvedSignals: baselineResolvedRows.length,
          candidateResolvedSignals: candidateResolvedRows.length,
          baselineClassification,
          candidateClassification,
          economicMarginRaw,
        },
      },
    ),
    gateRecord(
      'maximumRefusalRate',
      null,
      refusalProxy,
      thresholds.maximumRefusalRate,
      `Formal refusal-rate denominator is not frozen: preview.preliminaryGateView.missingFromPrecheck lists 'formal refusal-rate denominator', and registration.universe.size=400 while the delivered entry replay has 128 entryRows. Preview proxy = all V4 non-output entry rows / entryRows = (128-100)/128 = 28/128 = 0.2188 <= 0.25. Every tested denominator also passes (explicit refused 0.1094; refused+input-missing 0.1250; non-outputs/listingVerifiedRows 0.2414; non-outputs/registeredRosterSize 0.0700). Recorded pending, not a formal pass, because the registered denominator is absent.`,
      {
        decisionRule: 'refusal rate <= maximumRefusalRate once the formal denominator is frozen',
        reason: 'formal refusal-rate denominator not fixed in the preregistration or preview; preview proxy and all tested reasonable denominators pass',
        proxyPassesThreshold: refusalProxyRaw !== null && refusalProxyRaw <= thresholds.maximumRefusalRate,
        evidence: {
          entryRows,
          v4Outputs,
          nonOutputs: nonOutputRows.length,
          refused: refusedRows.length,
          inputMissing: inputMissingRows.length,
          listingNotVerified: listingNotVerifiedRows.length,
          listingVerifiedRows,
          registeredRosterSize: registration.universe.size,
          refusalSensitivity,
          previewProxy: preview.preliminaryGateView.v4RefusalShareOfEntryRows,
        },
      },
    ),
    gateRecord(
      'oneSidedConfidence',
      oneSidedPass,
      pairedBootstrap.lower95,
      thresholds.oneSidedConfidence,
      `The preregistration supplies only the confidence level (0.95); the MidCap scoring harness is not built. Following V4_RESEARCH_PROTOCOL.gates.risk.pairedNullSizing and diagnosticEffectivenessGates.pairedNull, evaluate the one-sided 95% issuer-bootstrap lower bound on paired overturn-rate improvement (baseline primaryRate - candidate primaryRate): pass requires estimate > 0 and lower95 >= 0 (and paired clusters >= minimumPaired). Mirrored xorshift bootstrap (seed 7795529, 2000 replicates, all valid; 22 paired outcome-eligible issuers) gives estimate -0.0444 (baseline 5/9 = 0.5556 vs candidate 6/10 = 0.6000), lower95 = -0.1389, upper95 = 0. Fails. Sensitivity using all 34 both-output outcome-resolved issuers also fails: estimate -0.1, lower95 -0.25, upper95 0.`,
      {
        decisionRule: 'one-sided 95% issuer-bootstrap lower bound on paired (baseline - candidate) overturn-rate improvement >= 0 and estimate > 0',
        decisionBound: 0,
        confidenceLevel: thresholds.oneSidedConfidence,
        quantileProbability: 0.05,
        statistic: 'baseline primaryRate - candidate primaryRate among resampled paired outcome-eligible issuers',
        observedEstimate: pairedBootstrap.estimate,
        observedLower95: pairedBootstrap.lower95,
        observedUpper95: pairedBootstrap.upper95,
        evidence: {
          pairedEligibleDefinition: 'outcome resolved, baseline v3 status ok, candidate v4 pointEstimateAllowed=true (quoteComparable)',
          pairedClusters: pairedBootstrap.clusters,
          baselineSignalsInPairs: pairedRows.filter((row) => row.baselineSignal).length,
          candidateSignalsInPairs: pairedRows.filter((row) => row.candidateSignal).length,
          baselineOverturnedInPairs: pairedRows.filter((row) => row.baselineSignal && row.classification === 'overturned').length,
          candidateOverturnedInPairs: pairedRows.filter((row) => row.candidateSignal && row.classification === 'overturned').length,
          pairedBootstrap,
          sensitivityAllResolvedPairs34: pairedBootstrapAllResolved,
          seed: safety.bootstrapSeed,
          replicates: safety.bootstrapReplicates,
          validReplicates: pairedBootstrap.validReplicates,
        },
      },
    ),
    gateRecord(
      'maximumMissedOpportunityRegression',
      commonOpportunityRegressionRaw !== null && commonOpportunityRegressionRaw <= thresholds.maximumMissedOpportunityRegression,
      commonOpportunityRegression,
      thresholds.maximumMissedOpportunityRegression,
      `Common-opportunity basis matching preview.preliminaryGateView: denominator = all outcome-resolved supported outcomes in outcomeCoverage (THG, MDP; n=2); each model misses THG only (both signal MDP), so rates are 0.5 vs 0.5 and regression is 0. Using scoreSafetyMargin modelMetrics resolved-non-signal denominator (24 each), both miss rates are 1/24 = 0.0417 and regression is 0. With a strict candidate quoteComparable filter (22 paired issuers), candidate misses 0/12 vs baseline 1/24, giving regression -0.0417. All bases are <= 0.05, so pass.`,
      {
        decisionRule: 'candidate.missedOpportunityRate - baseline.missedOpportunityRate <= maximumMissedOpportunityRegression',
        evidence: {
          supportedOutcomes: supportedOutcomes.map((row) => row.ticker),
          candidateMissed: candidateMissed.map((row) => row.ticker),
          baselineMissed: baselineMissed.map((row) => row.ticker),
          commonOpportunityCandidateRate,
          commonOpportunityBaselineRate,
          commonOpportunityRegressionRaw,
          modelMetricSensitivity: {
            candidateResolvedNonSignals: candidateResolvedNonSignals.length,
            baselineResolvedNonSignals: baselineResolvedNonSignals.length,
            candidateMissed: modelMetricCandidateMissed.map((row) => row.ticker),
            baselineMissed: modelMetricBaselineMissed.map((row) => row.ticker),
            candidateRate: modelMetricCandidateRate,
            baselineRate: modelMetricBaselineRate,
            regression: modelMetricRegression,
          },
          strictQuoteComparableSensitivity: {
            candidateResolvedNonSignals: strictCandidateNonSignals.length,
            candidateMissed: strictCandidateMissed.map((row) => row.ticker),
            candidateRate: strictCandidateRate,
            baselineRate: modelMetricBaselineRate,
            regression: strictCandidateMinusBaseline,
          },
        },
      },
    ),
    gateRecord(
      'maximumSubgroupOverturnRegression',
      null,
      null,
      thresholds.maximumSubgroupOverturnRegression,
      `Stage3 subgroup gate needs per-sector and leave-one-sector-out candidateResolvedSignals and primaryRateRegression = candidate.primaryRate - baseline.primaryRate. No frozen industry/sector map exists in the registration, preview, V4 entry replay, or other MidCap evidence files. Stage3 addendum sets minimumSubgroupSize=5, underpoweredSectorsNeutral=true, allUnderpoweredRequiresOtherGates=true. Aggregate only: 10 candidate resolved signals and 10 baseline resolved signals; the sector split is not computable, so pending.`,
      {
        decisionRule: 'every powered sector and leave-one-sector-out cell has candidateResolvedSignals >= 5 and primaryRateRegression <= 0.05, subject to underpowered-sector neutrality',
        reason: 'frozen sector/industry map missing; per-sector and leave-one-sector-out primary rates cannot be computed',
        missingInput: 'frozen stage3 sector/industry map for the 128 entry rows',
        evidence: {
          sectorMapAvailable: false,
          minimumSubgroupSize: STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize,
          underpoweredSectorsNeutral: registration.protocol.stage3Addendum.underpoweredSectorsNeutral,
          allUnderpoweredRequiresOtherGates: registration.protocol.stage3Addendum.allUnderpoweredRequiresOtherGates,
          aggregateCandidateResolvedSignals: resolvedSignals,
          aggregateBaselineResolvedSignals: baselineResolvedRows.length,
        },
      },
    ),
    gateRecord(
      'minimumSectorSignals',
      null,
      null,
      thresholds.minimumSectorSignals,
      `minimumSectorSignals threshold 5 is interpreted from the stage3 addendum as every sector and every leave-one-sector-out cell needing at least 5 candidate resolved signals (underpowered cells neutral; all-underpowered defers to other gates). The frozen sector/industry map is missing, so per-cell counts cannot be computed (aggregate candidate resolved signals = 10). Pending. With 10 resolved signals total, only a two-sector 5/5 partition could satisfy both sector and leave-one-sector-out cells, but partition membership is unknown.`,
      {
        decisionRule: 'each sector and each leave-one-sector-out cell has candidateResolvedSignals >= minimumSectorSignals',
        reason: 'frozen sector/industry map missing; per-sector and leave-one-sector-out candidate resolved signal counts cannot be computed',
        missingInput: 'frozen stage3 sector/industry map for the 128 entry rows',
        evidence: {
          sectorMapAvailable: false,
          aggregateCandidateResolvedSignals: resolvedSignals,
          minimumSubgroupSize: STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize,
          note: '10 resolved candidate signals permit a passing sector/leave-one-out layout only if the map is exactly two sectors with 5 and 5 candidate resolved signals.',
        },
      },
    ),
    gateRecord(
      'comparisonCoverageSizing',
      comparisonPass,
      comparisonShortfall,
      thresholds.comparisonCoverageSizing,
      `Threshold string interpreted per V4_RESEARCH_PROTOCOL gates.risk.safetyMargin and diagnosticEffectivenessGates comparisonCoverageNonInferiority: candidateComparisons >= baselineComparisons - max(5, ceil(5% * baselineComparisons)). Candidate comparison count = v4.pointEstimateAllowed=true entries (51); baseline comparisons = v3.status ok entries with quote (100); allowed shortfall = max(5, ceil(0.05 * 100)) = 5, so minimum candidate = 95; observed shortfall = 51 - 100 = -49 -> FAIL. Sensitivity using outcome-resolved pairs (candidate 22 vs baseline 34; allowed 5; shortfall -12) also fails. These are entry-replay comparisons, not a sealed score.`,
      {
        decisionRule: 'candidate comparisons >= baseline comparisons - max(5, ceil(0.05 * baseline comparisons))',
        derivedThreshold: {
          baselineComparisons,
          allowedShortfall: comparisonAllowedShortfall,
          minimumCandidateComparisons: baselineComparisons - comparisonAllowedShortfall,
        },
        evidence: {
          candidateComparisons,
          baselineComparisons,
          shortfall: comparisonShortfall,
          allowedShortfall: comparisonAllowedShortfall,
          resolvedPairsSensitivity: {
            candidateComparisons: comparisonResolvedCandidate,
            baselineComparisons: comparisonResolvedBaseline,
            allowedShortfall: comparisonResolvedAllowed,
            shortfall: comparisonResolvedShortfall,
            passes: comparisonResolvedPass,
          },
        },
      },
    ),
    gateRecord(
      'minimumPaired',
      pairedEligibleRows.length >= thresholds.minimumPaired,
      pairedEligibleRows.length,
      thresholds.minimumPaired,
      `Paired cluster count = issuers with outcome resolved, baseline v3 output ok, and candidate pointEstimateAllowed=true (quoteComparable) = 22, matching preview.preliminaryGateView.pairedOutcomeEligible. Threshold 20 -> pass. Relaxing to all 34 both-output outcome-resolved issuers also passes (34 >= 20). Candidate resolved signals 10 all lie in the 22; baseline resolved signals in the 22 = 9 (DECK is excluded because candidate is scenario).`,
      {
        decisionRule: 'paired issuer count >= minimumPaired',
        evidence: {
          pairedClusters: pairedEligibleRows.length,
          pairedOutcomeResolvedAll: resolvedOutcomeCount,
          candidateResolvedSignalsInPairs: pairedRows.filter((row) => row.candidateSignal).length,
          baselineResolvedSignalsInPairs: pairedRows.filter((row) => row.baselineSignal).length,
          excludedBaselineResolvedSignalTickers: baselineResolvedRows.filter((row) => !pairedEligibleRows.some((candidate) => candidate.cik === row.cik)).map((row) => row.ticker),
          pairTickers: pairedRows.map((row) => row.ticker),
        },
      },
    ),
  ]

  const passedGates = gates.filter((gate) => gate.passed === true).map((gate) => gate.gate)
  const failedGates = gates.filter((gate) => gate.passed === false).map((gate) => gate.gate)
  const pendingGates = gates.filter((gate) => gate.passed === null).map((gate) => gate.gate)
  const formalGoSupported = failedGates.length === 0 && pendingGates.length === 0

  const report = {
    schemaVersion: 1,
    role: 'midcap-400-v4-gate-audit-precheck',
    status: 'unsealed-precheck-not-the-registered-score',
    generatedBy: 'scripts/research/v4-midcap-gate-audit.mjs',
    registrationId: registration.registrationId,
    registeredAt: registration.registeredAt,
    decisionAt: registration.universe.decisionAt,
    candidate: registration.candidate,
    baseline: registration.baseline,
    sourceSha256: {
      registration: registrationRead.sha256,
      preview: previewRead.sha256,
      entryReplay: entriesRead.sha256,
      baseProtocol: protocolSha256,
      stage3Subgroup: stage3Sha256,
    },
    previewDeclaredSourceSha256: preview.sourceSha256,
    inputIntegrity: {
      registrationHashMatchesPreview: true,
      entryReplayHashMatchesPreview: true,
      candidateMatchesAcrossInputs: true,
      decisionAtMatchesAcrossInputs: true,
      thresholdsMatchFrozenProtocol: true,
      previewCountsReconcile: true,
      entryReplayCountsReconcile: true,
      coverageCountsReconcile: true,
      pairedEligibleReconciles: true,
    },
    preregisteredThresholds: thresholds,
    thresholdIntegrity: {
      gateNamesMatchRegistration: true,
      thresholdsMatchFrozenProtocol: true,
      baseProtocolHash: registration.protocol.baseProtocolHash,
      currentProtocolHash: v4ResearchProtocolHash(),
      stage3MinimumSubgroupSize: STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize,
    },
    universeCaveat: {
      registeredUniverseSize: registration.universe.size,
      entryReplayRows: entries.rows.length,
      quotePresentRows: entries.counts.pricePresentRows,
      v3Estimates: entries.counts.v3Estimates,
      v4Outputs: entries.counts.v4Outputs,
      v4PointEstimates: entries.counts.v4PointEstimates,
      v4PositiveSignals: entries.counts.v4PositiveSignals,
      note: 'All entry-derived gates use the 128-row delivered V4 entry replay; registration.universe.size is 400. The remaining 272 registered holdings are absent from the entry replay and preview, so denominator-dependent gates are conditional on the delivered 128-row ledger. The registration is unscored and the preview is unsealed.',
    },
    methodology: {
      primaryRate: 'overturned / (overturned + supported + continuation-dependent), evaluated on resolved positive signals',
      unresolvedShare: 'unresolved positive signals / all positive signals (scoreSafetyMargin modelMetrics)',
      economicMargin: 'baseline.primaryRate - candidate.primaryRate (diagnosticEffectivenessGates)',
      pairedBootstrap: 'existing V4 safety-margin bootstrap: issuer-cluster resampling with replacement, xorshift32, linear-interpolated 5th/95th quantiles, seed 7795529, 2000 replicates',
      missedOpportunity: 'common supported-opportunity denominator as in preview.preliminaryGateView, with resolved-non-signal and strict-quoteComparable sensitivities recorded',
      comparisonCoverage: 'candidate comparison count = v4 pointEstimateAllowed=true entries; baseline comparisons = v3 status ok entries with quote',
      sectorSubgroup: 'v4-stage3-subgroup.mjs protocol: minimumSubgroupSize 5, underpowered sectors neutral, all-underpowered defers to other gates; frozen sector map absent',
    },
    gates,
    pairedBootstrap: {
      statistic: 'baseline primaryRate - candidate primaryRate among resampled paired outcome-eligible issuers',
      eligibleDefinition: 'outcome resolved, baseline v3 status ok, candidate v4 pointEstimateAllowed=true (quoteComparable)',
      seed: safety.bootstrapSeed,
      replicates: safety.bootstrapReplicates,
      confidence: thresholds.oneSidedConfidence,
      pairCount: pairedRows.length,
      pairs: pairedRows,
      primary: pairedBootstrap,
      sensitivityAllResolvedPairs34: pairedBootstrapAllResolved,
    },
    supportingDiagnostics: {
      signalOverturnIntervals: {
        definition: 'two-sided 90% percentile interval (5th, 95th percentiles) from the same bootstrap, mirroring scoreSafetyMargin.signalInterval; not a preregistered gate',
        candidate: { ...candidateSignalInterval, rate: candidatePrimaryRate, resolvedSignals: resolvedSignals },
        baseline: { ...baselineSignalInterval, rate: baselinePrimaryRate, resolvedSignals: baselineResolvedRows.length },
      },
    },
    previewAssumptions: preview.assumptions,
    caveats: [
      'Unsealed precheck: registration.panelSealed=false, registration.scored=false, preview.status=preview-not-a-sealed-score; none of these values is the registered score artifact.',
      'Entry coverage: registration.universe.size=400 but the delivered V4 entry replay has 128 rows (all quote-ready). The other 272 registered holdings are absent from this replay and preview; entry-derived gates (especially refusal and comparison coverage) are conditional on the 128-row ledger.',
      'No frozen sector/industry map exists for the MidCap entry rows, so maximumSubgroupOverturnRegression and minimumSectorSignals remain pending.',
      'The formal refusal-rate denominator is not fixed: the preview calls 28/128 a proxy. Every plausible denominator tested gives <= 0.25, but maximumRefusalRate is recorded pending rather than as a formal pass.',
      'oneSidedConfidence is interpreted as the diagnostic pairedNull one-sided 95% issuer-bootstrap lower bound on the paired overturn-rate improvement; the MidCap-specific scoring harness does not exist yet.',
      'Outcome-dependent gates inherit the preview assumptions: entryShares uses the latest pre-entry dei EntityCommonStockSharesOutstanding and split/attribution review is not complete; corporateActionAttribution is treated as resolved for preview (ENDP, JNS, MDP claim paths only); other M&A/successor claim paths remain unresolved; MDP terminal claim compares price to explicit PV only.',
    ],
    summary: {
      verdict: formalGoSupported ? 'full-go-supported-by-precheck' : 'not-full-go',
      formalGoSupported,
      gatesTotal: gates.length,
      evaluatedCount: passedGates.length + failedGates.length,
      passedCount: passedGates.length,
      failedCount: failedGates.length,
      pendingCount: pendingGates.length,
      passedGates,
      failedGates,
      pendingGates,
      blockingReasons: [
        'economicMargin = -0.1 < 0.02 (baseline primaryRate 0.5, candidate 0.6)',
        'oneSidedConfidence paired bootstrap: estimate -0.0444, lower95 -0.1389 < 0',
        'comparisonCoverageSizing: shortfall -49 vs allowed shortfall 5 (51 candidate point-estimate comparisons vs 100 baseline comparisons; minimum 95)',
      ],
      unresolvedDefinitions: [
        'maximumRefusalRate: formal refusal-rate denominator not frozen; preview proxy 0.2188 and all tested denominators pass',
        'maximumSubgroupOverturnRegression: frozen sector map missing',
        'minimumSectorSignals: frozen sector map missing',
      ],
    },
  }

  return report
}

export function renderMidCapGateAudit () {
  return JSON.stringify(buildMidCapGateAudit(), null, 2) + '\n'
}

if (process.argv[1]?.endsWith('v4-midcap-gate-audit.mjs')) {
  const content = renderMidCapGateAudit()
  const outputPath = fileURLToPath(new URL(OUTPUT_PATH, import.meta.url))
  if (process.argv.includes('--check')) {
    assert.equal(readFileSync(outputPath, 'utf8'), content, 'MidCap gate-audit artifact is not the deterministic output of v4-midcap-gate-audit.mjs')
  } else {
    writeFileSync(outputPath, content)
  }
  const report = JSON.parse(content)
  console.log(JSON.stringify({ output: OUTPUT_PATH, summary: report.summary, gates: report.gates.map((gate) => ({ gate: gate.gate, passed: gate.passed, observed: gate.observed, threshold: gate.threshold })) }, null, 2))
}
