export const CONTINUATION_CANDIDATE = Object.freeze({ id: 'v3ContinuationCap2', maxGrowthPct: 2 })
export const CONTINUATION_OUTCOME_GROWTH_PCT = Object.freeze([0, 2])

export function classifyContinuationOutcome (price, outcome) {
  const explicit = outcome?.values?.explicitOperatingValue
  const lastYears = outcome?.annualRows?.slice(-3) ?? []
  const rate = outcome?.discountRatePct / 100
  if (outcome?.status !== 'resolved' || !Number.isFinite(price) || price <= 0 || !Number.isFinite(explicit)) return 'insufficient-evidence'
  if (price <= explicit) return 'supported'
  const timing = lastYears.at(-1)?.years
  const cash = lastYears.map((row) => row.cashPerEntryShare)
  if (cash.length !== 3 || !cash.every(Number.isFinite) || !(timing > 0) ||
    !Number.isFinite(rate) || CONTINUATION_OUTCOME_GROWTH_PCT.some((growth) => growth / 100 >= rate)) return 'insufficient-evidence'
  const anchors = [cash.at(-1), [...cash].sort((a, b) => a - b)[1]]
  const values = anchors.flatMap((amount) => CONTINUATION_OUTCOME_GROWTH_PCT.map((growthPct) => {
    const growth = growthPct / 100
    return explicit + Math.max(amount, 0) * (1 + growth) / (rate - growth) / (1 + rate) ** timing
  }))
  if (!values.every(Number.isFinite)) return 'insufficient-evidence'
  return values.every((value) => price > value) ? 'overturned' : 'continuation-dependent'
}
