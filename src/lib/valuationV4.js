import { presentValue, residualIncomeValue, fundingConsistentOwnerEarnings, fundingConsistentOwnerBand } from './dcf.js'
import { rateForCurrency } from './riskFree.js'
import { officialGrowth, retentionCap } from './assumptions.js'
import { standardizedAnnual } from './stockRecord.js'
import { buildTrialContext, runValuation } from './valuationContext.js'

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
  // The empirical incremental return sizes retention on new capital. It is chosen
  // from financial evidence, not by whether it is above or below the discount rate.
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
  // Hong Kong rows need an explicit, verified reporting-currency record. The
  // quote unit, listing venue and a provider's normalized fundamentals currency
  // are not substitutes for the audited statement currency.
  if (stock?.exchange_ === 'HKSE') return { currency: null, source: 'missing' }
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
  const allRows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date && finite(row.eps_without_nri) !== null)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
  const rows = allRows.slice(-5)
  // Do not fit a trend across a skipped or loss-making year: the x-axis would
  // pretend the missing observation was a normal annual step.
  if (rows.length < 4 || rows.some((row) => !(positive(row.eps_without_nri) !== null))) return { base, trend: null }
  for (let i = 1; i < rows.length; i++) {
    const earlier = fiscalClose(rows[i - 1].date); const later = fiscalClose(rows[i].date)
    if (!earlier || !later || !consecutiveFiscalCloses(earlier, later)) return { base, trend: null }
  }
  const xs = rows.map((row) => Number(String(row.date).slice(0, 4)))
  const ys = rows.map((row) => Math.log(positive(row.eps_without_nri)))
  const meanX = xs.reduce((sum, value) => sum + value, 0) / rows.length
  const meanY = ys.reduce((sum, value) => sum + value, 0) / rows.length
  const slope = xs.reduce((sum, x, index) => sum + (x - meanX) * (ys[index] - meanY), 0)
    / xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0)
  const history = finite(growth5)
  if (Math.abs(slope) < 0.01 || history === null || Math.sign(history) !== Math.sign(slope)) {
    return { base, trend: null }
  }
  const fitted = round4(Math.exp(meanY + slope * (xs.at(-1) - meanX)))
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
    const current = fiscalClose(rows[index].date)
    const newer = index < rows.length - 1 ? fiscalClose(rows[index + 1].date) : null
    if (count > 0 && (!current || !newer || !consecutiveFiscalCloses(current, newer))) break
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
 * Public compatibility name for the owner-earnings path. The next-year timing
 * and the payout identity live in dcf.js so the calculator, sensitivity table
 * and reverse solver cannot drift from the published value.
 */
export function fundingConsistentOwnerValue (input) {
  return fundingConsistentOwnerEarnings(input)
}

// Earnings added per share over the capital added per share across the last up
// to five fiscal intervals. A level ROE can be high on legacy assets while the
// next retained dollar earns much less; only the incremental return funds growth.
// Book must actually grow, and a non-positive or absurd increment is ignored.
function incrementalReturnOnEquity (annual) {
  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date)
    .sort((left, right) => String(left.date).localeCompare(String(right.date)))
    .slice(-6)
  if (rows.length < 4) return null
  // Keep missing/loss years in the window. Dropping them makes a trend across
  // the gap look consecutive; require the complete comparable sequence instead.
  for (let i = 1; i < rows.length; i++) {
    const earlier = fiscalClose(rows[i - 1].date); const later = fiscalClose(rows[i].date)
    if (!earlier || !later || !consecutiveFiscalCloses(earlier, later)) return null
  }
  if (rows.some((row) => positive(row.book_value_per_share) === null || finite(row.eps_without_nri) === null)) return null
  const first = rows[0]
  const last = rows.at(-1)
  const addedBook = last.book_value_per_share - first.book_value_per_share
  const addedEps = last.eps_without_nri - first.eps_without_nri
  if (!(addedBook > 0) || addedBook < first.book_value_per_share * 0.05 || !(addedEps > 0)) return null
  const value = round4(addedEps / addedBook * 100)
  return value >= 2 && value <= 100 ? value : null
}


