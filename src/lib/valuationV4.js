import { presentValue, residualIncomeValue, unroundedPresentValue } from './dcf.js'
import { rateForCurrency } from './riskFree.js'

export const V4_POLICY = Object.freeze({
  version: 'v4-shadow-12',
  promoted: false,
  ownerModel: 'symmetricBlend',
  cashLeadThresholdPct: 10,
  cashFiscalCadence: Object.freeze({ minDays: 350, maxDays: 378, minMonths: 11, maxMonths: 13 }),
  financialModel: 'residual-income',
  missingPayout: 'payout-derived-when-unreported',
  diagnosticModel: 'earnings-versus-cash-envelope',
  modelDisagreementPct: 50,
  tinyPricedBaseRatio: 0.1,
  discountSpread: 2,
  growthSpread: 2,
  equityPremium: 6,
  discountFloor: 10,
  discountMax: 30,
  // Long-run nominal growth in the reporting currency. CNY ran below USD's 4%,
  // so a shared terminal overstated mainland-currency values.
  terminalGrowthByReportingCurrency: Object.freeze({ CNY: 3, USD: 4, HKD: 4 }),
  excessRoeMaxYears: 10,
  excessRoeMaxExtension: 5,
  // New capital only funds growth when it earns the required return. Retention is
  // sized by the incremental return once it drops below the cost of equity.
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
  // Operating income per share stands in for a missing EPS row: this only
  // proves the earnings series is current, the base itself is derived elsewhere.
  const latestEpsDate = [...rows].reverse().find((row) => finite(row.eps_without_nri) !== null || finite(row.operating_income_per_share) !== null)?.date
  const cashRows = rows.filter((row) => finite(row.free_cash_flow_per_share) !== null).slice(-3)
  if (cashRows.length !== 3 || latestEpsDate !== cashRows.at(-1).date) return null
  const closes = cashRows.map((row) => fiscalClose(row.date))
  if (closes.includes(null) || !consecutiveFiscalCloses(closes[0], closes[1])
    || !consecutiveFiscalCloses(closes[1], closes[2])) return null
  // The normalized figure is a median, so one trough year still leaves a
  // positive base; only require the middle value to be positive.
  const values = cashRows.map((row) => Number(row.free_cash_flow_per_share))
  const normalized = [...values].sort((left, right) => left - right)[1]
  if (!(normalized > 0)) return null
  return round4(normalized)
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

const CODE_BY_SYMBOL = { '¥': 'CNY', '￥': 'CNY', '$': 'USD', 'HK$': 'HKD', '€': 'EUR', '£': 'GBP' }
const A_SHARE_MARKETS = new Set(['SHSE', 'SZSE'])
const US_MARKETS = new Set(['NYSE', 'NASDAQ', 'AMEX', 'NYSEARCA', 'BATS'])
const codeOf = (currency) => CODE_BY_SYMBOL[currency] || (/^[A-Z]{3}$/.test(currency || '') ? currency : null)

// The required return and terminal growth follow the enterprise that earns the
// cash, not the listing venue. A mainland issuer quoted in Hong Kong reports and
// earns in CNY, so both listings of the same equity discount the same way.
function v4ReportingCurrency (stock) {
  const explicit = codeOf(stock?.reporting_currency)
  if (explicit) return { currency: explicit, source: 'snapshot' }
  if (A_SHARE_MARKETS.has(stock?.exchange_)) return { currency: 'CNY', source: 'market' }
  const fundamentals = codeOf(stock?.fundamentals_currency)
  if (fundamentals) return { currency: fundamentals, source: 'fundamentals' }
  if (US_MARKETS.has(stock?.exchange_)) return { currency: 'USD', source: 'market' }
  const quote = codeOf(stock?.currency)
  return { currency: quote, source: quote ? 'quote-fallback' : 'missing' }
}

// A straight log fit over the last five positive annual EPS values. It only
// half-moves the recency-weighted base, and only when the fit and the disclosed
// five-year growth point the same way, so one odd year cannot flip the trend.
function trendAdjustedBase (annual, base, growth5) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date && positive(row.eps_without_nri) !== null)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
    .slice(-5)
  if (rows.length < 4) return { base, trend: null }
  const xs = rows.map((_, index) => index)
  const ys = rows.map((row) => Math.log(positive(row.eps_without_nri)))
  const meanX = xs.reduce((sum, value) => sum + value, 0) / rows.length
  const meanY = ys.reduce((sum, value) => sum + value, 0) / rows.length
  const slope = xs.reduce((sum, x, index) => sum + (x - meanX) * (ys[index] - meanY), 0)
    / xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0)
  const history = finite(growth5)
  if (Math.abs(slope) < 0.01 || history === null || Math.sign(history) !== Math.sign(slope)) {
    return { base, trend: null }
  }
  const fitted = round4(Math.exp(meanY + slope * (rows.length - 1 - meanX)))
  const adjusted = positive(fitted) === null ? null : round4((base + fitted) / 2)
  if (!adjusted || adjusted === base) return { base, trend: null }
  return {
    base: adjusted,
    trend: {
      direction: slope > 0 ? 'growing' : 'declining',
      slopePct: round4(slope * 100),
      fittedBase: fitted,
    },
  }
}

