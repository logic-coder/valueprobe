import { presentValue, residualIncomeValue } from './dcf.js'

export const V4_POLICY = Object.freeze({
  version: 'v4-shadow-10',
  promoted: false,
  ownerModel: 'symmetricBlend',
  ownerModelWeight: 2 / 3,
  cashLeadThresholdPct: 10,
  cashFiscalCadence: Object.freeze({ minDays: 350, maxDays: 378, minMonths: 11, maxMonths: 13 }),
  financialModel: 'residual-income',
  missingPayout: 'payout-derived-when-unreported',
  diagnosticModel: 'earnings-versus-cash-envelope',
  modelDisagreementPct: 50,
  tinyPricedBaseRatio: 0.1,
  discountSpread: 2,
  growthSpread: 2,
})

const finite = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
const positive = (value) => {
  const number = finite(value)
  return number !== null && number > 0 ? number : null
}
const round2 = (value) => Number.isFinite(value) ? Math.round(value * 100) / 100 : null
const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const median = (values) => {
  const rows = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (!rows.length) return null
  const middle = Math.floor(rows.length / 2)
  return rows.length % 2 ? rows[middle] : (rows[middle - 1] + rows[middle]) / 2
}
const gapPct = (left, right) => positive(left) && positive(right)
  ? round4(200 * Math.abs(left - right) / (left + right))
  : null

function fiscalClose (date) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-(\d{2}))?$/.exec(date)
  if (!match) return null
  const month = Number(match[1]) * 12 + Number(match[2])
  if (!match[3]) return { month, time: null }
  const time = Date.parse(date)
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) return null
  return { month, time }
}

function consecutiveFiscalCloses (earlier, later) {
  const { minDays, maxDays, minMonths, maxMonths } = V4_POLICY.cashFiscalCadence
  if (earlier.time !== null && later.time !== null) {
    const days = (later.time - earlier.time) / 86_400_000
    return days >= minDays && days <= maxDays
  }
  const months = later.month - earlier.month
  return months >= minMonths && months <= maxMonths
}

function normalizedCash (annual = []) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
  const latestEpsDate = [...rows].reverse().find((row) => finite(row.eps_without_nri) !== null)?.date
  const cashRows = rows.filter((row) => finite(row.free_cash_flow_per_share) !== null).slice(-3)
  if (cashRows.length !== 3 || latestEpsDate !== cashRows.at(-1).date) return null
  const closes = cashRows.map((row) => fiscalClose(row.date))
  if (closes.includes(null) || !consecutiveFiscalCloses(closes[0], closes[1])
    || !consecutiveFiscalCloses(closes[1], closes[2])) return null
  const values = cashRows.map((row) => Number(row.free_cash_flow_per_share))
  if (!values.every((value) => value > 0)) return null
  return round4(median(values))
}

export function payoutCoverage (annual = []) {
  const rows = Array.isArray(annual) ? annual : []
  const reported = rows.filter((row) => finite(row?.dividends_per_share) !== null)
  return {
    years: rows.length,
    reportedYears: reported.length,
    zeroYears: reported.filter((row) => Number(row.dividends_per_share) === 0).length,
    status: !rows.length || !reported.length ? 'missing' : reported.length === rows.length ? 'complete' : 'partial',
  }
}

export function routeEvidence (stock, annual = []) {
  const rows = Array.isArray(annual) ? annual : []
  const has = (field) => rows.some((row) => finite(row?.[field]) !== null)
  const revenue = has('revenue_per_share')
  const operating = has('operating_income_per_share')
  const cash = has('free_cash_flow_per_share')
  const basis = stock?.classification_basis || 'none'
  const financial = stock?.financial_institution === true
  const verifiedFinancial = basis === 'industry' || basis === 'ocf'
  const verifiedOwner = basis === 'industry' || (revenue && (operating || cash))
  return {
    financial,
    basis,
    confidence: (financial ? verifiedFinancial : verifiedOwner) ? 'verified' : 'unverified',
    accountingEvidence: { revenue, operatingIncome: operating, freeCashFlow: cash },
  }
}

function bandOf (valueAt, r, g, terminal, roe, alternativeAt = null) {
  const lowDiscount = r + V4_POLICY.discountSpread
  const highDiscount = Math.max(r - V4_POLICY.discountSpread, terminal + 2)
  const lowGrowth = Math.max(0, g - V4_POLICY.growthSpread)
  const highGrowth = Math.min(g + V4_POLICY.growthSpread, 15, roe == null ? 15 : Math.max(0, roe))
  const scenes = [
    [lowDiscount, g], [lowDiscount, lowGrowth],
    [highDiscount, g], [highDiscount, highGrowth],
  ]
  const values = scenes.flatMap(([discount, growth]) => [
    valueAt(discount, growth),
    ...(alternativeAt ? [alternativeAt(discount, growth)] : []),
  ]).filter((value) => positive(value) !== null)
  if (!values.length) return { low: null, mid: round2(valueAt(r, g)), high: null }
  return {
    low: Math.min(...values),
    mid: round2(valueAt(r, g)),
    high: Math.max(...values),
  }
}

