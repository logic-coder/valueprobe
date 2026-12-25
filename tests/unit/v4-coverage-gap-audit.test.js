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
})
