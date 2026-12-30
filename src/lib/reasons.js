// Stable reason and warning codes for the public policy. A published value is
// either a number plus zero or more warnings, or null plus one or more reasons.
// The UI translates the codes; the data gate rejects unknown ones. Never
// renumber or reuse a code: bump the policy version instead.
export const REASON = Object.freeze({
  NO_SNAPSHOT: 'NO_SNAPSHOT',
  NO_EPS: 'NO_EPS',
  NON_POSITIVE_EPS: 'NON_POSITIVE_EPS',
  // Annual EPS exists but the recency-weighted normalized base is zero or negative.
  NON_POSITIVE_BASE: 'NON_POSITIVE_BASE',
  NO_GROWTH: 'NO_GROWTH',
  NO_BOOK: 'NO_BOOK',
  NOT_FINITE: 'NOT_FINITE',
  INDUSTRY_MODEL_PENDING: 'INDUSTRY_MODEL_PENDING',
  // After the official base is chosen, the two valuations still differ by more than 3×.
  CASH_UNRECONCILED: 'CASH_UNRECONCILED',
  // Negative or conflicting history, and the latest reported EPS is not positive.
  UNSTABLE_BASE_REGIME: 'UNSTABLE_BASE_REGIME',
  // No clean complete fiscal year can form a positive official base. TTM is display-only.
  BASE_QUALITY_INSUFFICIENT: 'BASE_QUALITY_INSUFFICIENT',
  // Stored per-share figures cannot be reconciled to the quoted security unit,
  // or the reporting/per-share currency evidence is missing or conflicting.
  UNIT_UNRECONCILED: 'UNIT_UNRECONCILED',
  // v4 refuses when the v3 baseline did not carry all valuation inputs or the
  // cash-upside path cannot form a positive value.
  V4_INPUT_MISSING: 'V4_INPUT_MISSING',
  V4_NO_POSITIVE_VALUE: 'V4_NO_POSITIVE_VALUE',
  // v4: incremental return on new capital trails the stocked ROE, so retention
  // was sized by the increment.
  V4_REINVESTMENT_QUALITY: 'V4_REINVESTMENT_QUALITY',
  // v4: the cash cross-check includes all investing outflows, not only capex.
  V4_CASH_BASIS_BROAD: 'V4_CASH_BASIS_BROAD',
  V4_FUNDING_ROE_LEVEL_ONLY: 'V4_FUNDING_ROE_LEVEL_ONLY',
  V4_GROWTH_EXCEEDS_FUNDING_ROE: 'V4_GROWTH_EXCEEDS_FUNDING_ROE',
  V4_PROXY_PATH: 'V4_PROXY_PATH',
  V4_CASH_PROXY_UNINDEPENDENT: 'V4_CASH_PROXY_UNINDEPENDENT',
  V4_CASH_SHORTFALL: 'V4_CASH_SHORTFALL',
  // A confirmed fact or scope error withdrew this publication record. The
  // reason is a publication action, not a model result; see withheld on the
  // entry and the issue register for the source and pending rebuild.
  KNOWN_FACT_ISSUE_WITHHELD: 'KNOWN_FACT_ISSUE_WITHHELD',
})

