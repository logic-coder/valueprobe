import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCoverageGapAudit } from '../../scripts/research/v4-coverage-gap-audit.mjs'

// The exact screens and the 2026-12-25 summary belong to the frozen baseline.
// Use its artifact bytes so publication withholding does not rewrite the
// historical screen or force the evidence to track today's publication state.
const baselineText = (path) => readFileSync('scripts/research/baseline-2026-12-29/files/' + path, 'utf8')
const audit = () => buildCoverageGapAudit({
  artifactText: baselineText('public/data/intrinsic/v4.json'),
  v3Text: baselineText('public/data/intrinsic/v3-current.json'),
})

describe('v4 comparison coverage-gap ceiling audit', () => {
  it('reproduces the frozen gate requirement and current shortfall', () => {
    const result = audit()
    expect(result.requirement).toMatchObject({ baselineComparable: 772, allowedLoss: 39, requiredCandidateComparable: 733 })
    expect(result.requirement.shortfall).toBe(result.requirement.requiredCandidateComparable - result.requirement.currentCandidateComparable)
    const reasons = result.nonComparableReasons
    expect(reasons.valuedButNotComparisonCount).toBeGreaterThan(0)
    expect(Object.values(reasons.blockerCombinationDistribution).reduce((sum, count) => sum + count, 0)).toBe(reasons.valuedButNotComparisonCount)
    expect(Object.values(reasons.singleBlockerCounts).reduce((sum, count) => sum + count, 0)).toBeLessThanOrEqual(reasons.valuedButNotComparisonCount)
    expect(reasons.singleBlockerCounts.FUNDING_ROE_LEVEL_ONLY).toBeGreaterThan(0)
  })

  it('shows that clearing all single blockers is arithmetically insufficient', () => {
    const result = audit()
    const { ceilings, conclusion, requirement, minimalBlockerClassClearSets } = result
    expect(ceilings.afterEveryCurrentSingleBlockerIsCleared).toBeLessThan(requirement.requiredCandidateComparable)
    expect(ceilings.afterEveryNonTinyBlockedRowIsCleared).toBeGreaterThanOrEqual(requirement.requiredCandidateComparable)
    expect(ceilings.tinyPricedBaseBlocked).toBeGreaterThanOrEqual(0)
    expect(ceilings.secondaryV3ComparisonStatusBlocked).toBeGreaterThanOrEqual(0)
    expect(conclusion.singleBlockerPathSufficient).toBe(false)
    expect(conclusion.allNonTinyPathOnlyJustSufficient).toBe(true)
    expect(conclusion.singleBlockerPathSufficient).toBe(ceilings.afterEveryCurrentSingleBlockerIsCleared >= requirement.requiredCandidateComparable)
    expect(conclusion.allNonTinyPathOnlyJustSufficient).toBe(ceilings.afterEveryNonTinyBlockedRowIsCleared >= requirement.requiredCandidateComparable)
    expect(ceilings.maxFurtherRowsThatMayStayBlockedAndStillPass).toBe(ceilings.afterEveryNonTinyBlockedRowIsCleared - requirement.requiredCandidateComparable)
    expect(ceilings.rowsThatMustTurnComparableFromNonTinyBlockedPool).toBe(requirement.requiredCandidateComparable - requirement.currentCandidateComparable)
    expect(minimalBlockerClassClearSets.minClassCount).toBeGreaterThan(0)
    expect(minimalBlockerClassClearSets.sets.length).toBeGreaterThan(0)
    for (const set of minimalBlockerClassClearSets.sets) {
      expect(set.classes).toHaveLength(minimalBlockerClassClearSets.minClassCount)
      expect(set.reached).toBeGreaterThanOrEqual(requirement.requiredCandidateComparable)
    }
  })

  it('screens the v3-anchored coverage fallback without treating it as a validated candidate', () => {
    const screen = audit().candidateLevelOptionScreen
    expect(screen.status).toBe('screen-only-not-implemented-not-registered')
    expect(screen.status).not.toContain('validated')
    expect(screen).toMatchObject({
      comparisonCount: 772,
      comparisonCoverageDifference: 0,
      preReadComparisonCoveragePasses: true,
      baselineSignals: 156,
    })
    expect(screen.rowsUsingV4 + screen.rowsUsingV3Fallback).toBe(screen.comparisonCount)
    expect(screen.candidateSignals).toBeGreaterThanOrEqual(0)
    expect(Array.isArray(screen.addedSignalsVsBaseline)).toBe(true)
    expect(Array.isArray(screen.removedSignalsVsBaseline)).toBe(true)
    expect(screen.caveat).toContain('no outcome')
  })

  it('re-tests multi-window incremental ROE and rejects it as insufficient for coverage', () => {
    const screen = audit().multiWindowRoeOptionScreen
    expect(screen.status).toBe('screen-only-not-implemented-not-registered')
    expect(screen).toMatchObject({
      flaggedRows: 297,
      rowsWithAtLeastTwoValidWindows: 132,
      immediateComparableGainIfOnlyFundingFlagIsCleared: 56,
      candidateComparableAfter: 220,
      stillShortOf733: 513,
    })
    expect(screen.caveat).toContain('does not recompute')
  })

  it('finds the residual-income financial submodel passes all observable pre-read gates but is not a claim', () => {
    const screen = audit().residualIncomeSubmodelScreen
    expect(screen.status).toBe('pre-registered-exploratory-awaiting-outcomes')
    expect(screen.confirmatory).toBe(false)
    expect(screen.inferenceClass).toBe('exploratory-post-hoc')
    expect(screen.registrationId).toBe('v4-residual-income-prospective-2026-12-25')
    expect(screen.outcomeResolutionHeadroom).toMatchObject({
      candidateSignals: 9,
      minResolvedOutcomesRequired: 7,
      maxUnresolvedSignalsAllowed: 2,
      candidateComparableUpperBoundOnPairedClusters: 56,
      minimumPaired: 20,
      candidateSignalSectorCounts: { Financials: 8, Unclassified: 1 },
      minimumSectorSignals: 5,
    })
    expect(screen.outcomeResolutionHeadroom.warning).toContain('7 of 9')
    expect(screen.outcomeResolutionHeadroom.historicalFinancialOutcomeContext).toMatchObject({
      role: 'consumed-2015-release-sample-development-context-only-not-new-validation',
      issuers: 47,
      resolved: 9,
      unresolved: 38,
      resolvedShare: 0.1915,
      illustrativeProbabilityAtLeast7Of9IfIndependent: 0.000236,
    })
    expect(screen.outcomeResolutionHeadroom.historicalFinancialOutcomeContext.caveat).toContain('not a prediction')
    expect(screen).toMatchObject({
      universe: 71,
      candidateStatusOk: 56,
      baselineStatusOk: 56,
      candidateComparable: 56,
      baselineComparable: 56,
      allowedLoss: 5,
      requiredCandidateComparable: 51,
      comparisonCoverageDifference: 0,
      comparisonCoveragePasses: true,
      maximumRefusalRateObserved: 0.2113,
      maximumRefusalRatePasses: true,
      coverageNonInferiorityObserved: 0,
      coverageNonInferiorityPasses: true,
      candidateSignals: 9,
      baselineSignals: 8,
      preReadPasses: true,
    })
    expect(screen.caveat).toContain('does not change the failed 1010-row')
  })
})