// Consecutive latest fiscal years with earnings above the cost of equity and
// positive book. Ten years is the default fade; reliable excess earns up to five
// more years before the premium dies.
function excessRoeYears (annual, r) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
  let count = 0
  for (let index = rows.length - 1; index >= 0 && count < V4_POLICY.excessRoeMaxYears; index--) {
    const eps = positive(rows[index].eps_without_nri)
    const book = positive(rows[index].book_value_per_share)
    if (eps === null || book === null || eps / book * 100 <= r) break
    count++
  }
  return count
}

/** The payout the growth path can sustain without outside equity. */
export function payoutForGrowth (growthPct, fundingRoePct) {
  if (!(fundingRoePct > 0) || !Number.isFinite(Number(growthPct))) return null
  return Math.min(1, Math.max(0, 1 - Number(growthPct) / fundingRoePct))
}

/**
 * Value an owner-earnings path when the next dollar of retained profit earns the
 * same funding ROE. Growth fades from its starting rate to the terminal rate;
 * the payout follows each year's growth (`1 - g_t / ROE`) rather than being
 * frozen at the initial high-growth payout. E0 * payout_t is what a shareholder
 * can receive after financing that year's growth, so the explicit dividends and
 * the continuing value share one accounting identity.
 */
export function fundingConsistentOwnerValue ({ base, fundingRoe, growth, terminalGrowthRate, discountRate, years, yearsOfTerminalGrowth }) {
  const b = positive(base); const roe = positive(fundingRoe); const g0 = finite(growth); const r = positive(discountRate)
  const n = Math.max(0, Math.round(Number(years) || 0)); const m = Math.max(0, Math.round(Number(yearsOfTerminalGrowth) || 0))
  if (b === null || roe === null || g0 === null || g0 < 0 || r === null || !finite(terminalGrowthRate)) return null
  const terminal = Math.min(Number(terminalGrowthRate), r - 2)
  if (terminal <= -100) return null
  const rate = r / 100, terminalRate = terminal / 100
  let earnings = b, growthValue = 0, terminalValue = 0
  for (let t = 1; t <= n; t++) {
    const weight = n <= 1 ? 0 : (t - 1) / (n - 1)
    const g = g0 + (terminal - g0) * weight
    earnings *= 1 + g / 100
    growthValue += earnings * payoutForGrowth(g, roe) / Math.pow(1 + rate, t)
  }
  for (let k = 1; k <= m; k++) {
    earnings *= 1 + terminalRate
    terminalValue += earnings * payoutForGrowth(terminal, roe) / Math.pow(1 + rate, n + k)
  }
  const continuing = earnings * payoutForGrowth(terminal, roe) * (1 + terminalRate) / (rate - terminalRate) / Math.pow(1 + rate, n + m)
  if (!Number.isFinite(continuing)) return null
  terminalValue += continuing
  const value = growthValue + terminalValue
  if (!(value > 0)) return null
  return {
    fairValue: round2(value), rawFairValue: value,
    growthValue: round2(growthValue), terminalValue: round2(terminalValue),
    terminalShare: round4(terminalValue / value),
    payoutStart: payoutForGrowth(g0, roe), payoutTerminal: payoutForGrowth(terminal, roe),
    effectiveTerminalGrowth: terminal,
  }
}

