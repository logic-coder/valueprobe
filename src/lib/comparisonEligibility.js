// Pure comparison-eligibility rules shared by the Vite app, the signal
// generator and native Node scripts. No imports: the module must load in both
// Vite and plain ESM. See docs/V4_COMPARISON_ELIGIBILITY.md.
//
// Three different questions stay separate:
//   modelAllowsComparison  -- does the model publish a usable point estimate?
//   quoteAllowsComparison  -- may this published estimate be compared with the
//                             quote (unit, source and published margin intact)?
//   evaluateSignalEligibility -- may this security enter the production screen?
//
// Percentages in the published artifact (marginOfSafety) are percentage points;
// the signal margins (v3Margin / v4Margin) are fractions (0.1 = 10%).

export const PRODUCTION_SIGNAL_RULE = Object.freeze({
  id: 'anchoredCoverageV4.4-comparableBothMargin10',
  version: 'v4.4-comparable-both-margin-10',
  parent: Object.freeze({
    id: 'anchoredCoverageV4.3-bothMargin10',
    version: 'v4.3-both-margin-10',
    specFile: 'scripts/research/v4-option3-v43-bothmargin10-candidate.json',
    specSha256: '548c6af8b5f8990ca6161da379ba15beff59a8ecd2c83e1b6fb3a8cafcb921c4',
  }),
  thresholds: Object.freeze({ v3Margin: 0.1, v4Margin: 0.1 }),
})

const CURRENCY = /^[A-Z]{3}$/
const finitePositive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0

function statusReason (prefix, status) {
  const code = String(status || 'unknown').toUpperCase().replace(/[^A-Z0-9]+/g, '_')
  return prefix + code
}

/** Exact decimal parsing for the integer minor-unit threshold comparison. */
function decimalUnits (input) {
  let text
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null
    text = String(input)
  } else if (typeof input === 'string') {
    text = input.trim()
  } else return null
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text)
  if (!match) return null
  const sign = match[1] === '-' ? -1n : 1n
  const fraction = match[3] || ''
  let digits = BigInt(match[2] + fraction)
  let scale = fraction.length - Number(match[4] || 0)
  if (scale < 0) { digits *= 10n ** BigInt(-scale); scale = 0 }
  return { n: digits * sign, scale }
}

/**
 * Exact threshold test: (value - price) / value >= threshold, compared in
 * integer decimal units so 100 vs 90 / 90.01 / 89.99 and three-decimal quotes
 * do not depend on float rounding. Prices and values must be the published
 * numbers (value rounded to the artifact precision, quote at its own precision).
 */
export function meetsMarginThreshold (value, price, threshold = 0.1) {
  const v = decimalUnits(value)
  const p = decimalUnits(price)
  const t = decimalUnits(threshold)
  if (!v || !p || !t || v.n <= 0n || p.n <= 0n || t.n < 0n) return false
  const scale = Math.max(v.scale, p.scale, t.scale)
  const V = v.n * 10n ** BigInt(scale - v.scale)
  const P = p.n * 10n ** BigInt(scale - p.scale)
  const T = t.n * 10n ** BigInt(scale - t.scale)
  return (V - P) * 10n ** BigInt(scale) >= T * V
}

function result (reasons) {
  return { eligible: reasons.length === 0, reasons }
}

/** Model-side permission, independent of any quote. */
export function modelAllowsComparison (entry) {
  if (!entry || typeof entry !== 'object') return result(['MODEL_MISSING'])
  const reasons = []
  if (entry.status !== 'ok') reasons.push('MODEL_STATUS_NOT_OK')
  if (!finitePositive(entry.value)) reasons.push('MODEL_VALUE_MISSING')
  if (entry.inputs?.pointEstimateAllowed !== true) reasons.push('MODEL_POINT_ESTIMATE_NOT_ALLOWED')
  if (entry.inputs?.comparability != null && entry.inputs.comparability !== 'comparable') reasons.push('MODEL_COMPARABILITY_NOT_COMPARABLE')
  return result(reasons)
}

/**
 * A published v4 estimate can be compared with its quote only when the model
 * allows a point estimate, no comparison block is set, the quote is a finite
 * positive number with a date, the per-share/reporting units are stated and
 * aligned, and the published margin is finite. An optional quote context
 * (snapshot price/date/currency/asOf) must match the entry exactly.
 */
/** Unit, date and model preconditions. Deliberately independent of the
 * published margin so policyValue() can decide whether to expose one. */
