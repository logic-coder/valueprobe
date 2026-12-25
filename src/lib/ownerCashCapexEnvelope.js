// A second, stricter cash lens on the same three owner-bridge periods.
// The existing ownerCashBridge subtracts D&A as a *maintenance-capex proxy*.
// Reported capex is total capex (maintenance plus growth and sometimes other
// items); subtracting it answers a different question: what remains after all
// reported cash capital spending and SBC. It is NOT Buffett owner earnings and
// not a new headline valuation. Like the bridge, missing fields are not zero.

const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const num = (value) => {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' && value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
const avg = (periods, key) => round4(periods.reduce((sum, row) => sum + row[key], 0) / periods.length)

export function ownerCashCapexEnvelope (annual, ownerCash, earningsBase, price = null) {
  if (!ownerCash || ownerCash.status !== 'complete') return null
  const rows = (Array.isArray(annual) ? annual : []).filter((row) => row?.date)
  const byDate = new Map(rows.map((row) => [String(row.date), row]))
  const periods = ownerCash.periods.map((period) => {
    const row = byDate.get(String(period.date))
    const capex = num(row?.capex_per_share)
    const missingFields = []
    if (capex === null || capex < 0) missingFields.push('capex_per_share')
    return {
      date: period.date,
      operatingCashFlowPerShare: period.operatingCashFlowPerShare,
      depreciationAmortizationPerShare: period.depreciationAmortizationPerShare,
      capexPerShare: capex === null ? null : round4(capex),
      sbcPerShare: period.sbcPerShare,
      residualCashPerShare: missingFields.length === 0 ? round4(period.operatingCashFlowPerShare - capex - period.sbcPerShare) : null,
      missingFields,
    }
  })
  const missingFields = [...new Set(periods.flatMap((row) => row.missingFields))]
  if (missingFields.length) return { schemaVersion: 1, status: 'incomplete', periods, missingFields }
  const average = {
    operatingCashFlowPerShare: avg(periods, 'operatingCashFlowPerShare'),
    depreciationAmortizationPerShare: avg(periods, 'depreciationAmortizationPerShare'),
    capexPerShare: avg(periods, 'capexPerShare'),
    sbcPerShare: avg(periods, 'sbcPerShare'),
    residualCashPerShare: avg(periods, 'residualCashPerShare'),
  }
  const eps = num(earningsBase)
  const quote = num(price)
  return {
    schemaVersion: 1,
    status: 'complete',
    method: 'owner-cash-from-cfo-less-reported-capex-less-sbc-reinvestment-envelope',
    periods,
    averageOfPeriods: average,
    latestResidualCashPerShare: periods.at(-1).residualCashPerShare,
    capexToDepreciationAmortizationRatio: average.depreciationAmortizationPerShare > 0 ? round4(average.capexPerShare / average.depreciationAmortizationPerShare) : null,
    capexExcessOverDepreciationAmortizationPerShare: round4(average.capexPerShare - average.depreciationAmortizationPerShare),
    earningsBase: eps === null ? null : round4(eps),
    residualCashVsEarningsBasePct: eps > 0 ? round4((average.residualCashPerShare / eps - 1) * 100) : null,
    residualCashYieldAtPricePct: quote > 0 ? round4(average.residualCashPerShare / quote * 100) : null,
  }
}
