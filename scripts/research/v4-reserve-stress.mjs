/** Use the issuer's disclosed timing factor to stress a finite proved-reserve schedule. */
export function reserveRevenueStress (schedule, revenueMultipliers, marketCapitalization = null) {
  const { inflows, production, development, taxes, net, discount, present } = schedule
  if (![inflows, production, development, taxes, net, discount, present].every(Number.isSafeInteger) ||
    !(inflows > 0 && production >= 0 && development >= 0 && net > 0 && present > 0 && present < net) ||
    inflows - production - development - taxes !== net || net - discount !== present) return null
  if (!revenueMultipliers.every((value) => Number.isFinite(value) && value >= 0)) return null
  const timingFactor = present / net
  const scenarios = revenueMultipliers.map((revenueMultiplier) => {
    const stressedNet = net + inflows * (revenueMultiplier - 1)
    const presentValue = revenueMultiplier === 1 ? present : Math.round(stressedNet * timingFactor)
    return { revenueMultiplier, presentValue,
      equityResidual: Number.isFinite(marketCapitalization) ? Math.round(marketCapitalization - presentValue) : null }
  })
  return { timingFactor, scenarios }
}