// One resolution of the required return. Yield observation, equity premium, floor
// and cap are recorded together so the published rate row cannot say USD while
// the arithmetic used CNY. A missing local yield falls back to 10%; it does not
// borrow the previous quote-currency proxy by accident.
function v4RateEvidence (stock, inputs, rates) {
  const report = v4ReportingCurrency(stock)
  let row = null
  if (inputs.rate?.source === 'caller' && finite(inputs.rate.value) !== null) {
    row = { value: finite(inputs.rate.value), asOf: inputs.rate.asOf ?? null, source: 'caller', proxy: null }
  } else if (report.currency && rates) {
    const got = rateForCurrency(rates, report.currency)
    if (got && got.value != null && finite(got.value) !== null) row = { value: Number(got.value), asOf: got.asOf ?? null, source: got.source || 'snapshot', proxy: got.proxy ?? null, currency: got.currency }
  } else if (inputs.rate?.currency === report.currency && inputs.rate?.source !== 'fallback' && finite(inputs.rate?.value) !== null) {
    row = { value: finite(inputs.rate.value), asOf: inputs.rate.asOf ?? null, source: inputs.rate.source || 'snapshot', proxy: inputs.rate.proxy ?? null }
  }
  const yieldPct = row ? round4(row.value) : null
  const beforeLimits = yieldPct === null ? V4_POLICY.discountFloor : yieldPct + V4_POLICY.equityPremium
  const capped = Math.min(V4_POLICY.discountMax, beforeLimits)
  const discountRate = round4(Math.max(V4_POLICY.discountFloor, capped))
  return {
    currency: report.currency ?? null,
    yieldPct,
    yieldAsOf: row?.asOf ?? null,
    yieldSource: row?.source ?? 'fallback',
    proxyCurrency: row?.proxy ?? null,
    equityPremium: V4_POLICY.equityPremium,
    requiredReturnPct: round4(beforeLimits),
    discountRate,
    floorPct: V4_POLICY.discountFloor,
    capPct: V4_POLICY.discountMax,
    floorApplied: beforeLimits < V4_POLICY.discountFloor,
    capApplied: beforeLimits > V4_POLICY.discountMax,
    fallbackApplied: yieldPct === null,
    fallbackReason: yieldPct === null ? (report.currency ? 'local-yield-missing' : 'reporting-currency-missing') : null,
  }
}