export function evaluateV4 (stock, annual = [], { v3, roe: roeOverride = null } = {}) {
  if (!v3) throw new Error('v4 shadow valuation requires the v3 result')
  const payout = payoutCoverage(annual)
  const route = routeEvidence(stock, annual)
  const inputs = v3.inputs || {}
  if (v3.status !== 'ok') {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model: null, comparability: 'refused', pointEstimateAllowed: false, terminalShare: null, cash: null,
      reasons: v3.reasons, payout: { ...payout, ratio: null, source: 'unavailable' }, route, crossModelGapPct: null,
    }
  }
  const r = positive(inputs.discountRate)
  const g = finite(inputs.growth)
  const selectedBase = positive(inputs.eps ?? inputs.base)
  const cashMedian = positive(inputs.cashMedian)
  const base = positive(stock?.earnings_base) ?? (inputs.baseKind === 'midpoint' && cashMedian
    ? positive(2 * selectedBase - cashMedian)
    : selectedBase)
  const book = positive(inputs.tangibleBook)
  // A zeroed negative-growth base keeps 0% terminal instead of assuming recovery.
  const terminal = g === 0 && inputs.regimeUncertain === true ? 0 : finite(inputs.terminalGrowthRate)
  const years = finite(inputs.years)
  if (!r || g === null || !base || terminal === null || !years) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model: null, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_INPUT_MISSING'], payout: { ...payout, ratio: null, source: 'unavailable' }, route, crossModelGapPct: null, terminalShare: null, cash: null,
    }
  }
  const roe = positive(roeOverride) ?? (book ? round4(base / book * 100) : null)
  const financial = route.financial
  const cashBase = financial ? null : normalizedCash(annual)
  // Reported payout is unavailable upstream, so approximate what the earnings
  // base must retain to fund growth; the 0.1 floor ignores external capital.
  const reportedPayout = finite(inputs.payoutRatio)
  const payoutRatio = reportedPayout === null ? null : Math.min(1, Math.max(0, reportedPayout))
  // With no growth there is nothing to fund, so every earning can be paid out;
  // only financials skip retention entirely.
  const payoutSource = financial ? 'not-applicable' : payoutRatio !== null ? 'reported'
    : g === 0 ? 'assumed-full' : roe ? 'derived' : cashBase !== null ? 'cash-conversion' : 'assumed-full'
  const payoutRate = financial ? 1 : payoutRatio ?? (g === 0 ? 1 : roe ? Math.min(1, Math.max(0.1, 1 - g / roe))
    : cashBase !== null ? Math.min(1, Math.max(0.1, cashBase / base)) : 1)
  const reinvestedBase = financial ? base : round4(base * payoutRate)
  const cashModelBase = cashBase
  const ownerBase = financial || cashBase === null
    ? financial ? base : reinvestedBase
    : round4(reinvestedBase + (cashBase - reinvestedBase) * V4_POLICY.ownerModelWeight)
  const cashShort = cashBase !== null && cashBase < reinvestedBase * (1 - V4_POLICY.cashLeadThresholdPct / 100)
  const cashLeads = cashBase !== null && cashBase > reinvestedBase * (1 + V4_POLICY.cashLeadThresholdPct / 100)
  const model = financial ? 'residual-income' : cashLeads ? 'normalized-cash' : cashShort ? 'earnings-cash-divergence' : cashBase ? 'earnings-cash-agreement' : 'earnings-proxy'
  const valueAt = (discount, growth, flow = ownerBase) => {
    if (financial) return positive(discount) ? residualIncomeValue(book, flow, discount, growth, terminal, years)?.fairValue ?? null : null
    return presentValue(0, years, discount, growth, flow, terminal, inputs.yearsOfTerminalGrowth, false).fairValue
  }
  const mid = valueAt(r, g)
  if (!positive(mid)) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_NO_POSITIVE_VALUE'], payout: { ...payout, ratio: round4(payoutRate), source: payoutSource }, route, crossModelGapPct: null, roe, terminalShare: null, cash: null,
    }
  }
  // Terminal share and the after-capex cash cross-check reuse the published path.
  let terminalShare = null
  let cash = null
  if (!financial) {
    const parts = presentValue(0, years, r, g, ownerBase, terminal, inputs.yearsOfTerminalGrowth, false)
    if (parts.growthValue + parts.terminalValue > 0) terminalShare = round4(parts.terminalValue / (parts.growthValue + parts.terminalValue))
    const cashMid = cashBase === null ? null : valueAt(r, g, cashBase)
    if (positive(cashMid)) cash = { value: round2(cashMid), base: cashBase, gapPct: round4((cashMid / mid - 1) * 100) }
  }
  const band = bandOf(valueAt, r, g, terminal, cashBase ? 15 : roe,
    cashBase && !financial ? (discount, growth) => valueAt(discount, growth, cashBase) : null)
  if (v3.band) {
    if (positive(v3.band.low) !== null) band.low = Math.min(band.low ?? Infinity, v3.band.low)
    if (positive(v3.band.high) !== null) band.high = Math.max(band.high ?? -Infinity, v3.band.high)
  }
  const alternative = financial || cashBase === null ? null : valueAt(r, g, cashBase)
  const crossModelGapPct = alternative ? gapPct(mid, alternative) : null
  const tiny = v3.price > 0 && mid / v3.price < V4_POLICY.tinyPricedBaseRatio
  const reasons = []
  if (!financial && cashBase === null) reasons.push('V4_CASH_UNAVAILABLE')
  if (route.confidence !== 'verified') reasons.push('V4_ROUTE_UNVERIFIED')
  if (crossModelGapPct !== null && crossModelGapPct > V4_POLICY.modelDisagreementPct) reasons.push('V4_MODEL_DISAGREEMENT')
  if (tiny) reasons.push('V4_TINY_PRICED_BASE')
  const cashShortfall = cashBase !== null && cashBase < reinvestedBase * 0.75
  const comparability = tiny ? 'non-comparable' : reasons.length || cashShortfall ? 'scenario' : 'comparable'
  return {
    status: 'ok', value: round2(mid), band, terminalShare, cash, model, comparability,
    pointEstimateAllowed: comparability === 'comparable', reasons,
    payout: { ...payout, ratio: financial ? null : round4(payoutRate), source: payoutSource }, route,
    crossModelGapPct, diagnosticValue: round2(alternative), roe, cashBase,
    growth: { start: g, low: Math.max(0, g - V4_POLICY.growthSpread), high: Math.min(g + V4_POLICY.growthSpread, 15, cashBase ? 15 : roe ?? 15) },
    // Diagnostics only: they never move the published value. `v3Base` is the base
    // v3 adopted (it can be a cash/earnings midpoint); `earningsBase` is the
    // official selected earnings side this model starts from; `cashBase` is the
    // three-year cash median; `cashImpact` is the signed cash effect on the base.
    inputs: {
      base: ownerBase,
      earningsBase: base,
      reinvestedBase,
      cashBase,
      cashModelBase,
      payoutRatio: financial ? null : round4(payoutRate),
      payoutSource,
      ownerModelWeight: V4_POLICY.ownerModelWeight,
      v3Base: selectedBase,
      cashLead: cashLeads,
      cashUplift: financial || cashBase === null ? 0 : round4(ownerBase - base),
      cashImpact: financial || cashBase === null ? 0 : round4(ownerBase - reinvestedBase),
      cashRelation: financial ? 'not-applicable' : cashBase === null ? 'missing'
        : cashBase > reinvestedBase ? 'above-earnings' : cashBase < reinvestedBase ? 'below-earnings' : 'equal-to-earnings',
      baseSource: financial ? 'residual-income' : cashLeads ? 'reinvested-earnings-cash-uplift'
        : cashShort ? 'reinvested-earnings-cash-drag' : cashBase === null ? 'reinvested-earnings-no-cash' : 'reinvested-earnings',
      book,
      discountRate: r,
      terminalGrowthRate: terminal,
      years,
      yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth,
    },
  }
}

export function v4Summary (rows) {
  const valued = rows.filter((row) => row.status === 'ok')
  return {
    universe: rows.length,
    valued: valued.length,
    refused: rows.length - valued.length,
    comparable: valued.filter((row) => row.comparability === 'comparable').length,
    scenario: valued.filter((row) => row.comparability === 'scenario').length,
    nonComparable: valued.filter((row) => row.comparability === 'non-comparable').length,
    missingPayout: rows.filter((row) => row.payout.status === 'missing').length,
    partialPayout: rows.filter((row) => row.payout.status === 'partial').length,
    modelDisagreement: valued.filter((row) => row.reasons.includes('V4_MODEL_DISAGREEMENT')).length,
    unverifiedRoute: valued.filter((row) => row.reasons.includes('V4_ROUTE_UNVERIFIED')).length,
    medianValue: median(valued.map((row) => row.value)),
  }
}