export function quoteComparisonAvailability (entry, quote = null) {
  const model = modelAllowsComparison(entry)
  const reasons = [...model.reasons]
  if (!entry || typeof entry !== 'object') return result(reasons)
  if (entry.comparisonStatus) reasons.push(statusReason('QUOTE_', entry.comparisonStatus))
  if (!finitePositive(entry.price)) reasons.push('QUOTE_PRICE_MISSING')
  if (typeof entry.priceDate !== 'string' || !entry.priceDate) reasons.push('QUOTE_DATE_MISSING')
  const inputs = entry.inputs || {}
  if (!CURRENCY.test(inputs.currency || '')) reasons.push('QUOTE_CURRENCY_MISSING')
  if (!CURRENCY.test(inputs.reportingCurrency || '')) reasons.push('REPORTING_CURRENCY_MISSING')
  if (!CURRENCY.test(inputs.perShareCurrency || '')) reasons.push('PER_SHARE_CURRENCY_MISSING')
  else if (CURRENCY.test(inputs.currency || '') && inputs.perShareCurrency !== inputs.currency) reasons.push('PER_SHARE_UNIT_MISMATCH')
  if (typeof entry.asOf !== 'string' || !entry.asOf) reasons.push('EARNINGS_AS_OF_MISSING')
  if (typeof entry.ratesAsOf !== 'string' || !entry.ratesAsOf) reasons.push('RATE_DATE_MISSING')
  if (quote && typeof quote === 'object') {
    if (Number.isFinite(quote.price) && quote.price !== entry.price) reasons.push('QUOTE_PRICE_MISMATCH')
    if (quote.priceDate && entry.priceDate && quote.priceDate !== entry.priceDate) reasons.push('QUOTE_DATE_MISMATCH')
    if (quote.currency && inputs.currency && quote.currency !== inputs.currency) reasons.push('QUOTE_CURRENCY_MISMATCH')
    if (quote.asOf && entry.asOf && quote.asOf !== entry.asOf) reasons.push('EARNINGS_AS_OF_MISMATCH')
  }
  return result([...new Set(reasons)])
}

/**
 * A published v4 estimate can be compared with its quote only when the model
 * allows a point estimate, no comparison block is set, the quote is a finite
 * positive number with a date, the per-share/reporting units are stated and
 * aligned, and the published margin is finite. An optional quote context
 * (snapshot price/date/currency/asOf) must match the entry exactly.
 */
export function quoteAllowsComparison (entry, quote = null) {
  const availability = quoteComparisonAvailability(entry, quote)
  const reasons = [...availability.reasons]
  if (entry && typeof entry === 'object' && !(typeof entry.marginOfSafety === 'number' && Number.isFinite(entry.marginOfSafety))) reasons.push('PUBLISHED_MARGIN_MISSING')
  return result([...new Set(reasons)])
}

/**
 * Frozen v3 entries predate the v4 point-estimate fields. Their adapter is
 * explicit: status ok, positive value and quote, no comparison block, a finite
 * published margin and complete quote/unit metadata. A missing v4 field is
 * never defaulted to allowed.
 */
export function legacyV3AllowsComparison (entry) {
  if (!entry || typeof entry !== 'object') return result(['V3_ENTRY_MISSING'])
  const reasons = []
  if (entry.status !== 'ok') reasons.push('V3_STATUS_NOT_OK')
  if (!finitePositive(entry.value)) reasons.push('V3_VALUE_MISSING')
  if (!finitePositive(entry.price)) reasons.push('V3_PRICE_MISSING')
  if (entry.comparisonStatus) reasons.push(statusReason('V3_QUOTE_', entry.comparisonStatus))
  if (typeof entry.priceDate !== 'string' || !entry.priceDate) reasons.push('V3_QUOTE_DATE_MISSING')
  const inputs = entry.inputs || {}
  if (!CURRENCY.test(inputs.currency || '')) reasons.push('V3_QUOTE_CURRENCY_MISSING')
  if (!CURRENCY.test(inputs.reportingCurrency || '')) reasons.push('V3_REPORTING_CURRENCY_MISSING')
  if (!CURRENCY.test(inputs.perShareCurrency || '')) reasons.push('V3_PER_SHARE_CURRENCY_MISSING')
  else if (CURRENCY.test(inputs.currency || '') && inputs.perShareCurrency !== inputs.currency) reasons.push('V3_PER_SHARE_UNIT_MISMATCH')
  if (typeof entry.asOf !== 'string' || !entry.asOf) reasons.push('V3_EARNINGS_AS_OF_MISSING')
  if (typeof entry.ratesAsOf !== 'string' || !entry.ratesAsOf) reasons.push('V3_RATE_DATE_MISSING')
  if (!(typeof entry.marginOfSafety === 'number' && Number.isFinite(entry.marginOfSafety))) reasons.push('V3_PUBLISHED_MARGIN_MISSING')
  return result(reasons)
}

