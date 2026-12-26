// ValueProbe public policy v3: the single place that decides which inputs the
// published intrinsic value uses, and which caveats travel with it. Pure
// functions only -- the browser, the tests and scripts/policy-values.mjs all call
// this module, so the committed artifact and the screen cannot drift apart.
//
// Editing POLICY_V1 or the policy functions changes every published number. Bump POLICY_VERSION and
// update POLICY_V1_HASH in the same change; verify-data fails otherwise.
import { adoptGrowth, officialGrowth, retentionCap, MAX_UNDERWRITTEN_GROWTH, MIN_CLEAN_YEARS, REGIME_GAP_PP, BAND_GROWTH_SPREAD } from './assumptions'
import { cashflowCurrency, reportingCurrency, reportingCurrencySource, rateForCurrency, EQUITY_PREMIUM, FALLBACK_DISCOUNT_RATE, REQUIRED_RETURN_FLOOR } from './riskFree'
import { blendOfficialBase, DCF_DEFAULTS, marginOfSafety, preferredEps, presentValue, residualIncomeValue, round2, valueBand } from './dcf'
import { evaluateV4, V4_POLICY } from './valuationV4'
import { orderBy, REASON, REASON_ORDER, WARNING, WARNING_ORDER } from './reasons'
import { quoteUnitUnreconciled, quoteUnitReconciliation } from './unreconciledUnits'
import { assertPreparedStock } from './stockRecord'
import { quoteComparisonAvailability } from './comparisonEligibility'
import { buildCurrencyBasis, normalizedUnitBasis } from './currencyBasis'
import { FED_BANK_ROUTE_EVIDENCE } from '../config/industry'

export const POLICY_VERSION = 'v4'

/** Frozen v3 release label: research replays still reproduce v3, not the published v4. */
export const POLICY_V3_VERSION = 'v3'

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child)
    Object.freeze(value)
  }
  return value
}

export const POLICY_V1 = deepFreeze({
  version: 'v3',
  // Semantics added in v3; listed here so the pinned hash changes with them.
  revision: {
    classification: 'industry+ocf+columns',
    terminalBoundary: 'shared-effective-growth',
    band: 'official-path-plus-minus-2pp-missing-limits-unknown',
    cashCrossCheck: 'midpoint-when-gap-50-to-200-extreme-cash-bounded-refused',
    earningsBase: 'weighted-step-or-cash-bounded-fallback',
    publicationGate: 'cash-unreconciled-over-3x-and-cross-listing-gap-review',
    officialGrowth: 'slower-window-15-and-retention',
    insuranceEvidence: 'underwriting-insurers',
    requiredReturn: 'floor-10-or-reporting-10y-ceil-plus-6',
    baseDisclosure: 'component-list',
    quoteUnits: 'convert-per-share-to-quote-before-valuation-gate',
  },
  trialOnlyIndustries: ['reit', 'refining'],
  // Repeatable earning power: five-year normalised EPS. With M≈D, owner
  // earnings equal that figure. After-capex cash is a cross-check only.
  basis: 'repeatable-earnings',
  model: { nonFinancial: 'owner', financialInstitution: 'residual' },
  horizon: {
    years: DCF_DEFAULTS.years,
    terminalGrowthRate: DCF_DEFAULTS.terminalGrowthRate,
    yearsOfTerminalGrowth: DCF_DEFAULTS.yearsOfTerminalGrowth,
  },
  growth: {
    windowYears: 10,
    cap: MAX_UNDERWRITTEN_GROWTH,
    shortHistory: 'disclose-only',
    cleanYears: MIN_CLEAN_YEARS,
    regimeGapPp: REGIME_GAP_PP,
    retention: 'hard-cap-rr-roe',
    // Through-cycle detection stays in valuationBase as a research diagnostic.
    // It is not an official earnings-base rule.
    // When both windows exist, each is floored at 0% and capped at 15%, and
    // the slower is the official start; that start is also capped at g*,
    // the retained-return ceiling, when book and the official base can
    // support one. Negative history starts at 0%, fades to the default
    // terminal, and carries REGIME_UNCERTAIN. Opposite-sign windows also
    // carry REGIME_UNCERTAIN. Missing windows with a positive repeatable
    // base start at 0% and still fade to the default terminal. The published
    // range moves growth ±2 points around this already-constrained start
    // and does not reopen the 15% cap.
    negative: 'zero-start-default-terminal',
    missingWindow: 'zero-start',
  },
  discount: {
    rule: 'max(floor, local-10y-ceil+6)',
    spread: EQUITY_PREMIUM,
    rounding: 'ceil',
    floor: REQUIRED_RETURN_FLOOR,
    // The rate follows the enterprise reporting currency, under one market-wide
    // formula. Published per-share values stay in the listing/quote currency.
    currency: 'reporting',
    hkdProxy: 'USD',
    // A missing local yield keeps the value and uses the disclosed 10% fallback;
    // the entry carries a RATE_FALLBACK warning and the rate row says so.
    missing: 'fallback',
    fallback: FALLBACK_DISCOUNT_RATE,
    min: 0,
    max: 50,
  },
  price: {
    // Price never enters the intrinsic value; it only enters the margin of
    // safety and the sort order. A stale price is disclosed, not silently used.
    marginWarningDays: 7,
  },
  comparison: { cashFlowScenarios: ['NYSE:BRK.A', 'NYSE:BRK.B'], verifiedShareBasis: true },
  staleness: {
    // A stale snapshot keeps its value and carries a STALE_DATA warning; the data
    // gate fails separately so the refresh cannot slip past a release.
    fundamentalsDays: 120,
    historicalComparisonDays: 548,
    ratesDays: 10,
  },
  band: { discountSpread: 2, growthSpread: BAND_GROWTH_SPREAD, growthEnvelope: 'official-path' },
  crossListing: { valueGapReviewPct: 25, review: 'dated-and-capped' },
  terminalShareDisclosed: true,
})

