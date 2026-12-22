export const V4_RELEASE_CLAIMS = Object.freeze(['research-preview', 'validated'])

/** The strongest claim the evidence supports; missing evidence never earns a stronger one. */
export function deriveV4PublicationClaim (report) {
  const evidence = {
    empiricalGatesPassed: report?.status === 'eligible-for-independent-review'
      && Array.isArray(report?.promotion?.blockers) && report.promotion.blockers.length === 0,
    tenYearSafetyMarginPassed: report?.finalHoldout?.tenYearSafetyMargin?.passed === true,
    releaseSamplePassed: report?.releaseSample?.passed === true,
    independentReviewCompleted: report?.riskBudget?.engineering?.independentApproval === true,
  }
  const validated = Object.values(evidence).every(Boolean)
  return { claim: validated ? 'validated' : 'research-preview', evidence }
}

export function publicationClaimIssue (report, claim) {
  if (!V4_RELEASE_CLAIMS.includes(claim)) return `Unknown published claim: ${claim}`
  const supported = deriveV4PublicationClaim(report)
  if (claim === 'validated' && supported.claim !== 'validated') {
    return `The published claim "${claim}" exceeds the evidence (${supported.claim} is the strongest supported claim)`
  }
  return null
}