// v4 arm reasons are prefixed so the two arms never collide in exclusion counts.
function armReason (reason) {
  return reason.startsWith('V4_') ? reason : 'V4_' + reason
}

/**
 * Production rule: both frozen v3 and published v4 must be quote-comparable on
 * the same security, currency, price and quote date, and both must clear the
 * 10% margin threshold. There is no v3 fallback for the v4 arm.
 */
export function evaluateSignalEligibility ({ v3Entry, v4Entry, symbol = null, rule = PRODUCTION_SIGNAL_RULE } = {}) {
  const reasons = []
  if (symbol != null && (!v3Entry || !v4Entry)) {
    if (!v3Entry) reasons.push('V3_ENTRY_MISSING')
    if (!v4Entry) reasons.push('V4_ENTRY_MISSING')
  }
  const v3 = legacyV3AllowsComparison(v3Entry)
  const v4 = quoteAllowsComparison(v4Entry)
  if (v3Entry && v4Entry) {
    reasons.push(...v3.reasons)
    reasons.push(...v4.reasons.map(armReason))
    if (finitePositive(v3Entry.price) && finitePositive(v4Entry.price) && v3Entry.price !== v4Entry.price) reasons.push('ARMS_PRICE_MISMATCH')
    if (v3Entry.priceDate && v4Entry.priceDate && v3Entry.priceDate !== v4Entry.priceDate) reasons.push('ARMS_QUOTE_DATE_MISMATCH')
    if (v3Entry.inputs?.currency && v4Entry.inputs?.currency && v3Entry.inputs.currency !== v4Entry.inputs.currency) reasons.push('ARMS_CURRENCY_MISMATCH')
    if (v3Entry.inputs?.perShareCurrency && v4Entry.inputs?.perShareCurrency && v3Entry.inputs.perShareCurrency !== v4Entry.inputs.perShareCurrency) reasons.push('ARMS_PER_SHARE_CURRENCY_MISMATCH')
    if (!meetsMarginThreshold(v3Entry.value, v3Entry.price, rule.thresholds.v3Margin)) reasons.push('V3_MARGIN_BELOW_THRESHOLD')
    if (!meetsMarginThreshold(v4Entry.value, v4Entry.price, rule.thresholds.v4Margin)) reasons.push('V4_MARGIN_BELOW_THRESHOLD')
  }
  return {
    eligible: reasons.length === 0,
    reasons: [...new Set(reasons)],
    margins: {
      v3: marginFraction(v3Entry),
      v4: marginFraction(v4Entry),
    },
  }
}

export function marginFraction (entry) {
  if (!entry || !finitePositive(entry.value) || !finitePositive(entry.price)) return null
  return (entry.value - entry.price) / entry.value
}

export function round4 (value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
}

/** Fixed priority for one primary exclusion reason per security. */
export const EXCLUSION_REASON_ORDER = Object.freeze([
  'V4_MODEL_STATUS_NOT_OK', 'V3_STATUS_NOT_OK', 'V4_ENTRY_MISSING', 'V3_ENTRY_MISSING',
  'V4_MODEL_VALUE_MISSING', 'V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED', 'V4_MODEL_COMPARABILITY_NOT_COMPARABLE',
  'V4_QUOTE_UNIT_UNVERIFIED', 'V4_QUOTE_HISTORICAL', 'V4_QUOTE_CASH_SCENARIO',
  'V4_QUOTE_PRICE_MISSING', 'V4_QUOTE_DATE_MISSING', 'V4_QUOTE_CURRENCY_MISSING',
  'V4_PER_SHARE_UNIT_MISMATCH', 'V4_REPORTING_CURRENCY_MISSING', 'V4_PER_SHARE_CURRENCY_MISSING',
  'V4_EARNINGS_AS_OF_MISSING', 'V4_RATE_DATE_MISSING', 'V4_PUBLISHED_MARGIN_MISSING',
  'V3_QUOTE_UNIT_UNVERIFIED', 'V3_QUOTE_HISTORICAL', 'V3_QUOTE_CASH_SCENARIO', 'V3_PRICE_MISSING',
  'V3_PUBLISHED_MARGIN_MISSING', 'V3_QUOTE_DATE_MISSING', 'V3_QUOTE_CURRENCY_MISSING',
  'ARMS_PRICE_MISMATCH', 'ARMS_QUOTE_DATE_MISMATCH', 'ARMS_CURRENCY_MISMATCH', 'ARMS_PER_SHARE_CURRENCY_MISMATCH',
  'V4_MARGIN_BELOW_THRESHOLD', 'V3_MARGIN_BELOW_THRESHOLD',
])

export function primaryExclusionReason (reasons) {
  for (const code of EXCLUSION_REASON_ORDER) if (reasons.includes(code)) return code
  return reasons[0] || 'UNKNOWN'
}