import { describe, expect, it } from 'vitest'
import { buildCoverageGapAudit } from '../../scripts/research/v4-coverage-gap-audit.mjs'

describe('v4 comparison coverage-gap ceiling audit', () => {
  it('reproduces the frozen gate requirement and current shortfall', () => {
    const audit = buildCoverageGapAudit()
    expect(audit.requirement).toEqual({
      baselineComparable: 772,
      allowedLoss: 39,
      requiredCandidateComparable: 733,
      currentCandidateComparable: 164,
      shortfall: 569,
    })
    expect(audit.nonComparableReasons.valuedButNotComparisonCount).toBe(671)
    expect(audit.nonComparableReasons.blockerCombinationDistribution['(none)']).toBe(3)
    expect(audit.nonComparableReasons.singleBlockerCounts).toMatchObject({
      FUNDING_ROE_LEVEL_ONLY: 126,
      PROXY_PATH: 43,
      CASH_UNAVAILABLE: 42,
      MODEL_DISAGREEMENT: 30,
      CASH_SHORTFALL: 12,
    })
  })

  it('shows that clearing all single blockers is arithmetically insufficient', () => {
    const audit = buildCoverageGapAudit()
    const { ceilings, conclusion } = audit
    expect(ceilings.afterEveryCurrentSingleBlockerIsCleared).toBe(414)
    expect(ceilings.afterEveryNonTinyBlockedRowIsCleared).toBe(754)
    expect(ceilings.tinyPricedBaseBlocked).toBe(61)
    expect(ceilings.secondaryV3ComparisonStatusBlocked).toBe(24)
    expect(conclusion.singleBlockerPathSufficient).toBe(false)
    expect(conclusion.allNonTinyPathOnlyJustSufficient).toBe(true)
    expect(audit.minimalBlockerClassClearSets.minClassCount).toBe(6)
    expect(audit.minimalBlockerClassClearSets.sets).toEqual([{
      classes: ['CASH_PROXY_UNINDEPENDENT', 'CASH_SHORTFALL', 'CASH_UNAVAILABLE', 'FUNDING_ROE_LEVEL_ONLY', 'MODEL_DISAGREEMENT', 'PROXY_PATH'],
      gain: 574,
      reached: 738,
    }])
  })

  it('screens the v3-anchored coverage fallback without treating it as a validated candidate', () => {
    const screen = buildCoverageGapAudit().candidateLevelOptionScreen
    expect(screen.status).toBe('screen-only-not-implemented-not-registered')
    expect(screen.status).not.toContain('validated')
    expect(screen).toMatchObject({
      comparisonCount: 772,
      comparisonCoverageDifference: 0,
      preReadComparisonCoveragePasses: true,
      candidateSignals: 150,
      baselineSignals: 156,
      rowsUsingV4: 164,
      rowsUsingV3Fallback: 608,
      addedSignalsVsBaseline: ['NYSE:SYF'],
    })
    expect(screen.removedSignalsVsBaseline).toHaveLength(7)
    expect(screen.caveat).toContain('no outcome')
  })

  it('re-tests multi-window incremental ROE and rejects it as insufficient for coverage', () => {
    const screen = buildCoverageGapAudit().multiWindowRoeOptionScreen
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
    const screen = buildCoverageGapAudit().residualIncomeSubmodelScreen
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