// sha256(JSON.stringify(POLICY_V1)); pinned by tests/unit/policy.test.js so an
// unversioned policy edit cannot ship.
export const POLICY_V1_HASH = '5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b'

// v4 published policy: v3 stays the baseline implementation. v4 deducts the
// earnings growth must retain on a next-year investment timeline, keeps cash as
// a cross-check only, recomputes owner growth from its own earnings base, fades
// financial excess ROE by evidence and uses the reporting-currency terminal
// unless a zero-excess-return scenario requires. Financials keep residual income.
export const POLICY_V4 = deepFreeze({
  version: POLICY_VERSION,
  revision: {
    ownerModel: V4_POLICY.ownerModel,
    ownerModelPath: 'next-year-reinvestment-and-distribution',
    cashEvidence: 'cross-check-only',
    cashProxy: 'same-observation-labeled-scenario',
    cashLeadThresholdPct: V4_POLICY.cashLeadThresholdPct,
    cashFiscalCadence: V4_POLICY.cashFiscalCadence,
    payout: 'funding-consistent-fade-when-missing',
    regimeTerminal: 'currency-terminal-through-fade',
    discountRounding: 'continuous-yield-plus-premium',
    terminalGrowthByValuationCurrency: V4_POLICY.terminalGrowthByValuationCurrency,
    earningsTrend: 'half-move-when-trend-and-five-year-agree',
    excessRoeDuration: 'ten-years-plus-up-to-five-with-consecutive-evidence',
    reinvestmentQuality: 'incremental-return-evidence-independent-of-cost-of-equity',
    fundingReturn: 'incremental-return-not-discount-gated',
    bandEnvelope: 'owner-model-only-with-disclosed-cash-and-v3-diagnostic-extension',
    unitStandardization: 'stock-and-annual-from-one-normalization',
    rateEvidence: 'one-yield-premium-floor-cap-resolution',
    terminalReturnScenarios: 'maintain-excess-return-or-converge-to-cost',
    externalFunding: 'self-funded-owner-path-capped-at-funding-roe',
    ownerGrowthCap: 'both-stages-at-funding-roe',
    valueDriverDiagnostics: 'zero-growth-counterfactual-price-implied-growth-and-discount-rate',
    ownerCashBridge: 'three-year-ocf-less-da-maintenance-proxy-less-sbc-partial',
    freshness: 'field-level-stale-fields-with-dates',
    reverse: 'bounded-scan-owner-and-residual',
    financialRouteEvidence: FED_BANK_ROUTE_EVIDENCE,
    modelDisagreementPct: V4_POLICY.modelDisagreementPct,
    comparability: 'comparable/scenario/non-comparable',
    terminalShareDisclosed: true,
    publicationGate: POLICY_V1.revision.publicationGate,
    quoteUnits: POLICY_V1.revision.quoteUnits,
  },
  basis: POLICY_V1.basis,
  model: POLICY_V1.model,
  trialOnlyIndustries: POLICY_V1.trialOnlyIndustries,
  horizon: POLICY_V1.horizon,
  growth: POLICY_V1.growth,
  discount: POLICY_V1.discount,
  price: POLICY_V1.price,
  staleness: POLICY_V1.staleness,
  comparison: POLICY_V1.comparison,
  band: POLICY_V1.band,
  crossListing: POLICY_V1.crossListing,
  terminalShareDisclosed: POLICY_V1.terminalShareDisclosed,
})

// sha256(JSON.stringify(POLICY_V4) + algorithmModuleHash); pinned by tests and
// verify-data. The hash covers both the policy object and the production
// algorithm module source files (valuationV4.js, dcf.js, stockRecord.js,
// riskFree.js, policy.js) so a code change cannot ship without a hash update.
// The constant lives in policy-constants.js to avoid a self-referential cycle
// (policy.js is itself in the hash module list).
export { POLICY_V4_HASH } from './policy-constants.js'

const num = (value) => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const daysBetween = (laterIso, earlierIso) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(laterIso || '') || !/^\d{4}-\d{2}-\d{2}$/.test(earlierIso || '')) return null
  const later = Date.parse(laterIso)
  const earlier = Date.parse(earlierIso)
  if (!Number.isFinite(later) || !Number.isFinite(earlier)) return null
  return (later - earlier) / 86_400_000
}

const round4 = (value) => Math.round(value * 10_000) / 10_000

/** Snapshot prices are display strings ("¥9.06", "HK$81.9"); the kernel wants a number. */
const priceOf = (value) => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(String(value).replace(/[^0-9.+-]+/g, ''))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export function quoteDateStatus (price, priceDate, referenceDate = new Date().toISOString().slice(0, 10)) {
  if (!(price > 0)) return 'missing'
  if (!priceDate) return 'unknown'
  const age = daysBetween(referenceDate, priceDate)
  if (age == null || age < 0) return 'unknown'
  return age > POLICY_V1.price.marginWarningDays ? 'historical' : 'dated'
}


const close4 = (left, right) => left != null && right != null && Math.abs(left - right) < 0.00015
const completionHasFiniteMargin = (value) => typeof value === 'number' && Number.isFinite(value)

