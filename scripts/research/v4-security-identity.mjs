// General security-identity rules for settlement-based entry quotes.
// No ticker blacklist: every decision comes from the settlement description,
// the issuer name attached to the lead CIK, or a dated correction record with
// evidence. Used by the audit scripts and their tests.

export const IDENTITY_STATUS = Object.freeze({
  VERIFIED_COMMON: 'verified-common',
  WRONG_SECURITY: 'wrong-security',
  NEEDS_REVIEW: 'needs-review',
  QUOTE_NOT_FOUND: 'quote-not-found',
  IDENTITY_UNRESOLVED: 'identity-unresolved',
})

// Words that carry no issuer identity in a settlement description or filing name.
const GENERIC = new Set([
  'INC', 'INCORPORATED', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'THE', 'LTD', 'LIMITED',
  'PLC', 'SA', 'NV', 'HOLDINGS', 'HOLDING', 'HLDG', 'GROUP', 'COM', 'COMMON', 'STOCK', 'STK',
  'SHS', 'SHARES', 'ORD', 'ORDINARY', 'CL', 'CLASS', 'NEW', 'DE', 'DELAWARE', 'USD', 'PAR',
  'NPV', 'PAIRED', 'OF', 'AND', 'A', 'B', 'C', 'D', 'I', 'II', 'III', 'IV', 'V', 'BERMUDA',
  'IRL', 'UK', 'USA', 'US', 'SU', 'DEL', 'SERIES', 'SER', 'VOTING', 'NON', 'VTG', 'RIGHTS',
])

const PREFERRED = /\b(?:PFD|PREFERRED|PREF|PREFERENCE)\b/i
const FUND_OR_TRUST = /\b(?:FUND|ETF|MUNICIPAL|MUNI|CABCO)\b/i
const DEBT_OR_EXCHANGEABLE = /\b(?:EXCHANGEABLE|EX|SUBORDINATED|NOTE|NOTES|BOND|DEBENTURE|DEBENTURES|MTN|WARRANT|WARRANTS|CONVERTIBLE|CONV|SR|SUB)\b/i
const COUPON_OR_RATE = /%|\b\d+\.\d+\b/

function normalizeText (text) {
  return String(text || '').toUpperCase().replace(/&/g, ' AND ')
    .replace(/\([A-Z0-9]\)/g, ' ').replace(/\([A-Z]{2,4}\)/g, ' ').replace(/\([^)]*\)/g, ' ')
}

export function identityTokens (text) {
  const out = []
  for (const raw of normalizeText(text).split(/[^A-Z0-9]+/).filter(Boolean)) {
    if (GENERIC.has(raw) || /^USD\d+/.test(raw) || /^\d+(\.\d+)?$/.test(raw)) continue
    out.push(raw)
  }
  return out
}

export function tokenMatches (left, right) {
  if (left === right) return true
  if (left.length >= 3 && right.length >= 3 && (left.startsWith(right) || right.startsWith(left))) return true
  let common = 0
  while (common < Math.min(left.length, right.length) && left[common] === right[common]) common++
  if (common >= 3) return true
  // Short settlement abbreviations such as GEN/ELEC/SVC/INTL keep the first letter.
  if ((left.length >= 5 && right.length >= 2 && right.length <= 4 && left[0] === right[0]) ||
      (right.length >= 5 && left.length >= 2 && left.length <= 4 && right[0] === left[0])) return true
  return false
}

export function issuerNameMatches (securityName, description) {
  const name = identityTokens(securityName)
  const desc = identityTokens(description)
  if (!name.length || !desc.length) return false
  return name.every((token) => desc.some((other) => tokenMatches(token, other)))
}

/** Description-only evidence for a non-common or fund security. */
export function descriptionFlags (description) {
  const text = String(description || '')
  const reasons = []
  if (PREFERRED.test(text)) reasons.push('DESCRIPTION_PREFERRED')
  if (FUND_OR_TRUST.test(text)) reasons.push('DESCRIPTION_FUND_OR_TRUST')
  if (DEBT_OR_EXCHANGEABLE.test(text)) reasons.push('DESCRIPTION_DEBT_OR_EXCHANGEABLE')
  if (COUPON_OR_RATE.test(text)) reasons.push('DESCRIPTION_COUPON_OR_RATE')
  return reasons
}

/**
 * Classify one settlement quote against the issuer name that selected it.
 * `correction` may resolve an issuer-name mismatch when a dated record exists.
 */
