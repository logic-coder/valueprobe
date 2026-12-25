// A transparent, partial owner-cash bridge using only the committed snapshot facts.
// Buffett-style owner earnings = reported earnings + non-cash charges - maintenance
// capex +/- working capital. The snapshot has OCF (which already includes the
// working-capital movement and non-cash add-backs), D&A and SBC, but no separate
// maintenance-capex inside a working-capital line. We therefore show:
//   owner cash proxy = OCF - D&A proxy for maintenance capex - SBC.
// SBC is subtracted because OCF adds it back but it is a real compensation cost.
// This is a diagnostic, NOT a new headline value and not a complete normalisation.

const round4 = (value) => Math.round(value * 10000) / 10000
const num = (value) => {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' && value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const fiscalClose = (date) => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-(\d{2}))?$/.exec(date)
  if (!match) return null
  if (!match[3]) return { month: Number(match[1]) * 12 + Number(match[2]), time: null }
  const time = Date.parse(date)
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) return null
  return { month: Number(match[1]) * 12 + Number(match[2]), time }
}
const consecutiveFiscalCloses = (earlier, later) => {
  if (earlier.time !== null && later.time !== null) {
    const days = (later.time - earlier.time) / 86400000
    return days >= 350 && days <= 378
  }
  const months = later.month - earlier.month
  return months >= 11 && months <= 13
}
const closeDate = (date) => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-(\d{2}))?$/.exec(date)
  if (!match) return null
  return match[3] ? Date.parse(date) : Date.UTC(Number(match[1]), Number(match[2]), 0)
}

export function ownerCashBridge (annual, earningsBase, price = null, asOf = null) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
    .slice(-3)
  const periods = rows.map((row) => {
    const ocf = num(row.operating_cash_flow_per_share)
    const da = num(row.depreciation_amortization_per_share)
    const sbc = num(row.share_based_comp_per_share)
    const missing = []
    if (ocf === null) missing.push('operating_cash_flow_per_share')
    if (da === null || da < 0) missing.push('depreciation_amortization_per_share')
    if (sbc === null || sbc < 0) missing.push('share_based_comp_per_share')
    const usable = missing.length === 0
    return {
      date: row.date,
      operatingCashFlowPerShare: ocf === null ? null : round4(ocf),
      depreciationAmortizationPerShare: da === null ? null : round4(da),
      sbcPerShare: sbc === null ? null : round4(sbc),
      ownerCashPerShare: usable ? round4(ocf - da - sbc) : null,
      missingFields: missing,
    }
  })
  const missingFields = [...new Set(periods.flatMap((row) => row.missingFields))]
  if (periods.length < 3) missingFields.push('three_complete_fiscal_years_required')
  if (periods.length === 3) {
    const closes = periods.map((row) => fiscalClose(String(row.date)))
    if (closes.includes(null) || !consecutiveFiscalCloses(closes[0], closes[1]) || !consecutiveFiscalCloses(closes[1], closes[2])) missingFields.push('consecutive_fiscal_years')
    if (asOf) {
      const asOfTime = Date.parse(String(asOf) + 'T00:00:00Z')
      if (!Number.isFinite(asOfTime) || periods.some((row) => { const close = closeDate(String(row.date)); return close === null || close > asOfTime })) missingFields.push('period_date_after_or_unknown_as_of')
    }
  }
  if (missingFields.length) return { schemaVersion: 1, status: 'incomplete', periods, missingFields }
  const avg = (key) => round4(periods.reduce((sum, row) => sum + row[key], 0) / periods.length)
  const ownerCash = avg('ownerCashPerShare')
  const eps = num(earningsBase)
  const quote = num(price)
  return {
    schemaVersion: 1,
    status: 'complete',
    method: 'owner-cash-from-cfo-less-da-maintenance-proxy-less-sbc',
    periods,
    averageOfPeriods: {
      operatingCashFlowPerShare: avg('operatingCashFlowPerShare'),
      depreciationAmortizationPerShare: avg('depreciationAmortizationPerShare'),
      sbcPerShare: avg('sbcPerShare'),
      ownerCashPerShare: ownerCash,
    },
    latestOwnerCashPerShare: periods.at(-1).ownerCashPerShare,
    earningsBase: eps === null ? null : round4(eps),
    ownerCashVsEarningsBasePct: eps > 0 ? round4((ownerCash / eps - 1) * 100) : null,
    ownerCashYieldAtPricePct: quote > 0 ? round4(ownerCash / quote * 100) : null,
  }
}
