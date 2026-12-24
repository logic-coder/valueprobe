// Sensitivity matrix around the exact current assumptions. Every cell is a
// valuation call through the shared context runner, so the centre is the
// unmodified headline rather than a separately re-assembled formula.
import { buildTrialContext, runValuation } from './valuationContext.js'

export const SENS_STEPS = 2
const DISCOUNT_RANGE = [0, 50]
const GROWTH_RANGE = [-20, 60]

/**
 * Five values around the exact centre, one point apart. Neighbours outside the
 * range are dropped. The centre itself is kept even when outside the range.
 */
function axis (center, [min, max], keepCenter) {
  const values = []
  for (let offset = -SENS_STEPS; offset <= SENS_STEPS; offset++) {
    const value = offset === 0 ? center : center + offset
    const inside = value >= min && value <= max
    if (inside || (offset === 0 && keepCenter)) values.push(value)
  }
  return values
}

const exact = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

/** Context-only sensitivity grid; this is the path the calculator uses. */
export function buildSensitivityGridFromContext (context) {
  if (!context) return null
  const discountCenter = exact(context.discountRate)
  const growthCenter = exact(context.growth)
  const discounts = axis(discountCenter, DISCOUNT_RANGE, false)
  const growths = axis(growthCenter, GROWTH_RANGE, true)
  const rows = discounts.map((discountRate) => growths.map((growth) => {
    const result = runValuation(context, { discountRate, growth })
    return result.status === 'ok' && Number.isFinite(result.value) ? result.value : null
  }))
  return { discounts, growths, rows, center: { discountRate: discountCenter, growthRate: growthCenter } }
}

// Legacy shape from the old sensitivity tests. Translate it into the same
// trial context and runner so the adapter cannot diverge in its centre value.
function contextFromLegacy (input) {
  const years = Number(input.years)
  const common = {
    symbol: null, base: Number(input.base), growth: Number(input.growthRate),
    discountRate: Number(input.discountRate), terminalGrowthRate: Number(input.terminalGrowthRate),
    years, yearsOfTerminalGrowth: Number(input.yearsOfTerminalGrowth),
    tbv: Number(input.tbv ?? 0), addToFairValue: input.addToFairValue === true,
  }
  if (input.residualIncome) return buildTrialContext({ ...common, valuationPath: 'residual-income', fadeYears: Number(input.fadeYears ?? years) })
  if (input.ownerEarnings) return buildTrialContext({ ...common, valuationPath: 'owner-funding-consistent', fundingRoe: Number(input.fundingRoe) })
  return buildTrialContext({ ...common, valuationPath: 'present-value' })
}

export function buildSensitivityGrid (input) {
  if (input && typeof input === 'object' && input.schemaVersion === 1 && input.valuationBase !== undefined) {
    return buildSensitivityGridFromContext(input)
  }
  return buildSensitivityGridFromContext(contextFromLegacy(input))
}

/** Bucket a fair value against the price for cell tinting. */
export function marginBucket (fairValue, price) {
  if (!Number.isFinite(fairValue) || !(fairValue > 0) || !Number.isFinite(price) || !(price > 0)) return 'na'
  const margin = 1 - price / fairValue
  if (margin >= 0.3) return 'good'
  if (margin >= 0) return 'ok'
  if (margin >= -0.2) return 'thin'
  return 'bad'
}