export function classifyQuote ({ securityName, quote, correction = null }) {
  const reasons = descriptionFlags(quote?.description)
  const issuerMatch = issuerNameMatches(securityName, quote?.description)
  if (!issuerMatch) reasons.push('ISSUER_NAME_MISMATCH')
  const hardReasons = reasons.filter((reason) => reason !== 'ISSUER_NAME_MISMATCH')
  const status = hardReasons.length ? IDENTITY_STATUS.WRONG_SECURITY
    : reasons.length ? IDENTITY_STATUS.NEEDS_REVIEW : IDENTITY_STATUS.VERIFIED_COMMON
  if (correction) {
    return { status: correction.status || status, reasons: [...new Set([...reasons, ...(correction.reasonCodes || [])])], issuerMatch, correction }
  }
  if (reasons.length) return { status, reasons, issuerMatch }
  return { status: IDENTITY_STATUS.VERIFIED_COMMON, reasons: [], issuerMatch }
}

function leadNameFor (leads, cik) {
  if (!cik) return ''
  const row = (leads.rows || []).find((item) => Number(item.cik) === Number(cik))
  return row?.securityName || ''
}

/**
 * Audit one cohort from its frozen identity leads and settlement quote rows.
 * Every quote row receives a status; the lead rows that never received a quote
 * stay counted as quote-not-found.
 */
export function auditCohort ({ leads, evidence, corrections = [], correctionKey = (row) => String(row.cusip || '') }) {
  const byKey = new Map(corrections.map((item) => [item.settlementCusip || item.settlementTicker, item]))
  const quoteByCik = new Map()
  for (const row of evidence.securities || []) {
    const cik = Number(row.cik)
    if (!quoteByCik.has(cik)) quoteByCik.set(cik, row)
  }
  const quoteRows = (evidence.securities || []).map((quote) => {
    const securityName = leadNameFor(leads, quote.cik)
    const correction = byKey.get(correctionKey(quote)) || null
    const classification = classifyQuote({ securityName, quote, correction })
    return {
      settlementTicker: quote.ticker, settlementCusip: quote.cusip, cik: Number(quote.cik),
      settlementDescription: quote.description, previousCloseUSD: quote.previousCloseUSD,
      securityName, classification: classification.status, reasons: classification.reasons,
      issuerNameMatch: classification.issuerMatch,
      ...(correction ? { correctSecurity: correction.correctSecurity, quoteStatus: correction.quoteStatus, evidence: correction.evidence } : {}),
    }
  })
  const counts = { holdings: leads.rows?.length || 0, leadsMatched: 0, quoteRows: quoteRows.length,
    [IDENTITY_STATUS.VERIFIED_COMMON]: 0, [IDENTITY_STATUS.WRONG_SECURITY]: 0, [IDENTITY_STATUS.NEEDS_REVIEW]: 0 }
  for (const row of quoteRows) counts[row.classification] = (counts[row.classification] || 0) + 1
  const matchedLeadCiks = new Set((leads.rows || []).filter((row) => row.cik != null).map((row) => Number(row.cik)))
  const quotedCiks = new Set(quoteRows.map((row) => row.cik))
  counts.quoteNotFound = (leads.rows || []).filter((row) => row.cik != null && !quotedCiks.has(Number(row.cik))).length
  counts.identityUnresolved = (leads.rows || []).filter((row) => row.cik == null).length
  counts.leadsMatched = matchedLeadCiks.size
  return { counts, rows: quoteRows }
}

export function classifyHoldings ({ holdings, leads, quoteRows }) {
  const quotedByCik = new Map()
  for (const row of quoteRows) if (!quotedByCik.has(row.cik)) quotedByCik.set(row.cik, row)
  const leadByName = new Map((leads.rows || []).map((row) => [row.securityName, row]))
  return holdings.holdings.map((holding, index) => {
    const lead = leadByName.get(holding.securityName)
    const cik = lead?.cik == null ? null : Number(lead.cik)
    if (cik === null) {
      return { line: index + 1, securityName: holding.securityName, shares: holding.shares, marketValueUSD: holding.marketValueUSD,
        cik: null, quoteTicker: null, disposition: 'identity-unresolved', reason: 'No unique current-SEC name match; issuer identity not established.' }
    }
    const quoted = quotedByCik.get(cik)
    if (!quoted) {
      return { line: index + 1, securityName: holding.securityName, shares: holding.shares, marketValueUSD: holding.marketValueUSD,
        cik, quoteTicker: null, disposition: 'quote-not-found', reason: 'Issuer lead exists but the archived settlement extract has no quote row for this CIK.' }
    }
    return { line: index + 1, securityName: holding.securityName, shares: holding.shares, marketValueUSD: holding.marketValueUSD,
      cik, quoteTicker: quoted.settlementTicker, settlementCusip: quoted.settlementCusip,
      disposition: quoted.classification, reason: quoted.reasons.length ? quoted.reasons.join(', ') : null,
      ...(quoted.correctSecurity ? { correctSecurity: quoted.correctSecurity, quoteStatus: quoted.quoteStatus } : {}) }
  })
}