// The page's editable calculator still discounts one level flow. Store the flow
// that reproduces the faded payout value with that same calculator, without
// exposing a permanently frozen payout. Search the four-decimal neighbourhood
// so the displayed value and the editable default agree to the cent.
function equivalentLevelBase (primary, discountRate, growth, terminalGrowthRate, years, yearsOfTerminalGrowth) {
  const factor = unroundedPresentValue(0, years, discountRate, growth, 1, terminalGrowthRate, yearsOfTerminalGrowth, false).fairValue
  if (!(factor > 0)) return null
  const target = primary.fairValue
  let candidate = round4(primary.rawFairValue / factor)
  for (const step of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
    const trial = round4(candidate + step / 10000)
    if (presentValue(0, years, discountRate, growth, trial, terminalGrowthRate, yearsOfTerminalGrowth, false).fairValue === target) return trial
  }
  return candidate
}

// Earnings added per share over the capital added per share across the last up
// to five fiscal intervals. A level ROE can be high on legacy assets while the
// next retained dollar earns much less; only the incremental return funds growth.
// Book must actually grow, and a non-positive or absurd increment is ignored.
function incrementalReturnOnEquity (annual) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date && positive(row.book_value_per_share) !== null && finite(row.eps_without_nri) !== null)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
    .slice(-6)
  if (rows.length < 4) return null
  const first = rows[0]
  const last = rows.at(-1)
  const addedBook = last.book_value_per_share - first.book_value_per_share
  const addedEps = last.eps_without_nri - first.eps_without_nri
  if (!(addedBook > 0) || addedBook < first.book_value_per_share * 0.05 || !(addedEps > 0)) return null
  const value = round4(addedEps / addedBook * 100)
  return value >= 2 && value <= 100 ? value : null
}

// Exact local yield plus the equity premium; the v3 ceil turned a 4.99% yield
// into 11% and a 5.01% one into 12% for no economic reason.
function v4DiscountRate (stock, inputs, rates) {
  const report = v4ReportingCurrency(stock)
  const caller = inputs.rate?.source === 'caller' ? positive(inputs.rate.value) : null
  const resolved = caller ?? (report.currency && rates ? positive(rateForCurrency(rates, report.currency).value) : null)
    ?? (inputs.rate?.source === 'fallback' ? null : positive(inputs.rate?.value))
  return round4(Math.min(V4_POLICY.discountMax, Math.max(V4_POLICY.discountFloor, (resolved ?? 0) + V4_POLICY.equityPremium)))
}

