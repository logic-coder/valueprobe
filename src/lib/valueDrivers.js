// Professional value-driver diagnostics for the v4 owner-funding-consistent path.
// These are disclosure/audit fields: they never feed the headline value or eligibility.
// They make explicit two questions a valuation professional always asks:
//   1) how much of the value survives zero growth (a zero-growth counterfactual), and
//   2) what growth or return would be needed to justify the market price?
import { runValuation, runReverse } from './valuationContext.js'

const round2 = (value) => Math.round(value * 100) / 100
const finite = (value) => Number.isFinite(Number(value)) && value !== null && value !== ''

/**
 * Try to solve for the discount rate at which the same modelled cash-flow path
 * equals today's price. This is an IRR-like diagnostic of the model's expected
 * distributions, not a forecast of stock return and not a probability. It is
 * only reported when a root exists inside the model's path-preserving domain
 * (effective terminal growth is uncapped there).
 */
export function valueDriverImpliedDiscountRate (context, price) {
  if (!context || context.valuationPath !== 'owner-funding-consistent') return null
  const target = Number(price)
  if (!(target > 0) || !(context.terminalGrowthRate >= 0)) return null
  const at = (rate) => {
    const priced = runValuation({ ...context, discountRate: rate })
    return priced.status === 'ok' ? priced.rawValue : null
  }
  // runValuation enforces effective gT <= discountRate - 2. Below that boundary
  // it changes the path (terminal growth gets capped), so a root below it is
  // not an IRR of the same cash-flow path. Search only inside the path-preserving
  // domain; there is no upper institutional cap for an IRR diagnostic.
  const low = Math.max(context.terminalGrowthRate + 2, 0.01)
  const lowValue = at(low)
  if (lowValue === null) return { status: 'not-bracketed-in-model-domain', pct: null }
  if (Math.abs(lowValue - target) <= 1e-9 * target) return { status: 'solved', pct: Math.ceil(low * 10000) / 10000 }
  if (lowValue < target) return { status: 'not-bracketed-in-model-domain', pct: null }
  let high = Math.max(30, context.discountRate * 2)
  let highValue = at(high)
  while (highValue !== null && highValue > target && high < 1e7) {
    high *= 2
    highValue = at(high)
  }
  if (highValue === null || highValue > target) return { status: 'not-bracketed-in-model-domain', pct: null }
  if (Math.abs(highValue - target) <= 1e-9 * target) return { status: 'solved', pct: high }
  let lo = low
  let hi = high
  for (let i = 0; i < 90; i++) {
    const mid = (lo + hi) / 2
    const value = at(mid)
    if (value === null || value > target) lo = mid
    else hi = mid
  }
  let pct = Math.round((lo + hi) / 2 * 10000) / 10000
  // Rounding must never move the reported rate below the path boundary: at
  // that point runValuation would cap terminal growth and change the path.
  if (pct < low) pct = Math.ceil((lo + hi) / 2 * 10000) / 10000
  return { status: 'solved', pct }
}

/**
 * Value-driver diagnostics for a successfully priced owner path. The no-growth
 * counterfactual uses the SAME context, discount rate and path, but sets both
 * starting and terminal growth to zero (payout=1). A negative growth value means
 * this model says growth destroys value at its assumed funding return.
 */
export function ownerValueDrivers (context, value, price) {
  if (!context || context.valuationPath !== 'owner-funding-consistent' || !(Number(value) > 0)) return null
  const noGrowth = runValuation(context, { growth: 0, terminalGrowthRate: 0 })
  const noGrowthValue = noGrowth.status === 'ok' && noGrowth.value > 0 ? noGrowth.value : null
  const growthValue = noGrowthValue === null ? null : round2(value - noGrowthValue)
  const growthSharePct = noGrowthValue === null || !(Number(value) > 0)
    ? null : round2((value - noGrowthValue) / value * 100)
  const reverse = Number(price) > 0 ? runReverse(context, price) : null
  const impliedGrowthAtPrice = reverse ? {
    status: reverse.status,
    growthPct: reverse.growth == null ? null : round2(Number(reverse.growth)),
    boundary: reverse.boundary === true,
    low: finite(reverse.low) ? round2(Number(reverse.low)) : null,
    high: finite(reverse.high) ? round2(Number(reverse.high)) : null,
    roe: finite(reverse.roe) ? round2(Number(reverse.roe)) : null,
    side: reverse.status === 'outside'
      ? (Number(price) > reverse.high ? 'above-high' : Number(price) < reverse.low ? 'below-low' : null)
      : null,
  } : null
  const impliedDiscount = valueDriverImpliedDiscountRate(context, price)
  return {
    schemaVersion: 1,
    noGrowthValue: noGrowthValue === null ? null : round2(noGrowthValue),
    growthValue,
    growthSharePct,
    impliedGrowthAtPrice,
    impliedDiscountRateAtPrice: impliedDiscount,
  }
}
