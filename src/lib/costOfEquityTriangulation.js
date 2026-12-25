/**
 * Compare three numbers already in the same valuation context: the policy
 * discount rate, the CAPM beta diagnostic, and the discount rate that makes
 * the model's own cash-flow path equal today's price. The last is a
 * same-context reverse solve, NOT an expected return or a market beta.
 * Its CAPM-equivalent beta is only an algebraic restatement at the current
 * risk-free rate and the same 6pp policy ERP.
 */
export const COST_OF_EQUITY_TRIANGULATION_SCHEMA_VERSION = 1
export const COST_OF_EQUITY_TRIANGULATION_METHOD = 'same-context-cost-of-capital-triangulation'

const finite = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
const round4 = (value) => finite(value) === null ? null : Math.round(value * 10_000) / 10_000

export function costOfEquityTriangulation (costDiagnostic, impliedDiscount) {
  if (!costDiagnostic) return null
  const capmCostOfEquityPct = finite(costDiagnostic.costOfEquityPct)
  if (capmCostOfEquityPct === null || !(capmCostOfEquityPct > 0)) return null
  if (!impliedDiscount || impliedDiscount.status !== 'solved') return null
  const implied = finite(impliedDiscount.pct)
  const riskFreePct = finite(costDiagnostic.riskFreePct)
  const equityRiskPremiumPct = finite(costDiagnostic.equityRiskPremiumPct)
  const policyDiscountRatePct = finite(costDiagnostic.policyDiscountRatePct)
  if (implied === null || riskFreePct === null || equityRiskPremiumPct === null || capmCostOfEquityPct === null || policyDiscountRatePct === null || !(equityRiskPremiumPct > 0)) return null
  const impliedBetaAtPrice = (implied - riskFreePct) / equityRiskPremiumPct
  if (!Number.isFinite(impliedBetaAtPrice)) return null
  return {
    schemaVersion: COST_OF_EQUITY_TRIANGULATION_SCHEMA_VERSION,
    status: 'complete',
    method: COST_OF_EQUITY_TRIANGULATION_METHOD,
    riskFreePct: round4(riskFreePct),
    equityRiskPremiumPct: round4(equityRiskPremiumPct),
    policyDiscountRatePct: round4(policyDiscountRatePct),
    capmCostOfEquityPct: round4(capmCostOfEquityPct),
    impliedDiscountRateAtPricePct: round4(implied),
    impliedMinusPolicyPp: round4(implied - policyDiscountRatePct),
    impliedMinusCapmPp: round4(implied - capmCostOfEquityPct),
    impliedBetaAtPrice: round4(impliedBetaAtPrice),
    betaBlumeAdjusted: round4(costDiagnostic.betaBlumeAdjusted),
    betaObserved: round4(costDiagnostic.betaObserved),
    relation: implied < capmCostOfEquityPct ? 'implied-below-capm' : implied > capmCostOfEquityPct ? 'implied-above-capm' : 'equal',
  }
}