export const WARNING = Object.freeze({
  CAPPED_GROWTH: 'CAPPED_GROWTH',
  // v2 meaning, kept for frozen artifacts: a negative rate was still extrapolated.
  NEGATIVE_HISTORY_GROWTH: 'NEGATIVE_HISTORY_GROWTH',
  // Official v3: a negative window was floored to 0% and the terminal input was zeroed.
  NEGATIVE_HISTORY_ZEROED: 'NEGATIVE_HISTORY_ZEROED',
  // Official growth used only the five-year window, or assumed a 0% start with no window.
  SHORT_HISTORY: 'SHORT_HISTORY',
  // No 10y or 5y window, but a positive repeatable base: start at 0%, fade to the default terminal.
  NO_WINDOW_ZERO_START: 'NO_WINDOW_ZERO_START',
  GROWTH_ABOVE_RETENTION: 'GROWTH_ABOVE_RETENTION',
  RATE_FALLBACK: 'RATE_FALLBACK',
  DISCOUNT_CLAMPED: 'DISCOUNT_CLAMPED',
  PRICE_MISSING: 'PRICE_MISSING',
  STALE_PRICE: 'STALE_PRICE',
  STALE_DATA: 'STALE_DATA',
  QUOTE_DATE_UNKNOWN: 'QUOTE_DATE_UNKNOWN',
  EARNINGS_DATE_UNKNOWN: 'EARNINGS_DATE_UNKNOWN',
  // Route rests on missing provider columns, and the other model would differ.
  CLASSIFICATION_UNVERIFIED: 'CLASSIFICATION_UNVERIFIED',
  // Owner model on a REIT/refiner: no FFO/AFFO or mid-cycle normalisation.
  MODEL_CAVEAT: 'MODEL_CAVEAT',
  // After-capex cash cross-check differs from the published value by 25–49%.
  CASH_DIVERGENCE: 'CASH_DIVERGENCE',
  // Both sides form a positive value and differ by 50–200%; the published mid is their midpoint.
  CASH_MIDPOINT: 'CASH_MIDPOINT',
  // Earnings and cash rose together, so both bases use the latest complete fiscal year.
  LATEST_FY_BASE: 'LATEST_FY_BASE',
  // Terminal growth was cut to (at most) two points under the discount rate.
  TERMINAL_CAPPED: 'TERMINAL_CAPPED',
  // The published base is normalised away from the latest reported EPS.
  NORMALIZED_EPS: 'NORMALIZED_EPS',
  // Life-insurer GAAP tangible book can be distorted by AOCI and deferred acquisition costs.
  LIFE_BOOK_QUALITY: 'LIFE_BOOK_QUALITY',
  // Depreciation is missing, so maintenance capex cannot be listed. The published base is still normalised earnings.
  OWNER_BASE_GAP: 'OWNER_BASE_GAP',
  // Windows disagree or history is negative. The point estimate keeps the default terminal; the range includes a 0% terminal.
  REGIME_UNCERTAIN: 'REGIME_UNCERTAIN',
  // Kept to read historical artifacts that used a latest-year earnings/cash midpoint.
  RECENT_BASE_LAG: 'RECENT_BASE_LAG',
  // A kept snapshot took a fresh quote after a failed filings refresh: a split
  // since the last filing cannot be ruled out, so the two sides may not share a basis.
  SPLIT_UNVERIFIED: 'SPLIT_UNVERIFIED',
  // A new listing whose quote feed has no market cap cannot be cross-checked
  // against the filing share count; the per-share basis is disclosed, not guessed.
  SHARE_BASIS_UNVERIFIED: 'SHARE_BASIS_UNVERIFIED',
  // Latest two clean years confirm a new earnings platform; the base uses the last three weighted years.
  PERSISTENT_STEP_BASE: 'PERSISTENT_STEP_BASE',
  // Complete-year earnings are too volatile for a short weighted window or a step; the base uses a longer through-cycle average.
  THROUGH_CYCLE_BASE: 'THROUGH_CYCLE_BASE',
  // TTM includes a material non-operating gain and is not used as the official base.
  TTM_NONOPERATING: 'TTM_NONOPERATING',
  // TTM non-operating quality could not be confirmed; TTM is not used as the official base.
  TTM_QUALITY_UNKNOWN: 'TTM_QUALITY_UNKNOWN',
  // TTM is more than 180 days later than the annual cash date; cash still participates.
  CASH_PERIOD_LAG: 'CASH_PERIOD_LAG',
  // Fewer than three complete fiscal years; a short-history normalisation was used.
  BASE_HISTORY_SHORT: 'BASE_HISTORY_SHORT',
  // Some fiscal years are non-operating or unknown and were down-weighted; they cannot confirm a step.
  BASE_QUALITY_REDUCED: 'BASE_QUALITY_REDUCED',
  // No clean year, but the latest year is merely unknown and same-period cash is positive:
  // the base is the lower of that year's EPS and cash, and is never mid-pointed upward.
  BASE_CASH_CONFIRMED: 'BASE_CASH_CONFIRMED',
  // v4: no three-year after-capex cash history; the value rests on earnings alone.
  CASH_UNAVAILABLE: 'CASH_UNAVAILABLE',
  // v4: the route lacks SEC column evidence; the other model would publish a materially different number.
  ROUTE_UNVERIFIED: 'ROUTE_UNVERIFIED',
  // v4: cash-led and earnings-only values differ by more than 50%.
  MODEL_DISAGREEMENT: 'MODEL_DISAGREEMENT',
  // v4: the value is below 10% of the price; it is a scenario, not a point estimate.
  TINY_PRICED_BASE: 'TINY_PRICED_BASE',
  // v4: payout was unavailable upstream and derived from the growth/return gap.
  PAYOUT_DERIVED: 'PAYOUT_DERIVED',
  // v4: a persistent earnings trend half-moved the normalized base.
  BASE_TREND_ADJUSTED: 'BASE_TREND_ADJUSTED',
  // v4: consecutive earnings above the cost of equity bought extra ROE-fade years.
  EXCESS_ROE_EXTENDED: 'EXCESS_ROE_EXTENDED',
  // v4: the retained base uses the incremental return, not the level ROE.
  REINVESTMENT_QUALITY: 'REINVESTMENT_QUALITY',
  // v4: the free-cash-flow cross-check uses total investing flows (HK data).
  CASH_BASIS_BROAD: 'CASH_BASIS_BROAD',
  FUNDING_ROE_LEVEL_ONLY: 'FUNDING_ROE_LEVEL_ONLY',
  GROWTH_EXCEEDS_FUNDING_ROE: 'GROWTH_EXCEEDS_FUNDING_ROE',
  PROXY_PATH: 'PROXY_PATH',
  CASH_PROXY_UNINDEPENDENT: 'CASH_PROXY_UNINDEPENDENT',
  CASH_SHORTFALL: 'CASH_SHORTFALL',
  DISCOUNT_FLOOR_APPLIED: 'DISCOUNT_FLOOR_APPLIED',
})

/** Canonical order for the artifact, so diffs stay readable. */
export const REASON_ORDER = Object.freeze(Object.values(REASON))
export const WARNING_ORDER = Object.freeze(Object.values(WARNING))
export const REASON_CODES = REASON_ORDER
export const WARNING_CODES = WARNING_ORDER

const REASON_SET = new Set(REASON_ORDER)
const WARNING_SET = new Set(WARNING_ORDER)

export const isKnownReason = (code) => REASON_SET.has(code)
export const isKnownWarning = (code) => WARNING_SET.has(code)

/** Sort codes in canonical order; unknown codes sink to the end (caught by the gate). */
export const orderBy = (list, codes) => [...new Set(list)].sort((a, b) => {
  const left = codes.indexOf(a)
  const right = codes.indexOf(b)
  return (left === -1 ? codes.length : left) - (right === -1 ? codes.length : right)
})
