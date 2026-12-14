import { presentValue, residualIncomeValue } from './dcf.js'
import { rateForCurrency } from './riskFree.js'
import { assessIncrementalReturn, EVIDENCE_TIER } from './incrementalReturn.js'

export const V4_POLICY = Object.freeze({
  version: 'v4-shadow-12',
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
// F08: When the trend is declining and the incremental return is below the cost
// of equity, the model flags persistent deterioration — it does NOT assume a
// cyclical recovery to positive growth.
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
      // F08: persistent deterioration flag — set later when marginalRoe is known.
      persistentDecline: false,
    },
  }
}

// Consecutive latest fiscal years with earnings above the cost of equity and
// positive book. Ten years is the default fade; reliable excess earns up to five
// more years before the premium dies.
// F10: Verify fiscal-year continuity — gaps or non-annual intervals break the
// streak. Also check that the latest year still exceeds the cost of equity;
// a bank that has fallen below r does not get extra fade years for old history.
function excessRoeYears (annual, r) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
  if (rows.length === 0) return 0
  // F10: The latest year must still be above cost — no automatic recovery.
  const latest = rows.at(-1)
  const latestEps = positive(latest.eps_without_nri)
  const latestBook = positive(latest.book_value_per_share)
  if (latestEps === null || latestBook === null || latestEps / latestBook * 100 <= r) return 0

  let count = 0
  let prevYear = null
  for (let index = rows.length - 1; index >= 0 && count < V4_POLICY.excessRoeMaxYears; index--) {
    const row = rows[index]
    const yearStr = String(row.date).slice(0, 4)
    const yearNum = Number(yearStr)
    if (!Number.isFinite(yearNum)) break

    // F10: Check fiscal-year continuity — a gap > 2 years breaks the streak.
    if (prevYear !== null && prevYear - yearNum > 2) break
    prevYear = yearNum

    const eps = positive(row.eps_without_nri)
    const book = positive(row.book_value_per_share)
    if (eps === null || book === null || eps / book * 100 <= r) break
    count++
  }
  return count
}

