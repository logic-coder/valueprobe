// Stress views are named overrides of the same published context and runner.
// They must not carry a second pricing formula.
import { marginOfSafety } from './dcf.js'
import { modelAllowsComparison, quoteAllowsComparison } from './comparisonEligibility.js'
import { buildPublishedContext, runValuation } from './valuationContext.js'

export function continuationStress (entry, price) {
  if (!quoteAllowsComparison(entry).eligible || !(Number(price) > 0)) return []
  const context = buildPublishedContext(entry)
  if (!context || context.valuationPath !== 'owner-funding-consistent') return []
  const baseline = runValuation(context).value
  const rows = []
  for (const growth of [2, 0]) {
    const stressed = runValuation(context, { terminalGrowthRate: growth })
    if (stressed.status !== 'ok' || baseline !== entry.value || !(stressed.value < entry.value)) continue
    const margin = Number(marginOfSafety(price, stressed.value))
    if (Number.isFinite(margin)) rows.push({ growth, value: stressed.value, margin })
  }
  return rows
}

// Fixed public-input sensitivity. The quote is used only after both valuations.
export function marginStress (entry, price) {
  if (!modelAllowsComparison(entry).eligible || !(Number(price) > 0) || !Number.isFinite(Number(price))) return null
  const context = buildPublishedContext(entry)
  if (!context || !(context.base > 0)) return null
  const residual = context.valuationPath === 'residual-income'
  const earnings = context.base * 0.8
  const tighterGrowth = residual ? context.growth : Math.max(0, context.growth - 3)
  const current = runValuation(context, { base: earnings })
  const stressed = runValuation(context, { base: earnings, discountRate: context.discountRate + 1, growth: tighterGrowth })
  const rows = [entry.value, current.status === 'ok' ? current.value : null, stressed.status === 'ok' ? stressed.value : null]
    .map(value => ({ value, margin: Number(marginOfSafety(price, value)) }))
  return rows.every(row => Number.isFinite(row.margin)) ? rows : null
}
