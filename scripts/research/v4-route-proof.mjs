// Same-filing statement evidence for the pre-entry industry route. This is an
// opt-in research proof: it replenishes the SIC classification only when the
// filing named by the SIC record also contains the corresponding statement line.

export const DEPOSITORY_SIC = Object.freeze([6021, 6022, 6029, 6035, 6036, 6141])
export const INSURANCE_CARRIER_SIC = Object.freeze([6311, 6321, 6324, 6331, 6351, 6361, 6399])
export const BROKER_DEALER_SIC = Object.freeze([6211])
export const REIT_SIC = 6798

const OPERATING_TAGS = Object.freeze([
  'OperatingIncomeLoss',
  'SalesRevenueNet',
  'SalesRevenueGoodsNet',
  'SalesRevenueServicesNet',
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'RevenueFromContractWithCustomerIncludingAssessedTax',
  'Revenues',
])
const DEPOSIT_TAGS = Object.freeze([
  'Deposits',
  'DepositsDomestic',
  'InterestBearingDepositLiabilities',
  'InterestBearingDepositLiabilitiesDomestic',
])
const DEPOSIT_FLOW_TAGS = Object.freeze(['InterestExpenseDeposits', 'InterestExpenseDomesticDeposits'])
const INSURANCE_TAGS = Object.freeze([
  'LiabilityForClaimsAndClaimsAdjustmentExpense',
  'LiabilityForFuturePolicyBenefits',
  'LiabilityForFuturePolicyBenefitsAndUnpaidClaimsAndClaimsAdjustmentExpense',
  'LiabilityForUnpaidClaimsAndClaimsAdjustmentExpenseNet',
  'ReserveForLossesAndLossAdjustmentExpenses',
  'ReinsuranceRecoverableForUnpaidClaimsAndClaimsAdjustments',
])
const BROKER_TAGS = Object.freeze([
  'BrokerageCommissionsRevenue',
  'RevenuesNetOfInterestExpense',
  'InterestAndDividendIncomeOperating',
])
const MORTGAGE_REIT_TAGS = Object.freeze([
  'MortgageBackedSecuritiesAvailableForSaleFairValueDisclosure',
  'FinancialInstrumentsOwnedMortgagesMortgageBackedAndAssetBackedSecuritiesAtFairValue',
  'MortgageLoansOnRealEstateCarryingAmountOfMortgages',
  'InterestAndFeeIncomeLoansCommercialAndResidentialRealEstate',
  'GainLossOnSalesOfMortgageBackedSecuritiesMBS',
  'InterestIncomeSecuritiesMortgageBacked',
  'PaymentsToAcquireMortgageServicingRightsMSR',
  'ProceedsFromSaleOfMortgageLoansHeldForSale',
  'SecuritiesSoldUnderAgreementsToRepurchaseCollateralRightToReclaimSecurities',
  'OtherRealEstate',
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
        && (flow ? span >= 350 && span <= 378 : row.start == null)
    })
    // A filing may carry the primary period and comparative periods; the
    // latest annual period it reports still proves the route. Require a unique
    // value at that latest period.
    const latestEnd = facts.map((row) => row.end).filter(Boolean).sort().at(-1)
    if (!latestEnd) return null
    const values = new Set(facts.filter((row) => row.end === latestEnd).map((row) => row.val))
    const [value] = values
    return values.size === 1 && Number.isFinite(value) ? value : null
  }
  const prove = (tags, flow) => tags
    .map((tag) => ({ tag, value: match(tag, flow) }))
    .filter((row) => row.value != null && (row.tag === 'OperatingIncomeLoss' || row.value > 0))
  let kind = null
  let financial = false
  let statements = []
  if (DEPOSITORY_SIC.includes(entry.sic)) {
    statements = prove(DEPOSIT_TAGS, false).concat(prove(DEPOSIT_FLOW_TAGS, true))
    kind = 'depository-bank'
    financial = true
  } else if (INSURANCE_CARRIER_SIC.includes(entry.sic)) {
    statements = prove(INSURANCE_TAGS, false)
    kind = entry.sic === 6311 ? 'life-insurer' : 'insurance-carrier'
    financial = true
  } else if (entry.sic === REIT_SIC) {
    statements = prove(OPERATING_TAGS, true)
    if (statements.length) {
      kind = 'reit-equity'
    } else {
      statements = prove(MORTGAGE_REIT_TAGS, false).concat(prove(MORTGAGE_REIT_TAGS, true))
      kind = 'mortgage-reit'
      financial = statements.length > 0
    }
  } else if ((entry.sic >= 100 && entry.sic < 6000) || (entry.sic >= 7000 && entry.sic < 9000)) {
    statements = prove(OPERATING_TAGS, true)
    kind = 'operating-company'
  } else if (BROKER_DEALER_SIC.includes(entry.sic)) {
    statements = prove(BROKER_TAGS, true)
    kind = 'broker-dealer'
    financial = true
  } else {
    return null
  }
  return statements.length ? { kind, sic: entry.sic, financial, accession: entry.filing.accession, statements } : null
}
