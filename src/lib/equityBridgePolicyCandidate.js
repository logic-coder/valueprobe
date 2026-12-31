// Candidate-only equity-bridge policy layer. It is not imported by the hashed
// v4 policy path and does not change public artifacts or signals.

export const CANDIDATE_POLICY_VERSION = 'equity-bridge-candidate-policy-0.1'

export const CANDIDATE_POLICY_RULES = Object.freeze({
  accountingBasis: 'CNINFO A-share annual reports prepared under CAS',
  goodwillNciShare: Object.freeze({
    rule: 'Under CAS, consolidated goodwill excludes goodwill attributable to NCI holders; set nciShareOfGoodwill to zero for CAS issuers with reported consolidated goodwill and reported NCI.',
    appliesTo: 'CAS',
    status: 'adopted',
    basis: [
      'CAS 20 Business Combinations: goodwill is the excess of the business-combination cost over the acquirer share of the fair value of the acquiree identifiable net assets.',
      'CAS 8 Asset Impairment application guidance, cited by the Shaanxi tax authority: goodwill reflected in consolidated financial statements excludes goodwill attributable to subsidiary NCI holders.',
    ],
    sourceUrls: [
      'https://www.asc.net.cn/Learning/RegulationContent.aspx?RegulationID=9558D13B-6E32-4070-A3D7-E5458F703D25',
      'http://wlnsrxt.shaanxi.chinatax.gov.cn:88/detail?id=960896000000000',
    ],
  }),
  intangiblesNciShare: Object.freeze({
    rule: 'No policy allocation method is adopted. The bridge continues to require nciShareOfIntangibles from an explicit primary-source disclosure or a separately approved policy.',
    status: 'unresolved',
  }),
  nciOtherEquityInstruments: Object.freeze({
    rule: 'Perpetual bonds and other equity instruments included in NCI remain within total NCI and are not reclassified as parent preferred stock or deducted from parent common equity.',
    status: 'adopted',
  }),
  shareCounts: Object.freeze({
    rule: 'Book value per share uses period-end ordinary shares. Basic and diluted EPS use reported weighted-average shares and reported dilutive adjustments. Potential shares from employee plans or convertibles are not treated as outstanding ordinary shares for book value.',
    status: 'adopted',
  }),
  separatelyPresentedLandUseRights: Object.freeze({
    rule: 'Separately presented land-use rights are added to the intangibles input for tangible-common-equity purposes, aligning them with issuers whose reported intangible assets already include land-use rights.',
    status: 'adopted',
  }),
  usGaap: Object.freeze({
    rule: 'No CAS goodwill override is applied to US issuers; US issuers retain their own source-reviewed treatment. RNR was closed by source evidence in US8 stage 5.',
    status: 'not-applicable',
  }),
})

export const CANDIDATE_POLICY_DECISIONS = Object.freeze([
  'CAS_GOODWILL_NCI_SHARE_ZERO',
  'NCI_OTHER_EQUITY_INSTRUMENTS_REMAIN_IN_NCI',
  'BOOK_VALUE_PER_SHARE_USES_PERIOD_END_SHARES',
  'EPS_USES_REPORTED_BASIC_AND_DILUTED_SHARES',
  'SEPARATELY_PRESENTED_LAND_USE_RIGHTS_ADDED_TO_INTANGIBLES',
])

export function getCandidatePolicyGoodwillNciShare (components) {
  const goodwill = components?.goodwill
  const nci = components?.noncontrollingInterest
  if (goodwill?.status !== 'reported' || typeof goodwill.value !== 'number' || goodwill.value < 0) return null
  if (nci?.status !== 'reported' || typeof nci.value !== 'number' || !(nci.value > 0)) return null
  return 0
}

export function getCandidatePolicyIntangibles (components) {
  const base = components?.intangibles
  const landUseRights = components?.landUseRights
  if (!base || landUseRights?.status !== 'reported' || typeof landUseRights.value !== 'number' || !(landUseRights.value > 0)) return base
  if (typeof base.value !== 'number') return base
  return {
    ...base,
    value: base.value + landUseRights.value,
    basis: base.basis + '+separately-presented-land-use-rights',
    policyLandUseRightsAddition: landUseRights.value,
    policyBaseValue: base.value,
  }
}

export function getCandidatePolicyAppliedDecisions (components, accountingBasis) {
  if (accountingBasis !== 'CAS') return []
  const decisions = ['NCI_OTHER_EQUITY_INSTRUMENTS_REMAIN_IN_NCI', 'BOOK_VALUE_PER_SHARE_USES_PERIOD_END_SHARES', 'EPS_USES_REPORTED_BASIC_AND_DILUTED_SHARES']
  if (getCandidatePolicyGoodwillNciShare(components) === 0) decisions.unshift('CAS_GOODWILL_NCI_SHARE_ZERO')
  if (getCandidatePolicyIntangibles(components) !== components?.intangibles) decisions.push('SEPARATELY_PRESENTED_LAND_USE_RIGHTS_ADDED_TO_INTANGIBLES')
  return decisions
}

export function getCandidatePolicyUnresolvedItems (accountingBasis, bridgeReasons) {
  const items = []
  if (bridgeReasons?.includes('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')) items.push('INTANGIBLES_NCI_ALLOCATION_POLICY_UNRESOLVED')
  if (accountingBasis !== 'CAS' && bridgeReasons?.includes('GOODWILL_NCI_ALLOCATION_UNVERIFIED')) items.push('US_GAAP_REDEEMABLE_NCI_GOODWILL_ALLOCATION_UNRESOLVED')
  if (accountingBasis !== 'CAS' && bridgeReasons?.includes('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')) items.push('US_GAAP_REDEEMABLE_NCI_INTANGIBLES_ALLOCATION_UNRESOLVED')
  return items
}