export function evaluateV4 (stock, annual = [], { v3, roe: roeOverride = null, rates = null } = {}) {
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
  const report = v4ReportingCurrency(stock)
  const r = v4DiscountRate(stock, inputs, rates)
  const g = finite(inputs.growth)
  const selectedBase = positive(inputs.eps ?? inputs.base)
  const cashMedian = positive(inputs.cashMedian)
  const officialBase = positive(stock?.earnings_base) ?? (inputs.baseKind === 'midpoint' && cashMedian
    ? positive(2 * selectedBase - cashMedian)
    : selectedBase)
  const trend = officialBase ? trendAdjustedBase(annual, officialBase, inputs.growth5) : { base: null, trend: null }
  const base = trend.base
  const book = positive(inputs.tangibleBook)
  // Terminal growth is a long-run currency assumption; a temporary growth
  // regime must not turn it into permanent nominal stagnation. The fade itself
  // carries the near-term uncertainty.
  const terminal = V4_POLICY.terminalGrowthByReportingCurrency[report.currency] ?? finite(inputs.terminalGrowthRate)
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
  // Retention is sized by what new capital earns, not by the stocked return on
  // old capital. The increment only governs once it is below the cost of equity;
  // above cost the level ROE keeps the estimate, because buybacks distort book.
  const marginalRoe = financial ? null : incrementalReturnOnEquity(annual)
  const qualityCut = marginalRoe !== null && marginalRoe < r
  const fundingRoe = qualityCut ? marginalRoe : roe
  // Only financials fade ROE, and only consecutive earnings above the cost of
  // equity buy extra time; a bank below its cost of equity keeps the ten-year default.
  const excessYears = financial && r ? excessRoeYears(annual, r) : 0
  const fadeYears = financial ? years + Math.min(V4_POLICY.excessRoeMaxExtension, excessYears) : years
  const cashBase = financial ? null : normalizedCash(annual)
  // When no payout is reported, derive a payout for every growth year from
  // g_t = ROE x (1 - payout_t). This is the same identity in the explicit fade
  // and the terminal value; a single initial payout cannot serve both a 15%
  // growth phase and a 4% perpetuity.
  const reportedPayout = finite(inputs.payoutRatio)
  const payoutRatio = reportedPayout === null ? null : Math.min(1, Math.max(0, reportedPayout))
  const canFadePayout = !financial && payoutRatio === null && fundingRoe > 0 && g <= fundingRoe && terminal <= fundingRoe
  const payoutAt = (growthPct) => payoutForGrowth(growthPct, fundingRoe)
  let payoutSource = financial ? 'not-applicable' : null
  let payoutRate = financial ? 1 : payoutRatio
  let payoutTerminalRate = payoutRate
  if (!financial && payoutRate === null && canFadePayout) {
    payoutRate = payoutAt(g)
    payoutTerminalRate = payoutAt(terminal)
    payoutSource = g === 0 && terminal === 0 ? 'assumed-full' : 'derived'
  } else if (!financial && payoutRate === null && fundingRoe > 0) {
    // A starting or terminal rate above the funding ROE cannot be financed by
    // retained profit alone. Keep the explicitly conservative 10% floor here
    // and flag the gap; the ordinary fade path above is identity-consistent.
    payoutRate = Math.min(1, Math.max(0.1, 1 - g / fundingRoe))
    payoutTerminalRate = payoutRate
    payoutSource = 'derived'
  } else if (!financial && payoutRate === null) {
    payoutRate = g === 0 ? 1 : cashBase !== null ? Math.min(1, Math.max(0.1, cashBase / base)) : 1
    payoutTerminalRate = payoutRate
    payoutSource = g === 0 ? 'assumed-full' : cashBase !== null ? 'cash-conversion' : 'assumed-full'
  } else if (financial) payoutSource = 'not-applicable'
  else payoutSource = 'reported'
  const reinvestedBase = financial ? base : round4(base * payoutRate)
  const cashModelBase = cashBase
  const cashLeads = cashBase !== null && cashBase > base * (1 + V4_POLICY.cashLeadThresholdPct / 100)
  const model = financial ? 'residual-income' : canFadePayout ? 'owner-earnings' : 'earnings-proxy'
  const earningsAt = (discount, growth) => {
    if (financial) return positive(discount) ? residualIncomeValue(book, base, discount, growth, terminal, years, fadeYears)?.fairValue ?? null : null
    if (canFadePayout) return fundingConsistentOwnerValue({ base, fundingRoe, growth, terminalGrowthRate: terminal, discountRate: discount, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth })?.fairValue ?? null
    return presentValue(0, years, discount, growth, reinvestedBase, terminal, inputs.yearsOfTerminalGrowth, false).fairValue
  }
  const cashAt = (discount, growth) => positive(discount) && cashBase !== null
    ? presentValue(0, years, discount, growth, cashBase, terminal, inputs.yearsOfTerminalGrowth, false).fairValue
    : null
  const primary = canFadePayout
    ? fundingConsistentOwnerValue({ base, fundingRoe, growth: g, terminalGrowthRate: terminal, discountRate: r, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth })
    : null
  const mid = financial ? earningsAt(r, g) : primary?.fairValue ?? earningsAt(r, g)
  if (!positive(mid)) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_NO_POSITIVE_VALUE'], payout: { ...payout, ratio: round4(payoutRate), source: payoutSource, terminalRatio: round4(payoutTerminalRate) }, route, crossModelGapPct: null, roe, terminalShare: null, cash: null,
    }
  }
  // The after-capex cash path is a cross-check, not a second term to average
  // into the published number. A disagreement becomes a scenario flag; it
  // cannot be hidden by an arbitrary fixed blend weight.
  let terminalShare = null
  let cash = null
  if (!financial) {
    if (primary) terminalShare = primary.terminalShare
    else if (positive(mid)) {
      const parts = presentValue(0, years, r, g, reinvestedBase, terminal, inputs.yearsOfTerminalGrowth, false)
      if (parts.growthValue + parts.terminalValue > 0) terminalShare = round4(parts.terminalValue / (parts.growthValue + parts.terminalValue))
    }
    const cashMid = cashAt(r, g)
    if (positive(cashMid)) cash = { value: round2(cashMid), base: cashBase, gapPct: round4((cashMid / mid - 1) * 100), basis: stock?.cashflow_basis ?? null }
  }
  const band = bandOf(earningsAt, r, g, terminal, fundingRoe ?? roe,
    cashBase && !financial ? cashAt : null)
  if (v3.band) {
    if (positive(v3.band.low) !== null) band.low = Math.min(band.low ?? Infinity, v3.band.low)
    if (positive(v3.band.high) !== null) band.high = Math.max(band.high ?? -Infinity, v3.band.high)
  }
  const alternative = financial || cashBase === null ? null : cashAt(r, g)
  const crossModelGapPct = alternative ? gapPct(mid, alternative) : null
  const tiny = v3.price > 0 && mid / v3.price < V4_POLICY.tinyPricedBaseRatio
  const reasons = []
  if (!financial && cashBase === null) reasons.push('V4_CASH_UNAVAILABLE')
  if (route.confidence !== 'verified') reasons.push('V4_ROUTE_UNVERIFIED')
  if (crossModelGapPct !== null && crossModelGapPct > V4_POLICY.modelDisagreementPct) reasons.push('V4_MODEL_DISAGREEMENT')
  if (!financial && stock?.cashflow_basis === 'invest') reasons.push('V4_CASH_BASIS_BROAD')
  if (tiny) reasons.push('V4_TINY_PRICED_BASE')
  if (trend.trend) reasons.push('V4_BASE_TREND_ADJUSTED')
  if (excessYears) reasons.push('V4_EXCESS_ROE_EXTENDED')
  if (qualityCut) reasons.push('V4_REINVESTMENT_QUALITY')
  const cashShortfall = cashBase !== null && alternative !== null && alternative < mid * 0.75
  // Trend and excess-ROE reasons are estimated adjustments with their own
  // evidence, not missing or conflicting inputs, so they keep a point estimate.
  const uncertain = reasons.some((reason) => reason !== 'V4_BASE_TREND_ADJUSTED' && reason !== 'V4_EXCESS_ROE_EXTENDED' && reason !== 'V4_REINVESTMENT_QUALITY')
  const comparability = tiny ? 'non-comparable' : uncertain || cashShortfall ? 'scenario' : 'comparable'
  return {
    status: 'ok', value: round2(mid), band, terminalShare, cash, model, comparability,
    pointEstimateAllowed: comparability === 'comparable', reasons,
    payout: { ...payout, ratio: financial ? null : round4(payoutRate), source: payoutSource, terminalRatio: financial ? null : round4(payoutTerminalRate) }, route,
    crossModelGapPct, diagnosticValue: round2(alternative), roe, cashBase,
    growth: { start: g, low: Math.max(0, g - V4_POLICY.growthSpread), high: Math.min(g + V4_POLICY.growthSpread, 15, fundingRoe ?? roe ?? 15) },
    // Diagnostics only: they never move the published value. `v3Base` is the base
    // v3 adopted (it can be a cash/earnings midpoint); `earningsBase` is the
    // official selected earnings side this model starts from; `cashBase` is the
    // three-year cash median; `cashImpact` is the signed cash effect on the base.
    inputs: {
      base: financial ? base : canFadePayout
        ? equivalentLevelBase(primary, r, g, terminal, years, inputs.yearsOfTerminalGrowth)
        : reinvestedBase,
      earningsBase: base,
      officialEarningsBase: officialBase,
      baseTrend: trend.trend,
      excessRoeYears: financial ? excessYears : null,
      residualFadeYears: financial ? fadeYears : null,
      marginalRoe,
      fundingRoe,
      reinvestedBase,
      cashBase,
      cashModelBase,
      payoutRatio: financial ? null : round4(payoutRate),
      payoutTerminalRatio: financial ? null : round4(payoutTerminalRate),
      payoutSource,
      v3Base: selectedBase,
      cashLead: cashLeads,
      cashUplift: financial || cashBase === null ? 0 : round4(cashBase - base),
      cashImpact: financial || cashBase === null ? 0 : round4(alternative - mid),
      cashRelation: financial ? 'not-applicable' : cashBase === null ? 'missing'
        : cashBase > base ? 'above-earnings' : cashBase < base ? 'below-earnings' : 'equal-to-earnings',
      baseSource: financial ? 'residual-income' : canFadePayout ? 'funding-consistent-owner-earnings' : 'reinvested-earnings',
      book,
      reportingCurrency: report.currency,
      reportingCurrencySource: report.source,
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
