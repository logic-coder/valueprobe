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
