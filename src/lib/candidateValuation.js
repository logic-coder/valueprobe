import { officialGrowth } from './assumptions'

export const CANDIDATE_POLICY = Object.freeze({
  version: 'payout-unknown-stress-v1',
  missingPayoutGrowthCapPct: 4,
  promoted: false,
})

export function candidateGrowth ({ growth10, growth5, hasPositiveBase = false, sustainableGrowth, payoutRatio, financial = false } = {}) {
  const official = officialGrowth({ growth10, growth5, hasPositiveBase, sustainableGrowth, financial })
  if (official.adopted == null) return official
  if (financial || payoutRatio != null) return official
  return {
    ...official,
    adopted: Math.min(official.adopted, CANDIDATE_POLICY.missingPayoutGrowthCapPct),
    reason: official.adopted > CANDIDATE_POLICY.missingPayoutGrowthCapPct ? 'payout-unknown-stress' : official.reason,
    retentionBound: official.adopted > CANDIDATE_POLICY.missingPayoutGrowthCapPct,
    stressOnly: true,
  }
}
