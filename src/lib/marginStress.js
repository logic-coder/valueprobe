import { marginOfSafety, presentValue, residualIncomeValue, stressPostHorizonValue, fundingConsistentOwnerEarnings } from './dcf'
import { modelAllowsComparison, quoteAllowsComparison } from './comparisonEligibility'

export function continuationStress (entry, price) {
  const p = entry?.inputs
  if (!quoteAllowsComparison(entry).eligible || p?.model !== 'owner' || !(price > 0)) return []
  const kernel = { model: p.model, base: p.eps, years: p.years, yearsOfTerminalGrowth: p.yearsOfTerminalGrowth,
    growthPct: p.growth, discountRatePct: p.discountRate, terminalGrowthRatePct: p.terminalGrowthRate }
  const rows = []
  const fundingOwner = p.valuationPath === 'owner-funding-consistent' && p.fundingRoe > 0
  for (const growth of [2, 0]) {
    const result = fundingOwner
      ? { baseline: fundingConsistentOwnerEarnings({ base: p.eps, fundingRoe: p.fundingRoe, growth: p.growth, terminalGrowthRate: p.terminalGrowthRate, discountRate: p.discountRate, years: p.years, yearsOfTerminalGrowth: p.yearsOfTerminalGrowth })?.fairValue,
          stressedValue: fundingConsistentOwnerEarnings({ base: p.eps, fundingRoe: p.fundingRoe, growth: p.growth, terminalGrowthRate: growth, discountRate: p.discountRate, years: p.years, yearsOfTerminalGrowth: p.yearsOfTerminalGrowth })?.fairValue }
      : stressPostHorizonValue(kernel, growth)
    if (!result || result.baseline !== entry.value || result.stressedValue >= entry.value) continue
    const margin = Number(marginOfSafety(price, result.stressedValue))
    if (Number.isFinite(margin)) rows.push({ growth, value: result.stressedValue, margin })
  }
  return rows
}

// Fixed public-input sensitivity. The quote is used only after both valuations.
export function marginStress (entry, price) {
  if (!modelAllowsComparison(entry).eligible || !(price > 0) || !Number.isFinite(Number(price))) return null
  const p = entry.inputs
  if (!p || !['owner', 'residual'].includes(p.model) || !(p.eps > 0)) return null
  const bank = p.model === 'residual'
  const earnings = p.eps * 0.8
  const fundingOwner = p.valuationPath === 'owner-funding-consistent' && p.fundingRoe > 0
  const fairAt = (rate, growth) => bank
    ? residualIncomeValue(p.tangibleBook, earnings, rate, growth, p.terminalGrowthRate, p.years, p.residualFadeYears ?? p.years)?.fairValue
    : fundingOwner
      ? fundingConsistentOwnerEarnings({ base: earnings, fundingRoe: p.fundingRoe, growth, terminalGrowthRate: p.terminalGrowthRate, discountRate: rate, years: p.years, yearsOfTerminalGrowth: p.yearsOfTerminalGrowth })?.fairValue ?? null
      : presentValue(0, p.years, rate, growth, earnings, p.terminalGrowthRate, p.yearsOfTerminalGrowth, false).fairValue
  const tighterGrowth = bank ? p.growth : Math.max(0, Number(p.growth) - 3)
  const values = [entry.value, fairAt(p.discountRate, p.growth),
    fairAt(p.discountRate + 1, tighterGrowth)]
  const rows = values.map(value => ({ value, margin: Number(marginOfSafety(price, value)) }))
  return rows.every(row => Number.isFinite(row.margin)) ? rows : null
}