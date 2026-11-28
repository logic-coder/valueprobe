import { presentValue, residualIncomeValue } from './dcf.js'

export const V4_POLICY = Object.freeze({
  version: 'v4-shadow-8',
  promoted: false,
  ownerModel: 'cash-upside-only',
  ownerModelWeight: 2 / 3,
  cashLeadThresholdPct: 10,
  financialModel: 'residual-income',
  missingPayout: 'not-used-as-zero-or-full-retention',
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

function normalizedCash (annual = []) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
  const latestEpsDate = [...rows].reverse().find((row) => finite(row.eps_without_nri) !== null)?.date
  const cashRows = rows.filter((row) => finite(row.free_cash_flow_per_share) !== null).slice(-3)
  if (cashRows.length !== 3 || latestEpsDate !== cashRows.at(-1).date) return null
  const cashYears = cashRows.map((row) => new Date(row.date).getUTCFullYear())
  if (cashYears.some((year, index) => index > 0 && year !== cashYears[index - 1] + 1)) return null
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

export function reinvestmentOwnerValue ({
  base, roe, discountRate, growthRate, terminalGrowthRate = 2, years = 10, yearsOfTerminalGrowth = 0,
}) {
  const earnings = positive(base)
  const returnOnEquity = positive(roe)
  const r = positive(discountRate) / 100
  const g0 = finite(growthRate)
  const stable = finite(terminalGrowthRate)
  const n = Math.round(finite(years))
  if (!earnings || returnOnEquity === null || r === null || g0 === null || stable === null || !(n >= 2) || !(r > 0) || !(r > stable / 100)) return null
  const roe0 = returnOnEquity / 100
  const gStable = Math.min(stable / 100, roe0)
  const start = Math.max(-1, Math.min(g0 / 100, roe0))
  let eps = earnings
  let value = 0
  let distributable = null
  const growthAt = (year) => start + (gStable - start) * (year - 1) / (n - 1)
  const roeAt = (year) => roe0 + (r - roe0) * (year - 1) / (n - 1)
  for (let year = 1; year <= n; year++) {
    const growthNow = growthAt(year)
    const growthNext = year < n ? growthAt(year + 1) : gStable
    const returnNow = roeAt(year)
    if (!(returnNow > 0) || growthNext < -1 || growthNext > returnNow + 1e-12) return null
    eps *= 1 + growthNow
    const retention = Math.min(1, Math.max(0, growthNext / returnNow))
    distributable = eps * (1 - retention)
    value += distributable / Math.pow(1 + r, year)
  }
  const terminalYears = Math.max(0, Math.round(finite(yearsOfTerminalGrowth) || 0))
  let terminal = 0
  let terminalFlow = distributable
  for (let year = 1; year <= terminalYears; year++) {
    terminalFlow *= 1 + gStable
    terminal += terminalFlow / Math.pow(1 + r, n + year)
  }
  terminal += terminalFlow * (1 + gStable) / (r - gStable) / Math.pow(1 + r, n + terminalYears)
  const fairValue = value + terminal
  if (!Number.isFinite(fairValue) || !(fairValue > 0)) return null
  return {
    fairValue: round2(fairValue),
    explicitValue: round2(value),
    terminalValue: round2(terminal),
    terminalShare: Math.round(terminal / fairValue * 10000) / 10000,
    stableGrowth: round4(gStable * 100),
    startGrowth: round4(start * 100),
    startRoe: round4(roe0 * 100),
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
      model: null, comparability: 'refused', pointEstimateAllowed: false,
      reasons: v3.reasons, payout, route, crossModelGapPct: null,
    }
  }
  const r = positive(inputs.discountRate)
  const g = finite(inputs.growth)
  const base = positive(inputs.eps ?? inputs.base)
  const book = positive(inputs.tangibleBook)
  const terminal = finite(inputs.terminalGrowthRate)
  const years = finite(inputs.years)
  if (!r || g === null || !base || terminal === null || !years) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model: null, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_INPUT_MISSING'], payout, route, crossModelGapPct: null,
    }
  }
  const roe = positive(roeOverride) ?? (book ? round4(base / book * 100) : null)
  const financial = route.financial
  const cashBase = financial ? null : normalizedCash(annual)
  const cashLeads = cashBase !== null && cashBase > base * (1 + V4_POLICY.cashLeadThresholdPct / 100)
  const cashModelBase = cashBase === null || !cashLeads ? base : cashBase
  const ownerBase = financial || cashBase === null ? base : round4(base + (cashModelBase - base) * V4_POLICY.ownerModelWeight)
  let model = financial ? 'residual-income' : cashLeads ? 'normalized-cash' : cashBase ? 'earnings-cash-agreement' : 'earnings-proxy'
  const valueAt = (discount, growth, flow = ownerBase) => {
    if (financial) return positive(discount) ? residualIncomeValue(book, flow, discount, growth, terminal, years)?.fairValue ?? null : null
    return presentValue(0, years, discount, growth, flow, terminal, inputs.yearsOfTerminalGrowth, false).fairValue
  }
  const mid = valueAt(r, g)
  if (!positive(mid)) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_NO_POSITIVE_VALUE'], payout, route, crossModelGapPct: null, roe,
    }
  }
  const band = bandOf(valueAt, r, g, terminal, cashBase ? 15 : roe,
    cashBase && !financial ? (discount, growth) => valueAt(discount, growth, base) : null)
  if (v3.band) {
    if (positive(v3.band.low) !== null) band.low = Math.min(band.low ?? Infinity, v3.band.low)
    if (positive(v3.band.high) !== null) band.high = Math.max(band.high ?? -Infinity, v3.band.high)
  }
  const alternative = financial ? null : valueAt(r, g, base)
  const crossModelGapPct = alternative ? gapPct(mid, alternative) : null
  const tiny = v3.price > 0 && mid / v3.price < V4_POLICY.tinyPricedBaseRatio
  const reasons = []
  if (!financial && cashBase === null) reasons.push('V4_CASH_UNAVAILABLE')
  if (route.confidence !== 'verified') reasons.push('V4_ROUTE_UNVERIFIED')
  if (crossModelGapPct !== null && crossModelGapPct > V4_POLICY.modelDisagreementPct) reasons.push('V4_MODEL_DISAGREEMENT')
  if (tiny) reasons.push('V4_TINY_PRICED_BASE')
  const comparability = tiny ? 'non-comparable' : reasons.length ? 'scenario' : 'comparable'
  return {
    status: 'ok', value: round2(mid), band, model, comparability,
    pointEstimateAllowed: comparability === 'comparable', reasons, payout, route,
    crossModelGapPct, diagnosticValue: round2(alternative), roe, cashBase,
    growth: { start: g, low: Math.max(0, g - V4_POLICY.growthSpread), high: Math.min(g + V4_POLICY.growthSpread, 15, cashBase ? 15 : roe ?? 15) },
    inputs: { base: ownerBase, earningsBase: base, cashBase, cashModelBase, ownerModelWeight: V4_POLICY.ownerModelWeight, book, discountRate: r, terminalGrowthRate: terminal, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth },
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