// F06: Incremental return on equity with evidence tiering.
// Delegates to assessIncrementalReturn which classifies data quality into
// tiers A–D and preserves negative/low increments instead of silently
// discarding them and falling back to the level ROE.
function incrementalReturnOnEquity (annual, { levelRoe = null, discountRate = null } = {}) {
  const assessment = assessIncrementalReturn(annual, { levelRoe, discountRate })
  // Tier D means the estimate is too distorted to use.
  if (assessment.tier === EVIDENCE_TIER.D) return null
  return assessment.incrementalRoe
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
  // A zeroed negative-growth base keeps 0% terminal instead of assuming recovery.
  const terminal = g === 0 && inputs.regimeUncertain === true
    ? 0
    : V4_POLICY.terminalGrowthByReportingCurrency[report.currency] ?? finite(inputs.terminalGrowthRate)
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
  const marginalRoe = financial ? null : incrementalReturnOnEquity(annual, { levelRoe: roe, discountRate: r })
  const qualityCut = marginalRoe !== null && marginalRoe < r
  const fundingRoe = qualityCut ? marginalRoe : roe
  // Only financials fade ROE, and only consecutive earnings above the cost of
  // equity buy extra time; a bank below its cost of equity keeps the ten-year default.
  const excessYears = financial && r ? excessRoeYears(annual, r) : 0
  const fadeYears = financial ? years + Math.min(V4_POLICY.excessRoeMaxExtension, excessYears) : years
  // F08: Persistent decline detection — when the trend is declining AND the
  // incremental return on new capital is below the cost of equity, the model
  // does NOT assume a cyclical recovery. Growth is capped at zero.
  const persistentDecline = trend.trend?.direction === 'declining'
    && marginalRoe !== null && marginalRoe < r
  if (persistentDecline && g > 0) {
    trend.trend.persistentDecline = true
  }
  const effectiveG = persistentDecline ? 0 : g
  const cashBase = financial ? null : normalizedCash(annual)
  // Reported payout is unavailable upstream, so approximate what the earnings
  // base must retain to fund growth; the 0.1 floor ignores external capital.
  const reportedPayout = finite(inputs.payoutRatio)
  const payoutRatio = reportedPayout === null ? null : Math.min(1, Math.max(0, reportedPayout))
  // With no growth there is nothing to fund, so every earning can be paid out;
  // only financials skip retention entirely.
  const payoutSource = financial ? 'not-applicable' : payoutRatio !== null ? 'reported'
    : effectiveG === 0 ? 'assumed-full' : fundingRoe ? 'derived' : cashBase !== null ? 'cash-conversion' : 'assumed-full'
  const payoutRate = financial ? 1 : payoutRatio ?? (effectiveG === 0 ? 1 : fundingRoe ? Math.min(1, Math.max(0.1, 1 - effectiveG / fundingRoe))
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
    if (financial) return positive(discount) ? residualIncomeValue(book, flow, discount, growth, terminal, years, fadeYears)?.fairValue ?? null : null
    return presentValue(0, years, discount, growth, flow, terminal, inputs.yearsOfTerminalGrowth, false).fairValue
  }
  const mid = valueAt(r, effectiveG)
  if (!positive(mid)) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_NO_POSITIVE_VALUE'], payout: { ...payout, ratio: round4(payoutRate), source: payoutSource }, route, crossModelGapPct: null, roe, terminalShare: null, cash: null,
    }
  }
  // F01: Compute independent earnings-path and cash-path values for divergence
  // measurement. The blended mid already incorporates a cash weight, so comparing
  // it against the cash side understates the true earnings-versus-cash divergence.
  const earningsValue = financial || cashBase === null ? null : valueAt(r, effectiveG, reinvestedBase)
  const cashValue = financial || cashBase === null ? null : valueAt(r, effectiveG, cashBase)
  // Terminal share and the after-capex cash cross-check reuse the published path.
  let terminalShare = null
  let cash = null
  if (!financial) {
    const parts = presentValue(0, years, r, effectiveG, ownerBase, terminal, inputs.yearsOfTerminalGrowth, false)
    if (parts.growthValue + parts.terminalValue > 0) terminalShare = round4(parts.terminalValue / (parts.growthValue + parts.terminalValue))
    const cashMid = cashValue
    if (positive(cashMid)) cash = { value: round2(cashMid), base: cashBase, gapPct: earningsValue ? gapPct(earningsValue, cashMid) : round4((cashMid / mid - 1) * 100) }
  }
  const band = bandOf(valueAt, r, effectiveG, terminal, cashBase ? 15 : roe,
    cashBase && !financial ? (discount, growth) => valueAt(discount, growth, cashBase) : null)
  if (v3.band) {
    if (positive(v3.band.low) !== null) band.low = Math.min(band.low ?? Infinity, v3.band.low)
    if (positive(v3.band.high) !== null) band.high = Math.max(band.high ?? -Infinity, v3.band.high)
  }
  const crossModelGapPct = earningsValue && cashValue ? gapPct(earningsValue, cashValue) : null
  const alternative = cashValue
  const tiny = v3.price > 0 && mid / v3.price < V4_POLICY.tinyPricedBaseRatio
  const reasons = []
  if (!financial && cashBase === null) reasons.push('V4_CASH_UNAVAILABLE')
  if (route.confidence !== 'verified') reasons.push('V4_ROUTE_UNVERIFIED')
  if (crossModelGapPct !== null && crossModelGapPct > V4_POLICY.modelDisagreementPct) reasons.push('V4_MODEL_DISAGREEMENT')
  if (tiny) reasons.push('V4_TINY_PRICED_BASE')
  if (trend.trend) reasons.push('V4_BASE_TREND_ADJUSTED')
  if (excessYears) reasons.push('V4_EXCESS_ROE_EXTENDED')
  if (qualityCut) reasons.push('V4_REINVESTMENT_QUALITY')
  if (persistentDecline) reasons.push('V4_PERSISTENT_DECLINE')
  const cashShortfall = cashBase !== null && cashBase < reinvestedBase * 0.75
  // Trend and excess-ROE reasons are estimated adjustments with their own
  // evidence, not missing or conflicting inputs, so they keep a point estimate.
  const uncertain = reasons.some((reason) => reason !== 'V4_BASE_TREND_ADJUSTED' && reason !== 'V4_EXCESS_ROE_EXTENDED' && reason !== 'V4_REINVESTMENT_QUALITY')
  const comparability = tiny ? 'non-comparable' : uncertain || cashShortfall ? 'scenario' : 'comparable'
  return {
    status: 'ok', value: round2(mid), band, terminalShare, cash, model, comparability,
    pointEstimateAllowed: comparability === 'comparable', reasons,
    payout: { ...payout, ratio: financial ? null : round4(payoutRate), source: payoutSource }, route,
    crossModelGapPct, diagnosticValue: round2(alternative), roe, cashBase,
    growth: { start: effectiveG, low: Math.max(0, effectiveG - V4_POLICY.growthSpread), high: Math.min(effectiveG + V4_POLICY.growthSpread, 15, cashBase ? 15 : roe ?? 15) },
    // Diagnostics only: they never move the published value. `v3Base` is the base
    // v3 adopted (it can be a cash/earnings midpoint); `earningsBase` is the
    // official selected earnings side this model starts from; `cashBase` is the
    // three-year cash median; `cashImpact` is the signed cash effect on the base.
    inputs: {
      base: ownerBase,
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