/** Which ingredient official `eps` came from. Disclosure only; does not change the base. */
function describeBaseKind (eps, latest, normalized, cash, financial, { upshift = false, blend = null, method = null } = {}) {
  if (eps == null) return null
  if (blend === 'midpoint') return 'midpoint'
  if (method === 'through-cycle') return 'through-cycle'
  if (method === 'persistent-step') return 'persistent-step'
  if (method === 'short-history') return 'short-history'
  if (method === 'median-fallback') return 'median-fallback'
  if (method === 'cash-confirmed-fallback') return 'cash-confirmed-fallback'
  if (upshift) return 'latest-fiscal'
  if (financial) return 'normalized'
  if (method === 'weighted') return 'normalized'
  if (normalized != null && close4(eps, normalized)) return 'normalized'
  if (cash > 0 && close4(eps, cash) && !(normalized > 0)) return 'cash'
  if (latest != null && close4(eps, latest)) return 'latest'
  if (cash > 0 && normalized > 0 && close4(eps, (cash + normalized) / 2)) return 'midpoint'
  return 'repeatable'
}

/** Same EPS preference as buildDefaults, so a seeded calculator equals the artifact. */
export const policyEps = (stock) => preferredEps(stock)

/** Single-window cap. Official published growth is officialGrowth(). */
export function policyGrowth (value) {
  return adoptGrowth(value)
}

/** Default discount rate in percent from a real local ten-year yield, or null. */
export function policyDiscountRate (yieldPct) {
  const value = num(yieldPct)
  if (value === null) return null
  const raw = POLICY_V1.discount.rounding === 'none'
    ? value + POLICY_V1.discount.spread
    : Math.ceil(value) + POLICY_V1.discount.spread
  if (!Number.isFinite(raw)) return null
  return round4(Math.max(POLICY_V1.discount.floor, raw))
}

/** The published discount rate used when no local yield is available. */
export const policyFallbackDiscountRate = () => POLICY_V1.discount.fallback

/**
 * Model the policy publishes for this record. The classification is recorded on the
 * normalised record by lib/stockRecord (the snapshot provider applies the same
 * heuristic), so the page and the artifact cannot disagree about a symbol.
 */
export function policyModel (stock) {
  if (!stock) return POLICY_V1.model.nonFinancial
  return stock.financial_institution === true ? POLICY_V1.model.financialInstitution : POLICY_V1.model.nonFinancial
}

export function symbolOf (stock) {
  if (!stock) return null
  return stock.exchange_ && stock.symbol ? stock.exchange_ + ':' + stock.symbol : null
}

const emptyInputs = () => ({
  model: POLICY_V1.model.nonFinancial,
  basis: POLICY_V1.basis,
  eps: null,
  epsLatest: null,
  epsNormalized: null,
  cashMedian: null,
  latestFyEps: null,
  latestFyFcf: null,
  baseUpshift: false,
  baseMethod: null,
  baseAsOf: null,
  cashAsOf: null,
  ttmAsOf: null,
  ttmQuality: null,
  capexToOcf: null,
  capexToRevenue: null,
  maintenanceCapexMethod: null,
  daPerShare: null,
  maintenanceCapexProxy: null,
  sbcPerShare: null,
  ownerBaseGap: false,
  baseKind: null,
  growth: null,
  growthWindow: null,
  growthCap: null,
  growth10: null,
  growth5: null,
  sustainableGrowth: null,
  payoutRatio: null,
  retentionBound: false,
  regimeUncertain: false,
  discountRate: null,
  reportingCurrency: null,
  reportingCurrencySource: null,
  perShareCurrency: null,
  perShareFxToQuote: null,
  terminalGrowthRate: POLICY_V1.horizon.terminalGrowthRate,
  years: POLICY_V1.horizon.years,
  yearsOfTerminalGrowth: POLICY_V1.horizon.yearsOfTerminalGrowth,
  tangibleBook: null,
  addToFairValue: false,
  currency: null,
  rate: null,
  classification: 'none',
  industry: null,
})

const finish = (entry, reasons, warnings) => ({
  ...entry,
  status: entry.value === null ? 'refused' : 'ok',
  reasons: orderBy(reasons, REASON_ORDER),
  warnings: orderBy(warnings, WARNING_ORDER),
})

/**
 * One published intrinsic value: a number plus warnings, or null plus reasons.
 * @param {object} stock normalised record (lib/stockRecord.toStock)
 * @param {{rates?: object|null, rate?: number|null|undefined, generatedAt?: string|null}} options
 *   rates  committed public/data/rates.json shape; rate overrides it with an
 *   already-resolved ten-year yield (watchlist). generatedAt enables staleness checks.
 * @returns {object}
 */
