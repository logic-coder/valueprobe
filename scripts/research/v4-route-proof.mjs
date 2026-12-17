// Same-filing statement evidence for the pre-entry industry route. This is an
// opt-in research proof: it replenishes the SIC classification only when the
// filing named by the SIC record also contains the corresponding statement line.

export const DEPOSITORY_SIC = Object.freeze([6021, 6022, 6029, 6035, 6036])
export const INSURANCE_CARRIER_SIC = Object.freeze([6311, 6321, 6324, 6331, 6351, 6361, 6399])

const OPERATING_TAGS = Object.freeze([
  'OperatingIncomeLoss',
  'SalesRevenueNet',
  'SalesRevenueGoodsNet',
  'SalesRevenueServicesNet',
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'RevenueFromContractWithCustomerIncludingAssessedTax',
  'Revenues',
])
const INSURANCE_TAGS = Object.freeze([
  'LiabilityForClaimsAndClaimsAdjustmentExpense',
  'LiabilityForFuturePolicyBenefits',
  'LiabilityForFuturePolicyBenefitsAndUnpaidClaimsAndClaimsAdjustmentExpense',
  'LiabilityForUnpaidClaimsAndClaimsAdjustmentExpenseNet',
  'ReserveForLossesAndLossAdjustmentExpenses',
])

const days = (later, earlier) => (Date.parse(later) - Date.parse(earlier)) / 86400000

/**
 * Prove the route from the same pre-entry annual filing that supplied the SIC.
 * Returns { kind, sic, accession, statements } or null.
 */
export function statementRouteProof (entry, pack, decisionAt) {
  if (!entry || !Number.isInteger(entry.sic) || !entry.filing || entry.form !== '10-K') return null
  if (!decisionAt || !(entry.filing.filed < decisionAt)) return null
  const gaap = pack?.facts?.['us-gaap']
  const match = (concept, flow) => {
    const facts = (gaap?.[concept]?.units?.USD ?? []).filter((row) => {
      const span = row.start == null ? 0 : days(row.end, row.start) + 1
      return row.accn === entry.filing.accession && row.filed === entry.filing.filed
        && row.end === entry.filing.periodEnd && (flow ? span >= 350 && span <= 378 : row.start == null)
    })
    const values = new Set(facts.map((row) => row.val))
    const [value] = values
    return values.size === 1 && Number.isFinite(value) ? value : null
  }
  const prove = (tags, flow) => tags
    .map((tag) => ({ tag, value: match(tag, flow) }))
    .filter((row) => row.value != null && (row.tag === 'OperatingIncomeLoss' || row.value > 0))
  let kind = null
  let statements = []
  if (DEPOSITORY_SIC.includes(entry.sic)) {
    statements = prove(['Deposits'], false)
    kind = 'depository-bank'
  } else if (INSURANCE_CARRIER_SIC.includes(entry.sic)) {
    statements = prove(INSURANCE_TAGS, false)
    kind = entry.sic === 6311 ? 'life-insurer' : 'insurance-carrier'
  } else if (entry.sic >= 100 && entry.sic < 6000) {
    statements = prove(OPERATING_TAGS, true)
    kind = 'operating-company'
  } else {
    return null
  }
  return statements.length ? { kind, sic: entry.sic, accession: entry.filing.accession, statements } : null
}