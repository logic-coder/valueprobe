#!/usr/bin/env node
// Read-only coverage-gap audit for the frozen 2026-12-25 prospective cohort.
// It does not change eligibility, thresholds, the artifact, or any outcome.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const COVERAGE_AUDIT_OUT = 'docs/evidence/v4-coverage-gap-2026-12-25/summary.json'
export const COVERAGE_LEDGER = 'scripts/research/v4-current-candidate-prospective-ledger-2026-12-25.json'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const read = (relative) => readFileSync(resolve(ROOT, relative), 'utf8')
const json = (relative) => JSON.parse(read(relative))
const sha = (relative) => createHash('sha256').update(read(relative)).digest('hex')
export const COMPARISON_BLOCKERS = Object.freeze(['CASH_UNAVAILABLE', 'ROUTE_UNVERIFIED', 'MODEL_DISAGREEMENT', 'CASH_BASIS_BROAD', 'TINY_PRICED_BASE', 'FUNDING_ROE_LEVEL_ONLY', 'GROWTH_EXCEEDS_FUNDING_ROE', 'PROXY_PATH', 'CASH_PROXY_UNINDEPENDENT', 'CASH_SHORTFALL'])


function monthlyIndex (date) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(date))
  return match ? Number(match[1]) * 12 + Number(match[2]) : null
}
function validIncrementalWindow (rows) {
  if (rows.length < 4 || rows.length > 6) return null
  for (let index = 1; index < rows.length; index += 1) {
    const earlier = monthlyIndex(rows[index - 1].date)
    const later = monthlyIndex(rows[index].date)
    if (earlier === null || later === null || later - earlier < 11 || later - earlier > 13) return null
  }
  if (rows.some((row) => !(row.book_value_per_share > 0) || row.eps_without_nri === null || row.eps_without_nri === undefined)) return null
  const first = rows[0]
  const last = rows.at(-1)
  const addedBook = last.book_value_per_share - first.book_value_per_share
  const addedEps = last.eps_without_nri - first.eps_without_nri
  if (!(addedBook > 0) || addedBook < first.book_value_per_share * 0.05 || !(addedEps > 0)) return null
  const value = Math.round(addedEps / addedBook * 100 * 10000) / 10000
  return value >= 2 && value <= 100 ? value : null
}
function multiWindowIncrementalRoe (annual) {
  const rows = (Array.isArray(annual) ? annual : []).filter((row) => row?.date).sort((left, right) => left.date.localeCompare(right.date)).slice(-10)
  const values = []
  for (let length = 4; length <= 6; length += 1) {
    for (let start = 0; start + length <= rows.length; start += 1) {
      const value = validIncrementalWindow(rows.slice(start, start + length))
      if (value !== null) values.push(value)
    }
  }
  return values
}
export function buildCoverageGapAudit () {
  const ledger = json(COVERAGE_LEDGER)
  const artifactText = read('public/data/intrinsic/v4.json')
  const artifact = JSON.parse(artifactText)
  const candidates = ledger.rows.map((row) => {
    const entry = artifact.entries[row.symbol]
    if (!entry) throw Error('Missing current v4 entry for ' + row.symbol)
    const blockers = (entry.warnings ?? []).filter((code) => COMPARISON_BLOCKERS.includes(code))
    const comparisonCountEligible = entry.status === 'ok' && entry.inputs?.pointEstimateAllowed === true && Number.isFinite(entry.marginOfSafety)
    return { symbol: row.symbol, status: entry.status, comparisonCountEligible, blockers, comparisonStatus: entry.comparisonStatus ?? null, tiny: blockers.includes('TINY_PRICED_BASE') }
  })
  const eligible = candidates.filter((row) => row.comparisonCountEligible)
  const nonComparable = candidates.filter((row) => row.status === 'ok' && !row.comparisonCountEligible)
  const blockerCounts = {}
  const singleBlockerCounts = {}
  const blockerCombinations = {}
  for (const row of nonComparable) {
    const block = [...row.blockers].sort()
    for (const code of block) blockerCounts[code] = (blockerCounts[code] ?? 0) + 1
    if (block.length === 1) singleBlockerCounts[block[0]] = (singleBlockerCounts[block[0]] ?? 0) + 1
    const key = block.join('+') || '(none)'
    blockerCombinations[key] = (blockerCombinations[key] ?? 0) + 1
  }
  const sortObject = (object) => Object.fromEntries(Object.entries(object).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])))
  const baseComparable = ledger.summary.baselineComparable
  const allowedLoss = ledger.summary.allowedComparisonLoss
  const needed = baseComparable - allowedLoss
  const current = eligible.length
  // Counterfactual arithmetic only: if selected warning flags no longer blocked
  // comparisonCount (everything else unchanged), how many rows could enter?
  const singleCleared = nonComparable.filter((row) => row.blockers.length === 1 && !row.comparisonStatus && !row.tiny).length
  const allNonTinyCleared = nonComparable.filter((row) => row.blockers.length > 0 && !row.comparisonStatus && !row.tiny).length
  const secondaryBlocked = nonComparable.filter((row) => row.comparisonStatus !== null).length
  const tinyBlocked = nonComparable.filter((row) => row.tiny).length
  // Arithmetic search over the non-TINY blocker classes: which complete
  // categories, if cleared, would add enough comparisonCount rows? TINY is
  // excluded because it is a price/base fact, not something evidence filling
  // can remove. This is not a proposal to waive any class.
  const classUniverse = COMPARISON_BLOCKERS.filter((code) => code !== 'TINY_PRICED_BASE')
  const classCandidates = nonComparable.filter((row) => row.blockers.length > 0 && !row.comparisonStatus && !row.tiny)
  const clearSets = []
  for (let mask = 0; mask < (1 << classUniverse.length); mask++) {
    const cleared = new Set(classUniverse.filter((_, index) => (mask >> index) & 1))
    const gain = classCandidates.filter((row) => row.blockers.every((code) => cleared.has(code))).length
    if (current + gain < needed) continue
    clearSets.push({ classes: [...cleared].sort(), gain, reached: current + gain })
  }
  const minClearClassCount = Math.min(...clearSets.map((set) => set.classes.length))
  const minimalClearSets = clearSets.filter((set) => set.classes.length === minClearClassCount).sort((left, right) => right.gain - left.gain || left.classes.join().localeCompare(right.classes.join()))

  // Prior experiment (docs/V4_EVIDENCE_COMPLETION_EXPERIMENT_2026-12-23.md)
  // proposed using the mean of at least two valid 4-6-year historical windows
  // when the latest six-year window yields no incremental ROE. Re-test that
  // rejected candidate-level data change on today's frozen cohort (screen only).
  const fundingFlagged = candidates.filter((row) => row.status === 'ok' && !row.comparisonCountEligible && row.blockers.includes('FUNDING_ROE_LEVEL_ONLY'))
  const multiWindow = fundingFlagged.map((row) => {
    const snapshot = json('public/data/' + row.symbol.replace(':', '-') + '.json')
    const values = multiWindowIncrementalRoe(snapshot.financials?.annual)
    const otherBlockers = row.blockers.filter((code) => code !== 'FUNDING_ROE_LEVEL_ONLY')
    const wouldBecomeComparable = values.length >= 2 && otherBlockers.length === 0 && !row.comparisonStatus && !row.tiny
    return { symbol: row.symbol, validWindows: values.length, wouldBecomeComparable }
  })
  const multiWindowGain = multiWindow.filter((row) => row.wouldBecomeComparable).length
  const multiWindowRoeScreen = {
    status: 'screen-only-not-implemented-not-registered',
    rule: 'If current incremental ROE is null, accept mean of at least two valid consecutive 4-6-year windows over the last 10 fiscal rows; otherwise current rules unchanged.',
    flaggedRows: fundingFlagged.length,
    rowsWithAtLeastTwoValidWindows: multiWindow.filter((row) => row.validWindows >= 2).length,
    immediateComparableGainIfOnlyFundingFlagIsCleared: multiWindowGain,
    candidateComparableAfter: current + multiWindowGain,
    stillShortOf733: Math.max(0, needed - current - multiWindowGain),
    caveat: 'Ceteris-paribus pre-read screen only; does not recompute downstream growth caps or any outcome. The prior experiment rejected this route for no validation gain; this confirms it also cannot solve current coverage.',
  }

  // Analytical screen only: a v3-anchored coverage candidate would use the
  // current v4 value where comparisonCount already permits it, and the frozen
  // v3 value otherwise. This is not implemented and not a registered candidate.
  const v3Text = read('public/data/intrinsic/v3-current.json')
  const v3 = JSON.parse(v3Text)
  const baselineSignalBySymbol = new Map(ledger.rows.map((row) => [row.symbol, row.baselineSignal]))
  const anchored = candidates.map((row) => {
    const v3Entry = v3.entries[row.symbol]
    const v4Entry = artifact.entries[row.symbol]
    const baselineComparable = v3Entry?.status === 'ok' && Number.isFinite(v3Entry.marginOfSafety)
    const usesV4 = baselineComparable && row.comparisonCountEligible
    const anchorValue = usesV4 ? v4Entry.value : v3Entry?.value
    const price = v3Entry?.price
    const margin = baselineComparable && Number.isFinite(anchorValue) && anchorValue > 0 && Number.isFinite(price) ? (anchorValue - price) / anchorValue : null
    return { symbol: row.symbol, baselineComparable, usesV4, signal: margin !== null && margin > 0 }
  })
  const anchoredSignals = anchored.filter((row) => row.signal)
  const anchoredComparisonCount = anchored.filter((row) => row.baselineComparable).length
  const anchoredScreen = {
    id: 'analytical-v3-anchored-coverage-fallback',
    status: 'screen-only-not-implemented-not-registered',
    rule: 'Use current v4.value only when current v4 comparisonCount permits it (status ok, pointEstimateAllowed, finite margin); otherwise use frozen v3.value. Candidate comparisons exist exactly where v3 comparison is valid.',
    comparisonCount: anchoredComparisonCount,
    comparisonCoverageDifference: anchoredComparisonCount - baseComparable,
    preReadComparisonCoveragePasses: anchoredComparisonCount >= needed,
    candidateSignals: anchoredSignals.length,
    baselineSignals: ledger.summary.baselineSignals,
    rowsUsingV4: anchored.filter((row) => row.usesV4).length,
    rowsUsingV3Fallback: anchored.filter((row) => row.baselineComparable && !row.usesV4).length,
    addedSignalsVsBaseline: anchoredSignals.filter((row) => baselineSignalBySymbol.get(row.symbol) !== true).map((row) => row.symbol),
    removedSignalsVsBaseline: anchored.filter((row) => baselineSignalBySymbol.get(row.symbol) === true && !row.signal).map((row) => row.symbol),
    caveat: 'Arithmetic pre-read screen only. It has no outcome, no registered protocol, no vote on suitability and no evidence of return superiority. Its coverage is achieved by using v3 for most rows, so it is a candidate-identity change, not an improvement of symmetricBlend coverage.',
  }
  // A scope screen (not a redefinition of the frozen preregistration): the
  // residual-income financial submodel may be evaluated as its own arm only
  // after a separate pre-registration. These are pre-outcome counts from the
  // frozen ledger and the current artifact.
  const prospectiveProtocol = json('scripts/research/v4-current-candidate-prospective-protocol-2026-12-25.json')
  const maximumRefusalRateGate = prospectiveProtocol.gates.maximumRefusalRate
  const maximumCoverageLossGate = prospectiveProtocol.gates.maximumCoverageLoss
  const residualRows = ledger.rows.filter((row) => artifact.entries[row.symbol].inputs?.model === 'residual')
  const residualCandidateComparable = residualRows.filter((row) => row.candidateComparable).length
  const residualBaselineComparable = residualRows.filter((row) => row.baselineComparable).length
  const residualAllowedLoss = Math.max(5, Math.ceil(residualBaselineComparable * 0.05))
  const residualCandidateOk = residualRows.filter((row) => row.v4Status === 'ok').length
  const residualBaselineOk = residualRows.filter((row) => row.v3Status === 'ok').length
  const residualCandidateSignals = residualRows.filter((row) => row.candidateSignal).length
  const residualBaselineSignals = residualRows.filter((row) => row.baselineSignal).length
  const residualRefusalRate = Math.round((residualRows.length - residualCandidateOk) / residualRows.length * 10000) / 10000
  const residualOutputDifference = Math.round(((residualCandidateOk - residualBaselineOk) / residualRows.length) * 10000) / 10000
  const residualSignalSectorCounts = {}
  for (const row of residualRows.filter((item) => item.candidateSignal)) residualSignalSectorCounts[row.sector] = (residualSignalSectorCounts[row.sector] ?? 0) + 1
  const residualMinResolved = Math.max(prospectiveProtocol.gates.minimumResolvedSignals, Math.ceil(residualCandidateSignals * (1 - prospectiveProtocol.gates.maximumUnresolvedShare)))
  const residualMaxUnresolvedAllowed = Math.floor(residualCandidateSignals * prospectiveProtocol.gates.maximumUnresolvedShare)
  // Historical development context only: this is the already-consumed 2015
  // release score, not a new outcome or a test of the 2026 submodel.
  const oldReleaseScore = json('public/research/v4-release-sample-outcome-score.json')
  const oldFinancial = oldReleaseScore.securities.filter((row) => row.industry === 'Financials')
  const oldFinancialResolved = oldFinancial.filter((row) => row.outcome?.status === 'resolved').length
  const oldFinancialUnresolved = oldFinancial.length - oldFinancialResolved
  const oldFinancialUnresolvedReasons = {}
  for (const row of oldFinancial.filter((item) => item.outcome?.status !== 'resolved')) for (const reason of row.outcome?.reasons ?? []) oldFinancialUnresolvedReasons[reason] = (oldFinancialUnresolvedReasons[reason] ?? 0) + 1
  const oldFinancialResolutionRate = oldFinancialResolved / oldFinancial.length
  let illustrativeAtLeast7Of9 = 0
  for (let k = 7; k <= 9; k += 1) { let choose = 1; for (let i = 1; i <= k; i += 1) choose = choose * (10 - i) / i; illustrativeAtLeast7Of9 += choose * oldFinancialResolutionRate ** k * (1 - oldFinancialResolutionRate) ** (9 - k) }
  const residualSubmodelScreen = {
    status: 'pre-registered-exploratory-awaiting-outcomes',
    confirmatory: false,
    inferenceClass: 'exploratory-post-hoc',
    registrationId: 'v4-residual-income-prospective-2026-12-25',
    protocolFile: 'scripts/research/v4-residual-income-prospective-protocol-2026-12-25.json',
    ledgerFile: 'scripts/research/v4-residual-income-prospective-ledger-2026-12-25.json',
    scopeRule: 'Rows in the frozen 1010 cohort whose v4 artifact has inputs.model === residual (the residual-income financial submodel); includes its refused rows.',
    outcomeResolutionHeadroom: {
      candidateSignals: residualCandidateSignals,
      minimumResolvedSignals: prospectiveProtocol.gates.minimumResolvedSignals,
      maximumUnresolvedShare: prospectiveProtocol.gates.maximumUnresolvedShare,
      minResolvedOutcomesRequired: residualMinResolved,
      maxUnresolvedSignalsAllowed: residualMaxUnresolvedAllowed,
      candidateComparableUpperBoundOnPairedClusters: Math.min(residualCandidateComparable, residualBaselineComparable),
      minimumPaired: prospectiveProtocol.gates.minimumPaired,
      candidateSignalSectorCounts: residualSignalSectorCounts,
      minimumSectorSignals: prospectiveProtocol.gates.minimumSectorSignals,
      warning: 'Outcome-dependent feasibility only: 7 of 9 candidate signals must resolve and no more than 2 may be unresolved. Current signals are 8 Financials + 1 Unclassified; stage3 needs a powered subgroup (>=5 resolved signals). This is a tight margin, not a passed outcome gate.',
      historicalFinancialOutcomeContext: {
        source: 'public/research/v4-release-sample-outcome-score.json',
        role: 'consumed-2015-release-sample-development-context-only-not-new-validation',
        sector: 'Financials',
        issuers: oldFinancial.length,
        resolved: oldFinancialResolved,
        unresolved: oldFinancialUnresolved,
        resolvedShare: Math.round(oldFinancialResolutionRate * 10000) / 10000,
        unresolvedReasons: sortObject(oldFinancialUnresolvedReasons),
        illustrativeProbabilityAtLeast7Of9IfIndependent: Math.round(illustrativeAtLeast7Of9 * 1000000) / 1000000,
        caveat: 'Different date and consumed sample; not a prediction and not evidence for the 2026 submodel outcomes. Shows adverse prior: financial-industry outcome rows were mostly unresolved because cash/lineage inputs are missing. The registered 9 signals need 7 resolved with at most 2 unresolved.',
      },
    },
    universe: residualRows.length,
    candidateStatusOk: residualCandidateOk,
    baselineStatusOk: residualBaselineOk,
    candidateComparable: residualCandidateComparable,
    baselineComparable: residualBaselineComparable,
    allowedLoss: residualAllowedLoss,
    requiredCandidateComparable: residualBaselineComparable - residualAllowedLoss,
    comparisonCoverageDifference: residualCandidateComparable - residualBaselineComparable,
    comparisonCoveragePasses: residualCandidateComparable >= residualBaselineComparable - residualAllowedLoss,
    maximumRefusalRateObserved: residualRefusalRate,
    maximumRefusalRatePasses: residualRefusalRate <= maximumRefusalRateGate,
    coverageNonInferiorityObserved: residualOutputDifference,
    coverageNonInferiorityPasses: residualOutputDifference >= -maximumCoverageLossGate,
    candidateSignals: residualCandidateSignals,
    baselineSignals: residualBaselineSignals,
    pendingOutcomeGates: ['minimumResolvedSignals', 'maximumUnresolvedShare', 'economicMargin', 'maximumMissedOpportunityRegression', 'minimumPaired', 'pairedNull', 'maximumSubgroupOverturnRegression', 'minimumSectorSignals'],
    preReadPasses: residualCandidateComparable >= residualBaselineComparable - residualAllowedLoss && residualRefusalRate <= maximumRefusalRateGate && residualOutputDifference >= -maximumCoverageLossGate,
    caveat: 'This screen started as exploratory; it is now separately pre-registered as v4-residual-income-prospective-2026-12-25. It does not change the failed 1010-row preregistration or create a validated claim; no outcome has been read.',
  }
  return {
    schemaVersion: 1,
    role: 'v4-comparison-coverage-gap-audit',
    generatedAt: '2026-12-25',
    sources: { ledger: COVERAGE_LEDGER, ledgerSha256: sha(COVERAGE_LEDGER), v3Sha256: createHash('sha256').update(v3Text).digest('hex'), v4Sha256: createHash('sha256').update(artifactText).digest('hex'), policyHash: artifact.policyHash },
    requirement: { baselineComparable: baseComparable, allowedLoss, requiredCandidateComparable: needed, currentCandidateComparable: current, shortfall: needed - current },
    nonComparableReasons: { valuedButNotComparisonCount: nonComparable.length, blockerCombinationDistribution: sortObject(blockerCombinations), blockerCounts: sortObject(blockerCounts), singleBlockerCounts: sortObject(singleBlockerCounts) },
    ceilings: {
      afterEveryCurrentSingleBlockerIsCleared: current + singleCleared,
      afterEveryNonTinyBlockedRowIsCleared: current + allNonTinyCleared,
      tinyPricedBaseBlocked: tinyBlocked,
      secondaryV3ComparisonStatusBlocked: secondaryBlocked,
      maxFurtherRowsThatMayStayBlockedAndStillPass: current + allNonTinyCleared - needed,
      rowsThatMustTurnComparableFromNonTinyBlockedPool: needed - current,
      note: 'Arithmetic ceilings only. They assume the listed flags stop blocking with all other inputs and eligibility rules unchanged; no policy change is made by this audit.',
    },
    minimalBlockerClassClearSets: { universeExcludes: ['TINY_PRICED_BASE'], minClassCount: minClearClassCount, sets: minimalClearSets, note: 'Complete-class arithmetic lower bound, not a waiver proposal or feasibility claim. Several classes overlap on most rows; no outcome was read.' },
    candidateLevelOptionScreen: anchoredScreen,
    multiWindowRoeOptionScreen: multiWindowRoeScreen,
    residualIncomeSubmodelScreen: residualSubmodelScreen,
    conclusion: {
      singleBlockerPathSufficient: current + singleCleared >= needed,
      allNonTinyPathOnlyJustSufficient: current + allNonTinyCleared >= needed,
      implication: 'Fixing all single-blocker rows still leaves the candidate short. Reaching 733 requires clearing loophole-free evidence for at least the stated share of multi-blocker rows; this is a candidate-design issue, not a one-data-gap issue.',
    },
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const audit = buildCoverageGapAudit()
  const text = JSON.stringify(audit, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (read(COVERAGE_AUDIT_OUT) !== text) throw Error('coverage-gap audit is stale; rerun without --check')
    console.log(JSON.stringify({ ok: true, requirement: audit.requirement, ceilings: audit.ceilings }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, COVERAGE_AUDIT_OUT), text)
    console.log(JSON.stringify(audit, null, 2))
  }
}