export function policyValue (stock, { rates = null, rate, generatedAt = null, units = null } = {}) {
  const reasons = []
  const warnings = []
  const inputs = emptyInputs()

  if (!stock || typeof stock !== 'object') {
    return finish({ symbol: null, status: 'refused', value: null, band: null, terminalShare: null, price: null, marginOfSafety: null, inputs, asOf: null, ratesAsOf: null }, [REASON.NO_SNAPSHOT], [])
  }

  const currency = cashflowCurrency(stock)
  const reportCurrency = reportingCurrency(stock)
  const asOf = stock._as_of || stock.as_of || null
  const earningsDate = stock.eps_as_of || null
  const earningsPeriod = stock.eps_period || null
  const earningsSource = stock.eps_source || null
  const price = priceOf(stock.price)
  const priceDate = price === null ? null : (stock.quote_as_of || null)
  inputs.currency = currency
  inputs.reportingCurrency = reportCurrency
  inputs.reportingCurrencySource = reportingCurrencySource(stock)
  inputs.perShareCurrency = stock.per_share_currency || null
  inputs.perShareFxToQuote = num(stock.per_share_fx_to_quote)
  const unit = units
  inputs.unitBasis = unit ? {
    quoteCurrency: unit.quoteCurrency || currency,
    reportingCurrency: unit.reportingCurrency || reportCurrency,
    originalPerShareCurrency: unit.originalPerShareCurrency || null,
    perShareCurrency: unit.perShareCurrency || stock.per_share_currency || null,
    perShareToQuoteFx: unit.perShareToQuoteFx ?? null,
    shareBasisToQuote: unit.shareRatioToQuote ?? null,
    reconciliation: quoteUnitReconciliation(stock).ok ? 'reconciled' : quoteUnitReconciliation(stock).reason,
  } : null

  // ---- discount rate ------------------------------------------------------
  let rateRow = null
  if (rate !== undefined) {
    const resolved = num(rate)
    if (resolved !== null) rateRow = { value: resolved, asOf: null, source: 'caller', proxy: null }
  } else if (rates) {
    const resolved = rateForCurrency(rates, reportCurrency)
    if (resolved && resolved.value != null) rateRow = resolved
  }
  if (!rateRow) {
    rateRow = { value: POLICY_V1.discount.fallback, asOf: null, source: 'fallback', proxy: null }
    warnings.push(WARNING.RATE_FALLBACK)
  }

  let discountRate = rateRow.source === 'fallback' ? rateRow.value : policyDiscountRate(rateRow.value)
  if (discountRate === null) {
    discountRate = rateRow.value
    warnings.push(WARNING.DISCOUNT_CLAMPED)
  }
  const clamped = Math.min(POLICY_V1.discount.max, Math.max(POLICY_V1.discount.min, discountRate))
  if (clamped !== discountRate) {
    discountRate = clamped
    warnings.push(WARNING.DISCOUNT_CLAMPED)
  }
  inputs.discountRate = discountRate
  inputs.rate = {
    value: rateRow.value,
    asOf: rateRow.asOf || null,
    source: rateRow.source || null,
    proxy: rateRow.proxy || null,
  }

  // ---- freshness (disclosed, never silently repaired) ---------------------
  if (generatedAt) {
    const age = earningsDate ? daysBetween(generatedAt, earningsDate) : null
    if (age === null || age < 0) warnings.push(WARNING.EARNINGS_DATE_UNKNOWN)
    else if (age > POLICY_V1.staleness.fundamentalsDays) warnings.push(WARNING.STALE_DATA)
    const quoteStatus = quoteDateStatus(price, priceDate, generatedAt)
    if (quoteStatus === 'unknown') warnings.push(WARNING.QUOTE_DATE_UNKNOWN)
    if (quoteStatus === 'historical') warnings.push(WARNING.STALE_PRICE)
  }
  if (price === null) warnings.push(WARNING.PRICE_MISSING)
  // A kept snapshot took a fresh quote: a split since the last filing cannot be ruled out.
  if (stock.split_unverified === true) warnings.push(WARNING.SPLIT_UNVERIFIED)
  if (stock.share_basis_unverified === true) warnings.push(WARNING.SHARE_BASIS_UNVERIFIED)

  // ---- earnings base ------------------------------------------------------
  // Official earnings_base is already chosen from complete fiscal years.
  // TTM (policyEps) stays a display figure and is not a fallback base.
  const latestEps = num(policyEps(stock))
  const earningsSide = num(stock.earnings_base)
  const cashSide = num(stock.cash_base)
  const epsNormalized = num(stock.eps_normalized)
  const upshift = stock.base_upshift === true
  // A cash-bounded fallback keeps the lower same-period measure, but it must
  // still fail the same extreme-gap publication gate as every other owner base.
  const cashBlend = blendOfficialBase(earningsSide, cashSide, { financial: stock.financial_institution === true })
  const blended = stock.cash_bounded_fallback === true
    ? { base: earningsSide, action: cashBlend.action === 'refuse' ? 'refuse' : 'earnings', gap: cashBlend.gap }
    : cashBlend
  // Midpoint of the two bases is the official mid because DCF is linear in the
  // base when tangible book is not added. A gap above 3× keeps the earnings
  // side only long enough to disclose the cash check, then refuses.
  const eps = blended.action === 'midpoint' ? blended.base : earningsSide
  const daPerShare = num(stock.da_per_share)
  const maintenanceCapexProxy = num(stock.maintenance_capex_proxy)
  const sbcPerShare = num(stock.sbc_per_share)
  inputs.basis = POLICY_V1.basis
  inputs.eps = eps
  inputs.epsLatest = latestEps
  inputs.epsNormalized = epsNormalized
  inputs.cashMedian = cashSide
  inputs.latestFyEps = num(stock.latest_fy_eps)
  inputs.latestFyFcf = num(stock.latest_fy_fcf)
  inputs.baseUpshift = upshift
  inputs.baseMethod = stock.base_method || null
  inputs.baseAsOf = stock.base_as_of || null
  inputs.cashAsOf = stock.cash_as_of || null
  inputs.ttmAsOf = stock.ttm_as_of || null
  inputs.ttmQuality = stock.ttm_eps_quality || null
  inputs.capexToOcf = num(stock.capex_to_ocf)
  inputs.capexToRevenue = num(stock.capex_to_revenue)
  inputs.maintenanceCapexMethod = stock.maintenance_capex_method || null
  inputs.daPerShare = daPerShare
  inputs.maintenanceCapexProxy = maintenanceCapexProxy
  inputs.sbcPerShare = sbcPerShare
  inputs.ownerBaseGap = stock.owner_base_gap === true || daPerShare == null
  inputs.baseKind = describeBaseKind(eps, latestEps, epsNormalized, cashSide, stock.financial_institution === true, {
    upshift, blend: blended.action, method: stock.base_method || null,
  })
  if (quoteUnitUnreconciled(stock)) reasons.push(REASON.UNIT_UNRECONCILED)
  else if (stock.base_refusal && REASON[stock.base_refusal]) reasons.push(REASON[stock.base_refusal])
  else if (earningsSide === null) reasons.push(REASON.NO_EPS)
  else if (earningsSide <= 0) reasons.push(REASON.NON_POSITIVE_EPS)
  else if (latestEps !== null && Math.abs(eps / latestEps - 1) >= 0.25) warnings.push(WARNING.NORMALIZED_EPS)
  if (Array.isArray(stock.base_warnings)) {
    for (const code of stock.base_warnings) {
      if (WARNING[code]) warnings.push(WARNING[code])
    }
  }

  // ---- growth -------------------------------------------------------------
  // A cash-only base without a reported EPS (Visa) is not enough to assume 0%.
  const sustainableGrowth = retentionCap({
    financial: stock.financial_institution === true,
    base: eps,
    tangibleBook: num(stock.tangible_book),
    payoutRatio: stock.payout_ratio,
  })
  const official = officialGrowth({
    growth10: stock.earning_growth_10y,
    growth5: stock.earning_growth_5y,
    hasPositiveBase: earningsSide > 0 && latestEps != null,
    sustainableGrowth,
    financial: stock.financial_institution === true,
  })
  const growth = official.adopted
  const terminalGrowthRate = POLICY_V1.horizon.terminalGrowthRate
  inputs.growth = growth
  inputs.growthWindow = official.window
  inputs.growthCap = official.cap
  inputs.growth10 = official.historical10
  inputs.growth5 = official.historical5
  inputs.sustainableGrowth = official.sustainableGrowth
  inputs.payoutRatio = stock.payout_ratio ?? null
  inputs.retentionBound = official.retentionBound === true
  inputs.regimeUncertain = official.regimeUncertain === true
  inputs.terminalGrowthRate = terminalGrowthRate
  if (growth === null) reasons.push(REASON.NO_GROWTH)
  warnings.push(...official.warnings)
  if (official.regimeUncertain && eps > 0 && !(latestEps > 0)) reasons.push(REASON.UNSTABLE_BASE_REGIME)

  // ---- book value (residual-income model only) ----------------------------
  const tangibleBook = num(stock.tangible_book)
  const model = policyModel(stock)
  inputs.model = model
  inputs.classification = stock.classification_basis || 'none'
  inputs.industry = stock.industry || null
  inputs.tangibleBook = tangibleBook
  if (stock.life_insurer) warnings.push(WARNING.LIFE_BOOK_QUALITY)
  if (model === POLICY_V1.model.financialInstitution && !(tangibleBook > 0)) reasons.push(REASON.NO_BOOK)
  if (POLICY_V1.trialOnlyIndustries.includes(inputs.industry)) {
    reasons.push(REASON.INDUSTRY_MODEL_PENDING)
    warnings.push(WARNING.MODEL_CAVEAT)
  }
  if (model !== POLICY_V1.model.financialInstitution && inputs.ownerBaseGap) {
    warnings.push(WARNING.OWNER_BASE_GAP)
  }

  const base = {
    symbol: symbolOf(stock), value: null, band: null, terminalShare: null, cash: null, price, priceDate,
    marginOfSafety: null, inputs, asOf, earningsDate, earningsPeriod, earningsSource, ratesAsOf: inputs.rate.asOf,
  }
  if (reasons.length) return finish(base, reasons, warnings)

  // ---- value --------------------------------------------------------------
  const horizon = POLICY_V1.horizon
  const valueFor = (which) => {
    if (which === POLICY_V1.model.financialInstitution) {
      const result = residualIncomeValue(tangibleBook, eps, discountRate, growth, terminalGrowthRate, horizon.years)
      return { value: result && Number.isFinite(result.fairValue) && result.fairValue > 0 ? result.fairValue : null, terminalShare: null, effectiveTerminalGrowth: null }
    }
    const result = presentValue(tangibleBook, horizon.years, discountRate, growth, eps, terminalGrowthRate, horizon.yearsOfTerminalGrowth, false)
    const ownerValue = Number.isFinite(result.fairValue) && result.fairValue > 0 ? result.fairValue : null
    return {
      value: ownerValue,
      terminalShare: ownerValue != null && result.growthValue + result.terminalValue > 0
        ? round4(result.terminalValue / (result.growthValue + result.terminalValue))
        : null,
      effectiveTerminalGrowth: result.effectiveTerminalGrowth,
    }
  }
  const chosen = valueFor(model)
  let value = chosen.value
  // Near or above the discount rate the capitalized growth is cut, so the value
  // sits on the shared capped caliber rather than switching horizons.
  if (value !== null && chosen.effectiveTerminalGrowth != null && terminalGrowthRate - chosen.effectiveTerminalGrowth > 0.005) {
    warnings.push(WARNING.TERMINAL_CAPPED)
  }
  let terminalShare = chosen.terminalShare
  let cash = null
  if (value !== null) {
    if (model !== POLICY_V1.model.financialInstitution) {
      const cashBase = cashSide != null && Number.isFinite(cashSide) ? cashSide : null
      const cashValue = cashBase === null
        ? null
        : presentValue(tangibleBook, horizon.years, discountRate, growth, cashBase, terminalGrowthRate, horizon.yearsOfTerminalGrowth, false).fairValue
      if (cashValue !== null && Number.isFinite(cashValue) && cashValue > 0) {
        const earningsValue = blended.action === 'midpoint'
          ? presentValue(tangibleBook, horizon.years, discountRate, growth, earningsSide, terminalGrowthRate, horizon.yearsOfTerminalGrowth, false).fairValue
          : value
        const gap = earningsValue > 0 ? cashValue / earningsValue - 1 : null
        cash = { value: round2(cashValue), base: cashBase, gapPct: gap == null ? null : round4(gap * 100) }
        if (blended.action === 'refuse') reasons.push(REASON.CASH_UNRECONCILED)
        else if (blended.action === 'midpoint') warnings.push(WARNING.CASH_MIDPOINT)
        else if (gap != null && Math.abs(gap) >= 0.25) warnings.push(WARNING.CASH_DIVERGENCE)
      }
    }
    // Only a column-shaped route is unverified; record it when the other model
    // would publish a materially different number, so the page can say so.
    if (stock.classification_basis === 'columns') {
      const alternate = valueFor(model === POLICY_V1.model.financialInstitution ? POLICY_V1.model.nonFinancial : POLICY_V1.model.financialInstitution).value
      if (alternate !== null && Math.abs(alternate / value - 1) >= 0.25) warnings.push(WARNING.CLASSIFICATION_UNVERIFIED)
    }
  }
  if (reasons.includes(REASON.CASH_UNRECONCILED)) {
    return finish({ ...base, value: null, band: null, terminalShare, cash, marginOfSafety: null }, reasons, warnings)
  }
  if (value === null) {
    reasons.push(REASON.NOT_FINITE)
    return finish({ ...base, terminalShare }, reasons, warnings)
  }

  const band = valueBand({
    residual: model === POLICY_V1.model.financialInstitution,
    bandSpread: POLICY_V1.band.discountSpread,
    tbv: tangibleBook,
    base: blended.action === 'midpoint' ? earningsSide : eps,
    cashBase: blended.action === 'midpoint' ? cashSide : null,
    blend: blended.action === 'midpoint' ? 'midpoint' : null,
    discountRate,
    growthRate: growth,
    terminalGrowthRate,
    growth10: official.historical10,
    growth5: official.historical5,
    highGrowth: official.highGrowth,
    lowGrowth: official.lowGrowth,
    sustainableGrowth: official.sustainableGrowth,
    growthCap: official.cap,
    window: official.window,
    regimeUncertain: official.regimeUncertain === true,
    years: horizon.years,
    yearsOfTerminalGrowth: horizon.yearsOfTerminalGrowth,
    addToFairValue: false,
  })

  // The headline is the official mid, including a cash/earnings midpoint.
  if (band.mid != null) value = band.mid

  // ---- price is a separate fact: it only feeds the margin of safety --------
  const holdingCompany = POLICY_V1.comparison.cashFlowScenarios.includes(stock.exchange_ + ':' + stock.symbol)
  const periodAge = date => generatedAt && date ? daysBetween(generatedAt, date) : null
  const isHistorical = [earningsDate, inputs.baseAsOf].some(date => periodAge(date) > POLICY_V1.staleness.historicalComparisonDays)
  const comparisonStatus = holdingCompany ? 'cash_scenario'
    : isHistorical ? 'historical'
      : warnings.includes(WARNING.SHARE_BASIS_UNVERIFIED) || warnings.includes(WARNING.SPLIT_UNVERIFIED) ? 'unit_unverified' : null
  const margin = comparisonStatus ? null : Number(marginOfSafety(price, value))

  return finish({
    ...base,
    value,
    band: band.low === null && band.high === null ? null : { low: band.low, mid: band.mid, high: band.high },
    terminalShare,
    cash,
    ...(comparisonStatus ? { comparisonStatus } : {}),
    marginOfSafety: Number.isFinite(margin) ? margin : null,
  }, reasons, warnings)
}