export function evaluateV4 (stock, annual = [], { v3, roe: roeOverride = null, rates = null } = {}) {
  if (!v3) throw new Error('v4 shadow valuation requires the v3 result')
  annual = standardizedAnnual(stock, annual)
  const payout = payoutCoverage(annual)
  const route = routeEvidence(stock, annual)
  const inputs = v3.inputs || {}
  const onlyInheritedCashVeto = v3.status !== 'ok' && Array.isArray(v3.reasons) && v3.reasons.length === 1 && v3.reasons[0] === 'CASH_UNRECONCILED'
  if (v3.status !== 'ok' && !onlyInheritedCashVeto) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model: null, comparability: 'refused', pointEstimateAllowed: false, terminalShare: null, cash: null,
      reasons: v3.reasons, payout: { ...payout, ratio: null, source: 'unavailable' }, route, crossModelGapPct: null,
    }
  }
  const report = v4ReportingCurrency(stock)
  if (!report.currency && stock?.exchange_ === 'HKSE') {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model: null, comparability: 'refused', pointEstimateAllowed: false, terminalShare: null, cash: null,
      reasons: ['UNIT_UNRECONCILED'], payout: { ...payout, ratio: null, source: 'unavailable' }, route,
      crossModelGapPct: null,
    }
  }
  const rateEvidence = v4RateEvidence(stock, inputs, rates)
  const r = rateEvidence.discountRate
  let g = finite(inputs.growth)
  const selectedBase = positive(inputs.eps ?? inputs.base)
  const cashMedian = positive(inputs.cashMedian)
  const officialBase = positive(stock?.earnings_base) ?? (inputs.baseKind === 'midpoint' && cashMedian
    ? positive(2 * selectedBase - cashMedian)
    : selectedBase)
  const trend = officialBase ? trendAdjustedBase(annual, officialBase, inputs.growth5) : { base: null, trend: null }
  const base = trend.base
  const book = positive(inputs.tangibleBook)
  const financial = route.financial
  const sustainableGrowth = financial ? null : retentionCap({ base, tangibleBook: book, payoutRatio: inputs.payoutRatio })
  // Recompute the growth envelope from v4's own earnings base. The v3 copy
  // may have been capped with its cash-blended base; cash must not change the
  // owner-earnings value indirectly after it becomes a cross-check only.
  const growthEvidence = !financial && (inputs.growth10 != null || inputs.growth5 != null)
    ? officialGrowth({ growth10: inputs.growth10, growth5: inputs.growth5, hasPositiveBase: base > 0 && positive(inputs.epsLatest) !== null, sustainableGrowth, financial: false })
    : null
  if (growthEvidence && growthEvidence.adopted !== null) g = growthEvidence.adopted
  const terminal = V4_POLICY.terminalGrowthByReportingCurrency[report.currency] ?? finite(inputs.terminalGrowthRate)
  const years = finite(inputs.years)
  if (!r || g === null || !base || terminal === null || !years) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model: null, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_INPUT_MISSING'], payout: { ...payout, ratio: null, source: 'unavailable' }, route, crossModelGapPct: null, terminalShare: null, cash: null, rateEvidence,
    }
  }
  const levelRoe = book ? round4(base / book * 100) : null
  // The return a new dollar can earn is a financial fact. The cost of equity
  // does not choose the operating path; r discounts the path that the
  // incremental-return evidence selected instead of switching it at a threshold.
  const marginalRoe = financial ? null : incrementalReturnOnEquity(annual)
  const providedRoe = positive(roeOverride)
  const fundingRoe = providedRoe ?? (financial ? levelRoe : (marginalRoe ?? levelRoe))
  const fundingRoeSource = providedRoe ? 'provided-roe' : financial ? 'book-equity' : marginalRoe !== null ? 'incremental-return' : levelRoe !== null ? 'level-roe-fallback' : null
  const qualityCut = marginalRoe !== null && levelRoe !== null && marginalRoe < levelRoe
  const excessYears = financial && r ? excessRoeYears(annual, r) : 0
  const fadeYears = financial ? years + Math.min(V4_POLICY.excessRoeMaxExtension, excessYears) : years
  const cashBase = financial ? null : normalizedCash(annual)
  const cashModelBase = cashBase
  const reportedPayout = finite(inputs.payoutRatio)
  const payoutRatio = reportedPayout === null ? null : Math.min(1, Math.max(0, reportedPayout))
  const canFadePayout = !financial && payoutRatio === null && fundingRoe > 0
  let payoutSource = financial ? 'not-applicable' : null
  let payoutRate = financial ? 1 : payoutRatio
  let payoutTerminalRate = payoutRate
  let primary = null
  if (canFadePayout) {
    primary = fundingConsistentOwnerEarnings({ base, fundingRoe, growth: g, terminalGrowthRate: terminal, discountRate: r, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth })
    payoutRate = primary?.payoutStart ?? null
    payoutTerminalRate = primary?.payoutTerminal ?? null
    payoutSource = 'funding-consistent'
  } else if (financial) {
    payoutSource = 'not-applicable'
  } else if (payoutRate === null && fundingRoe > 0) {
    payoutRate = g === 0 ? 1 : 0
    payoutTerminalRate = payoutRate
    payoutSource = g === 0 ? 'assumed-full' : 'unfunded-growth'
  } else if (payoutRate === null) {
    // A cash conversion rate turns median cash into distributable dollars.
    // That is a cash proxy, not an independent cash cross-check.
    payoutRate = g === 0 ? 1 : cashBase !== null ? Math.min(1, Math.max(0.1, cashBase / base)) : 1
    payoutTerminalRate = payoutRate
    payoutSource = g === 0 ? 'assumed-full' : cashBase !== null ? 'cash-conversion' : 'assumed-full'
  } else if (payoutRate !== null) payoutSource = 'reported'
  const reinvestedBase = financial ? base : round4(base * payoutRate)
  const cashLeads = cashBase !== null && cashBase > base * (1 + V4_POLICY.cashLeadThresholdPct / 100)
  const model = financial ? 'residual-income' : canFadePayout ? 'owner-earnings' : 'earnings-proxy'
  const earningsAt = (discount, growth) => {
    if (financial) return positive(discount) ? residualIncomeValue(book, base, discount, growth, terminal, years, fadeYears)?.fairValue ?? null : null
    if (canFadePayout) return fundingConsistentOwnerEarnings({ base, fundingRoe, growth, terminalGrowthRate: terminal, discountRate: discount, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth })?.fairValue ?? null
    return presentValue(0, years, discount, growth, reinvestedBase, terminal, inputs.yearsOfTerminalGrowth, false).fairValue
  }
  const cashAt = (discount, growth) => positive(discount) && cashBase !== null
    ? presentValue(0, years, discount, growth, cashBase, terminal, inputs.yearsOfTerminalGrowth, false).fairValue
    : null
  const mid = financial ? earningsAt(r, g) : primary?.fairValue ?? earningsAt(r, g)
  if (!positive(mid)) {
    return {
      status: 'refused', value: null, band: { low: null, mid: null, high: null },
      model, comparability: 'refused', pointEstimateAllowed: false,
      reasons: ['V4_NO_POSITIVE_VALUE'], payout: { ...payout, ratio: round4(payoutRate), source: payoutSource, terminalRatio: round4(payoutTerminalRate) }, route, crossModelGapPct: null, roe: levelRoe, terminalShare: null, cash: null, rateEvidence,
    }
  }
  // Cash is a cross-check only. It never enters the main value or main band,
  // and a cash-conversion payout is labelled as using the same observation.
  let terminalShare = null
  let cash = null
  if (!financial) {
    if (primary) terminalShare = primary.terminalShare
    else if (positive(mid)) {
      const parts = presentValue(0, years, r, g, reinvestedBase, terminal, inputs.yearsOfTerminalGrowth, false)
      if (parts.growthValue + parts.terminalValue > 0) terminalShare = round4(parts.terminalValue / (parts.growthValue + parts.terminalValue))
    }
    const cashMid = cashAt(r, g)
    if (positive(cashMid)) cash = { value: round2(cashMid), base: cashBase, gapPct: round4((cashMid / mid - 1) * 100), basis: stock?.cashflow_basis ?? null, independence: payoutSource === 'cash-conversion' ? 'same-observation' : 'independent' }
  }
  // Main band: the same owner model's four discount/growth scenes. Cash and
  // the frozen v3 envelope are separate diagnostics, not part of the main range.
  const band = financial ? bandOf(earningsAt, r, g, terminal, fundingRoe ?? levelRoe)
    : canFadePayout ? fundingConsistentOwnerBand({ base, fundingRoe, growth: g, terminalGrowthRate: terminal, discountRate: r, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth })
      : bandOf(earningsAt, r, g, terminal, fundingRoe ?? levelRoe)
  const extendedValues = [band.low, band.high, positive(cashAt(r, g)), positive(v3.band?.low), positive(v3.band?.high)].filter((x) => x !== null)
  const extendedBand = extendedValues.length ? { low: Math.min(...extendedValues), high: Math.max(...extendedValues) } : null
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
  if (canFadePayout && marginalRoe === null && providedRoe === null) reasons.push('V4_FUNDING_ROE_LEVEL_ONLY')
  if (!financial && fundingRoe > 0 && Math.max(g, terminal) > fundingRoe) reasons.push('V4_GROWTH_EXCEEDS_FUNDING_ROE')
  if (!financial && !canFadePayout) reasons.push('V4_PROXY_PATH')
  if (payoutSource === 'cash-conversion') reasons.push('V4_CASH_PROXY_UNINDEPENDENT')
  const cashShortfall = cashBase !== null && alternative !== null && alternative < mid * 0.75
  if (cashShortfall) reasons.push('V4_CASH_SHORTFALL')
  const pointReasons = new Set(['V4_BASE_TREND_ADJUSTED', 'V4_EXCESS_ROE_EXTENDED', 'V4_REINVESTMENT_QUALITY'])
  const uncertain = reasons.some((reason) => !pointReasons.has(reason))
  const comparability = tiny ? 'non-comparable' : uncertain ? 'scenario' : 'comparable'
  const fundingRoeScenarios = []
  if (canFadePayout) {
    const seen = new Set()
    for (const [label, value] of [['incremental', marginalRoe], ['book-level', levelRoe], ['cost-of-equity', r]]) {
      if (!(value > 0) || seen.has(round4(value))) continue
      seen.add(round4(value))
      const scenario = fundingConsistentOwnerEarnings({ base, fundingRoe: value, growth: g, terminalGrowthRate: terminal, discountRate: r, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth })
      fundingRoeScenarios.push({ label, fundingRoe: round4(value), value: scenario?.fairValue ?? null, externalFunding: Boolean(scenario?.externalFunding), externalEquityFundingPv: scenario?.externalEquityPv ?? 0 })
    }
  }
  const convergeOwner = canFadePayout
    ? fundingConsistentOwnerEarnings({ base, fundingRoe, growth: g, terminalGrowthRate: terminal, discountRate: r, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth, terminalReturnMode: 'converge-to-cost' })
    : null
  const terminalReturnScenarios = canFadePayout ? [
    { mode: 'maintain-excess-return', terminalReturnPct: round4(fundingRoe), value: round2(primary?.fairValue ?? null), externalFunding: Boolean(primary?.externalFunding), externalEquityFundingPv: primary?.externalEquityPv ?? 0 },
    { mode: 'converge-to-cost', terminalReturnPct: round4(r), value: round2(convergeOwner?.fairValue ?? null), externalFunding: Boolean(convergeOwner?.externalFunding), externalEquityFundingPv: convergeOwner?.externalEquityPv ?? 0 },
  ] : []
  // Growth above the evidence-based funding return is not silently funded. The
  // primary path allows negative distributions (new equity) and discloses the PV
  // of the contribution. The alternative caps growth at the internally fundable
  // rate; it is a diagnostic scenario, not a second headline.
  let selfFundedScenario = null
  if (canFadePayout && primary?.externalFunding) {
    const selfGrowth = Math.min(g, fundingRoe)
    const selfTerminal = Math.min(terminal, fundingRoe)
    const selfValue = fundingConsistentOwnerEarnings({ base, fundingRoe, growth: selfGrowth, terminalGrowthRate: selfTerminal, discountRate: r, years, yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth })?.fairValue ?? null
    selfFundedScenario = { growth: round4(selfGrowth), terminalGrowthRate: round4(selfTerminal), value: round2(selfValue) }
  }
  const firstYearEarnings = canFadePayout ? round4(base * (1 + g / 100)) : null
  const firstYearDistributable = canFadePayout && primary ? round4(firstYearEarnings * payoutRate) : null
  const firstYearReinvestment = canFadePayout && primary ? round4(firstYearEarnings - firstYearDistributable) : null
  const valuationPath = financial ? 'residual-income' : canFadePayout ? 'owner-funding-consistent' : payoutSource === 'cash-conversion' ? 'cash-conversion-proxy' : payoutSource === 'reported' ? 'reported-payout-proxy' : payoutSource === 'unfunded-growth' ? 'unfunded-growth-proxy' : 'assumed-payout-proxy'
  // The writer's final pricing call is the same runner every trial and grid cell
  // uses. Up to here is evidence selection; from here the context is the contract.
  const pricedContext = buildTrialContext({
    valuationPath,
    symbol: stock?.symbol ?? null,
    base,
    valuationBase: financial || canFadePayout ? base : reinvestedBase,
    growth: g,
    discountRate: r,
    terminalGrowthRate: terminal,
    years,
    yearsOfTerminalGrowth: inputs.yearsOfTerminalGrowth,
    tbv: book ?? 0,
    fadeYears: financial ? fadeYears : null,
    fundingRoe,
    levelRoe,
    payoutRatio: financial ? null : round4(payoutRate),
    addToFairValue: false,
    currency: report.currency,
  })
  const priced = runValuation(pricedContext)
  if (priced.status !== 'ok') throw new Error('canonical V4 valuation could not be priced: ' + valuationPath)
  return {
    status: 'ok', value: priced.value, band: priced.band, terminalShare: priced.terminalShare ?? terminalShare, cash, model, comparability,
    pointEstimateAllowed: comparability === 'comparable', reasons,
    payout: { ...payout, ratio: financial ? null : round4(payoutRate), source: payoutSource, terminalRatio: financial ? null : round4(payoutTerminalRate) }, route,
    crossModelGapPct, diagnosticValue: round2(alternative), roe: levelRoe, cashBase, extendedBand, rateEvidence,
    growth: { start: g, low: Math.max(0, g - V4_POLICY.growthSpread), high: Math.min(g + V4_POLICY.growthSpread, 15, fundingRoe ?? levelRoe ?? 15) },
    inputs: {
      base,
      earningsBase: base,
      officialEarningsBase: officialBase,
      baseTrend: trend.trend,
      excessRoeYears: financial ? excessYears : null,
      residualFadeYears: financial ? fadeYears : null,
      marginalRoe,
      fundingRoe,
      fundingRoeSource,
      fundingRoeScenarios,
      terminalReturnScenarios,
      selfFundedScenario,
      externalEquityFundingPv: primary?.externalEquityPv ?? 0,
      levelRoe,
      qualityCut,
      sustainableGrowth,
      growthEvidence,
      reinvestedBase,
      firstYearEarnings,
      firstYearDistributable,
      firstYearReinvestment,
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
      baseSource: financial ? 'residual-income' : canFadePayout ? 'funding-consistent-owner-earnings' : payoutSource === 'cash-conversion' ? 'cash-conversion-proxy' : payoutSource === 'reported' ? 'reported-payout-proxy' : 'assumed-payout-proxy',
      valuationPath,
      cashEvidence: financial ? 'not-applicable' : payoutSource === 'cash-conversion' ? 'same-observation-cash-proxy' : cashBase === null ? 'missing' : 'independent-cross-check',
      externalFunding: Boolean(primary?.externalFunding),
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
