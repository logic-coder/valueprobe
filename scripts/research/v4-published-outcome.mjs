import { fullTenYearPeriods } from './v4-research-validation-lib.mjs'
import { buildTenYearOutcome } from './v4-ten-year-safety-margin.mjs'

function entryShareEvidence (company, decisionAt, entryAt) {
  const { entryShares, entrySharesSource, quoteSecurity } = company
  if (!(Number.isInteger(entryShares) && entryShares > 0) || quoteSecurity?.securityPath !== 'ordinary-common'
    || quoteSecurity.adrRatio !== 1 || !entryAt || !decisionAt) return false
  return company.baseYears.some(row => row.unitReconciled && row.fy >= Number(decisionAt.slice(0, 4)) - 1
    && row.inputEvidence.some(fact => fact.inputRole === 'ending-shares' && fact.status === 'reported'
      && fact.targetUnit === 'shares' && fact.targetValue === entryShares && fact.source === entrySharesSource
      && fact.periodEnd && fact.periodEnd <= entryAt && fact.effectiveAt && fact.effectiveAt <= decisionAt))
}

function hasSameFilingCash (row) {
  const cfo = row.inputEvidence.find(fact => fact.inputRole === 'operating-cash-flow')
  const capex = row.inputEvidence.find(fact => fact.inputRole === 'capital-expenditure')
  return Boolean(cfo?.source && cfo.source === capex?.source
    && [cfo, capex].every(fact => fact.status === 'reported' && fact.rawUnit === 'USD' && Number.isFinite(fact.rawValue)
      && fact.periodStart === row.periodStart && fact.periodEnd === row.periodEnd)
    && cfo.rawValue === row.ocf && Math.abs(capex.rawValue) === row.capex)
}

/**
 * Score reported cash only while it can be attributed to the original share.
 * The exploration panel's three-year entry eligibility belongs to its models.
 */
export function reconcilePublishedOutcome (company, { decisionAt, entryAt, discountRatePct, claimEvents = [] }) {
  const shareEvidence = entryShareEvidence(company, decisionAt, entryAt)
  const periods = fullTenYearPeriods(company.observations, entryAt)
  const cashEvidence = periods.length > 0 && periods.every(hasSameFilingCash)
  const distributions = [
    ...(company.corporateActionAttribution?.issuer?.spinOffs ?? []),
    ...claimEvents,
  ].filter(event => event.effectiveAt > entryAt && event.effectiveAt <= periods.at(-1)?.periodEnd)
  const attribute = company.corporateActionAttribution
  const claimEvidence = distributions.length === 0 && (attribute?.status === 'resolved' || attribute?.issuer?.attributionStatus === 'resolved')
  const outcome = buildTenYearOutcome({
    ...company, decisionAt, entryAt,
    status: shareEvidence && cashEvidence ? 'eligible' : 'refused',
    corporateActionAttribution: { status: claimEvidence ? 'resolved' : 'unresolved' },
  }, company.observations, discountRatePct, { requireFullDecade: true })
  return { ...outcome, ownershipEvidence: { shareEvidence, cashEvidence, claimEvidence, distributions } }
}