/**
 * The v4 published value. policyValue() stays the v3 baseline (research replays
 * pin it). evaluateV4() first retains only the earnings the growth needs funded,
 * then blends after-capex cash symmetrically around that retained base, and marks
 * how comparable the point estimate is. It also applies the earnings trend, the
 * reporting-currency discount and terminal, the incremental-return retention and
 * the financial ROE-fade evidence.
 * Refusals keep the v3 reasons.
 */
export function publishedValue (prepared, options = {}) {
  assertPreparedStock(prepared, 'publishedValue')
  const { stock, units } = prepared
  const { rates = null, rate, generatedAt = null } = options || {}
  const v3 = policyValue(stock, { rates, rate, generatedAt, units })
  const v4 = evaluateV4(prepared, { v3, rates })
  // The v3 rate warning described the old reporting-currency lookup. V4 resolves
  // its own rate in the standardized amount currency, so rebuild rate warnings.
  const warnings = v3.warnings.filter((code) => ![WARNING.RATE_FALLBACK, WARNING.DISCOUNT_FLOOR_APPLIED, WARNING.DISCOUNT_CLAMPED].includes(code))
  const inputs = { ...v3.inputs }
  for (const code of v4.reasons) {
    if (code === 'V4_CASH_UNAVAILABLE') warnings.push(WARNING.CASH_UNAVAILABLE)
    else if (code === 'V4_ROUTE_UNVERIFIED') warnings.push(WARNING.ROUTE_UNVERIFIED)
    else if (code === 'V4_MODEL_DISAGREEMENT') warnings.push(WARNING.MODEL_DISAGREEMENT)
    else if (code === 'V4_TINY_PRICED_BASE') warnings.push(WARNING.TINY_PRICED_BASE)
    else if (code === 'V4_BASE_TREND_ADJUSTED') warnings.push(WARNING.BASE_TREND_ADJUSTED)
    else if (code === 'V4_EXCESS_ROE_EXTENDED') warnings.push(WARNING.EXCESS_ROE_EXTENDED)
    else if (code === 'V4_REINVESTMENT_QUALITY') warnings.push(WARNING.REINVESTMENT_QUALITY)
    else if (code === 'V4_CASH_BASIS_BROAD') warnings.push(WARNING.CASH_BASIS_BROAD)
    else if (code === 'V4_FUNDING_ROE_LEVEL_ONLY') warnings.push(WARNING.FUNDING_ROE_LEVEL_ONLY)
    else if (code === 'V4_GROWTH_EXCEEDS_FUNDING_ROE') warnings.push(WARNING.GROWTH_EXCEEDS_FUNDING_ROE)
    else if (code === 'V4_PROXY_PATH') warnings.push(WARNING.PROXY_PATH)
    else if (code === 'V4_CASH_PROXY_UNINDEPENDENT') warnings.push(WARNING.CASH_PROXY_UNINDEPENDENT)
    else if (code === 'V4_CASH_SHORTFALL') warnings.push(WARNING.CASH_SHORTFALL)
  }
  if (v4.rateEvidence?.fallbackApplied) warnings.push(WARNING.RATE_FALLBACK)
  if (v4.rateEvidence?.floorApplied) warnings.push(WARNING.DISCOUNT_FLOOR_APPLIED)
  if (v4.rateEvidence?.capApplied) warnings.push(WARNING.DISCOUNT_CLAMPED)
  if (['derived', 'cash-conversion', 'funding-consistent'].includes(v4.payout?.source)) warnings.push(WARNING.PAYOUT_DERIVED)
  if (v4.status !== 'ok') {
    // A refusal is a whitelist, never a spread of the old v3 result. Otherwise a
    // stale margin/band/cash from the previous model would survive a refusal.
    return {
      symbol: v3.symbol,
      value: null,
      band: null,
      terminalShare: null,
      cash: null,
      price: v3.price,
      priceDate: v3.priceDate,
      marginOfSafety: null,
      inputs,
      asOf: v3.asOf,
      earningsDate: v3.earningsDate,
      earningsPeriod: v3.earningsPeriod,
      earningsSource: v3.earningsSource,
      ratesAsOf: v3.ratesAsOf,
      status: 'refused',
      reasons: orderBy(v4.reasons, REASON_ORDER),
      warnings: orderBy(warnings, WARNING_ORDER),
    }
  }
  if (v4.cash) {
    inputs.cashModelBase = v4.inputs.cashModelBase
    inputs.cashMedian = v4.cash.base
    if (Math.abs(v4.cash.gapPct) >= 25) warnings.push(WARNING.CASH_DIVERGENCE)
  }
  inputs.reportingCurrency = v4.inputs.reportingCurrency
  inputs.reportingCurrencySource = v4.inputs.reportingCurrencySource
  inputs.valuationCurrency = v4.inputs.valuationCurrency
  inputs.valuationCurrencySource = v4.inputs.valuationCurrencySource
  if (v4.inputs.v4FinancialRouteEvidence) inputs.v4FinancialRouteEvidence = v4.inputs.v4FinancialRouteEvidence
  const rateInfo = v4.rateEvidence
  if (rateInfo) {
    inputs.rate = {
      value: rateInfo.yieldPct ?? rateInfo.discountRate,
      asOf: rateInfo.yieldAsOf,
      source: rateInfo.yieldSource,
      proxy: rateInfo.proxyCurrency,
      currency: rateInfo.currency,
      yieldPct: rateInfo.yieldPct,
      equityPremium: rateInfo.equityPremium,
      requiredReturnPct: rateInfo.requiredReturnPct,
      floorPct: rateInfo.floorPct,
      capPct: rateInfo.capPct,
      floorApplied: rateInfo.floorApplied,
      capApplied: rateInfo.capApplied,
      fallbackApplied: rateInfo.fallbackApplied,
      fallbackReason: rateInfo.fallbackReason,
    }
    inputs.rateEvidence = rateInfo
  }
  inputs.discountRate = v4.inputs.discountRate
  inputs.terminalGrowthRate = v4.inputs.terminalGrowthRate
  inputs.terminalGrowthRequested = v4.inputs.terminalGrowthRequested
  inputs.terminalGrowthCappedByFundingRoe = v4.inputs.terminalGrowthCappedByFundingRoe
  inputs.growthRequested = v4.inputs.growthRequested
  inputs.growthCappedByFundingRoe = v4.inputs.growthCappedByFundingRoe
  inputs.valueDrivers = v4.inputs.valueDrivers
  inputs.ownerCashBridge = v4.inputs.ownerCashBridge
  inputs.ownerCashCapexEnvelope = v4.inputs.ownerCashCapexEnvelope
  inputs.costOfEquityDiagnostic = v4.inputs.costOfEquityDiagnostic
  inputs.costOfEquityTriangulation = v4.inputs.costOfEquityTriangulation
  inputs.model = v4.model === 'residual-income' ? POLICY_V1.model.financialInstitution : POLICY_V1.model.nonFinancial
  inputs.eps = v4.inputs.base
  inputs.growth = v4.growth.start
  if (v4.inputs.sustainableGrowth !== undefined) inputs.sustainableGrowth = v4.inputs.sustainableGrowth
  // The label must describe the path actually discounted. v4 uses a
  // funding-consistent owner-earnings path; the cash figure is a cross-check,
  // not a weighted component. The old midpoint label cannot survive into v4.
  inputs.baseKind = v4.model === 'residual-income' ? v3.inputs.baseKind
    : v4.model === 'owner-earnings' ? 'owner-earnings' : 'earnings-proxy'
  // Evidence fields for the base step; the published value is unchanged by them.
  inputs.v3Base = v4.inputs.v3Base
  inputs.earningsSideBase = v4.inputs.earningsBase
  inputs.earningsBase = v4.inputs.earningsBase
  inputs.v4CashMedian = v4.inputs.cashBase
  inputs.cashLead = v4.inputs.cashLead
  inputs.cashUplift = v4.inputs.cashUplift
  inputs.cashImpact = v4.inputs.cashImpact
  inputs.cashRelation = v4.inputs.cashRelation
  inputs.reinvestedBase = v4.inputs.reinvestedBase
  inputs.payoutRatio = v4.inputs.payoutRatio
  inputs.payoutTerminalRatio = v4.inputs.payoutTerminalRatio
  inputs.payoutSource = v4.inputs.payoutSource
  inputs.baseSource = v4.inputs.baseSource
  inputs.officialEarningsBase = v4.inputs.officialEarningsBase
  inputs.baseTrend = v4.inputs.baseTrend
  inputs.excessRoeYears = v4.inputs.excessRoeYears
  inputs.residualFadeYears = v4.inputs.residualFadeYears
  inputs.marginalRoe = v4.inputs.marginalRoe
  inputs.fundingRoe = v4.inputs.fundingRoe
  inputs.fundingRoeSource = v4.inputs.fundingRoeSource
  inputs.fundingRoeScenarios = v4.inputs.fundingRoeScenarios
  inputs.terminalReturnScenarios = v4.inputs.terminalReturnScenarios
  inputs.selfFundedScenario = v4.inputs.selfFundedScenario
  inputs.externalEquityFundingPv = v4.inputs.externalEquityFundingPv
  inputs.levelRoe = v4.inputs.levelRoe
  inputs.qualityCut = v4.inputs.qualityCut
  inputs.firstYearEarnings = v4.inputs.firstYearEarnings
  inputs.firstYearDistributable = v4.inputs.firstYearDistributable
  inputs.firstYearReinvestment = v4.inputs.firstYearReinvestment
  inputs.valuationPath = v4.inputs.valuationPath
  inputs.cashEvidence = v4.inputs.cashEvidence
  inputs.externalFunding = v4.inputs.externalFunding
  inputs.base = v4.inputs.base
  inputs.comparability = v4.comparability
  // Field-level freshness evidence: a quote refresh never replaces the earnings
  // as-of date. The UI can therefore say which dated input is old instead of a
  // generic STALE_DATA banner.
  inputs.freshness = {
    generatedAt,
    earningsDate: v3.earningsDate ?? null,
    quoteDate: v3.priceDate ?? null,
    ratesAsOf: v4.rateEvidence?.yieldAsOf ?? null,
    staleFields: [
      ...(warnings.includes(WARNING.STALE_DATA) ? ['earnings'] : []),
      ...(warnings.includes(WARNING.STALE_PRICE) ? ['quote'] : []),
      ...(v4.rateEvidence?.fallbackApplied ? ['rates'] : []),
    ],
  }
  inputs.pointEstimateAllowed = v4.pointEstimateAllowed
  inputs.crossModelGapPct = v4.crossModelGapPct
  inputs.unitBasis = normalizedUnitBasis(stock, inputs, units)
  inputs.currencyBasis = buildCurrencyBasis(stock, inputs, units)
  const comparisonEntry = {
    ...v3,
    value: v4.value,
    band: { ...v4.band, mid: v4.value },
    terminalShare: v4.terminalShare ?? v3.terminalShare,
    cash: v4.cash,
    reasons: [],
    warnings: orderBy(warnings, WARNING_ORDER),
    inputs,
    ...(v4.rateEvidence ? { ratesAsOf: v4.rateEvidence.yieldAsOf } : {}),
  }
  // The published margin is a permission, not just arithmetic. A scenario
  // keeps its numeric difference separately so it cannot enter a positive-margin
  // ranking by accident.
  const comparison = quoteComparisonAvailability(comparisonEntry)
  const numericMargin = Number(marginOfSafety(v3.price, v4.value))
  const hasMargin = completionHasFiniteMargin(numericMargin)
  return {
    ...comparisonEntry,
    status: 'ok',
    reasons: [],
    marginOfSafety: comparison.eligible && hasMargin ? numericMargin : null,
    ...(comparison.eligible && hasMargin ? {} : { scenarioMarginOfSafety: hasMargin ? numericMargin : null }),
    extendedBand: v4.extendedBand ?? null,
  }
}

/** Editorial summary of the policy, for the method page. Values stay code-owned. */
export function policySummary () {
  return {
    version: POLICY_VERSION,
    revision: POLICY_VERSION === 'v4' ? { ...POLICY_V4.revision } : { ...POLICY_V1.revision },
    ...(POLICY_VERSION === 'v4' ? { ownerModel: POLICY_V4.revision.ownerModel } : {}),
    cashCrossCheck: POLICY_V1.revision.cashCrossCheck,
    basis: POLICY_V1.basis,
    models: { ...POLICY_V1.model },
    horizon: { ...POLICY_V1.horizon },
    growth: { ...POLICY_V1.growth },
    discount: { ...POLICY_V1.discount },
    price: { ...POLICY_V1.price },
    staleness: { ...POLICY_V1.staleness },
  }
}