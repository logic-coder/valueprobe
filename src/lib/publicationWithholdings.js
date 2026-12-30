// One publication gate for confirmed fact errors. The model policy is not
// changed here: withholding removes a known-bad publication record from all
// current routes while the source-verified rebuild is still pending.
//
// Used by the artifact builder, policy delivery, the client API cache and the
// calculator defaults. The same rule must be safe when applied twice.
import { knownFactIssue, publicWithholdingRecord } from '../config/knownFactIssues.js'
import { REASON } from './reasons.js'

export const WITHHELD_REASON = REASON.KNOWN_FACT_ISSUE_WITHHELD

const QUOTE_WARNINGS = new Set([
  'STALE_PRICE', 'STALE_DATA', 'QUOTE_DATE_UNKNOWN', 'EARNINGS_DATE_UNKNOWN', 'PRICE_MISSING',
])

const SAFE_STOCK_FIELDS = new Set([
  'as_of', 'symbol', 'exchange_', 'exchange', 'company', 'name', 'currency', 'price',
  'quote_as_of', 'quote_source', 'reporting_currency', 'reporting_currency_source',
  'per_share_currency', 'per_share_fx_to_quote', 'split_to_quote', 'unit_unreconciled',
  '_as_of', '_provider', 'publicationWithheld',
])

function safeInputs (inputs = {}) {
  const result = {
    model: 'withheld',
    currency: inputs.currency,
    reportingCurrency: inputs.reportingCurrency,
    reportingCurrencySource: inputs.reportingCurrencySource,
    perShareCurrency: inputs.perShareCurrency,
    perShareFxToQuote: inputs.perShareFxToQuote,
    pointEstimateAllowed: false,
    comparability: 'withheld',
  }
  if (inputs.rate) result.rate = inputs.rate
  if (inputs.rateEvidence) result.rateEvidence = inputs.rateEvidence
  if (inputs.unitBasis) result.unitBasis = inputs.unitBasis
  if (inputs.currencyBasis) result.currencyBasis = inputs.currencyBasis
  return result
}

function withholdingBlock (issue) {
  return publicWithholdingRecord(issue)
}

/**
 * Apply the rule to the raw value returned by publishedValue() before the
 * artifact writer rounds and freezes it.
 */
export function withholdPublishedValue (value, symbol = value?.symbol) {
  const issue = knownFactIssue(symbol)
  if (!issue || !value) return value
  const inputs = value.inputs || {}
  return {
    symbol,
    status: 'refused',
    value: null,
    band: null,
    terminalShare: null,
    cash: null,
    price: value.price ?? null,
    priceDate: value.priceDate ?? null,
    marginOfSafety: null,
    reasons: [WITHHELD_REASON],
    warnings: (value.warnings || []).filter((code) => QUOTE_WARNINGS.has(code)),
    inputs: safeInputs(inputs),
    asOf: value.asOf ?? null,
    earningsDate: value.earningsDate ?? null,
    earningsPeriod: value.earningsPeriod ?? null,
    earningsSource: value.earningsSource ?? null,
    ratesAsOf: value.ratesAsOf ?? null,
    withheld: withholdingBlock(issue),
  }
}

/**
 * Apply the rule to an artifact-shaped or delivery-shaped entry. This covers
 * old release bodies read by a new client, where the artifact was built before
 * the withholding registry existed.
 */
export function withholdPublishedEntry (entry, symbol = entry?.symbol) {
  const issue = knownFactIssue(symbol)
  if (!issue || !entry) return entry
  if (entry.withheld?.issueId === issue.id && entry.status === 'refused') return entry
  const inputs = entry.inputs || {}
  return {
    symbol: symbol || entry.symbol,
    ...(entry.name ? { name: entry.name } : {}),
    status: 'refused',
    value: null,
    band: null,
    terminalShare: null,
    cash: null,
    price: entry.price ?? null,
    priceDate: entry.priceDate ?? null,
    marginOfSafety: null,
    reasons: [WITHHELD_REASON],
    warnings: (entry.warnings || []).filter((code) => QUOTE_WARNINGS.has(code)),
    inputs: safeInputs(inputs),
    asOf: entry.asOf ?? null,
    earningsDate: entry.earningsDate ?? null,
    earningsPeriod: entry.earningsPeriod ?? null,
    earningsSource: entry.earningsSource ?? null,
    ratesAsOf: entry.ratesAsOf ?? null,
    withheld: withholdingBlock(issue),
  }
}

/** Remove company-specific valuation history from a stock record. */
export function maskWithheldStock (stock, symbol = stock?.exchange_ && stock?.symbol ? stock.exchange_ + ':' + stock.symbol : null) {
  const issue = knownFactIssue(symbol)
  if (!issue || !stock) return stock
  const masked = {}
  for (const [key, value] of Object.entries(stock)) {
    if (SAFE_STOCK_FIELDS.has(key)) masked[key] = value
  }
  masked.publicationWithheld = { issueId: issue.id, messageKey: issue.messageKey }
  return masked
}

/** A withheld company has no valuation chart series to seed a trial. */
export function maskWithheldFinancials (financials, symbol) {
  return knownFactIssue(symbol) ? null : financials
}

export function maskWithheldChart (rows, symbol) {
  return knownFactIssue(symbol) ? [] : rows
}
