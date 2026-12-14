// Earnings-path and cash-path economic consistency (F07/F08).
//
// The v4 production model blends the earnings and cash bases with a fixed
// 2/3 weight. This module provides research-candidate functions that keep the
// two paths independent, per the design document's Candidate A direction:
//
//   Candidate A: Dynamic earnings path as the primary valuation, with the
//   cash path serving as cross-validation and scenario control — not as a
//   fixed-weight blend component.
//
// The module does NOT replace the production algorithm. It is used by the
// research protocol to compare candidates against the baseline.

import { presentValue, residualIncomeValue } from './dcf.js'
import { assessIncrementalReturn, EVIDENCE_TIER } from './incrementalReturn.js'

const finite = (v) => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const positive = (v) => {
  const n = finite(v)
  return n !== null && n > 0 ? n : null
}

const round2 = (v) => Number.isFinite(v) ? Math.round(v * 100) / 100 : null
const round4 = (v) => Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null

/**
 * Compute the independent earnings-path value.
 *
 * Path A: normalized earnings → growth & reinvestment constraint →
 * distributable cash → discount.
 *
 * The payout rate is derived from the growth rate and the funding ROE
 * (incremental return when below cost of equity, level ROE otherwise).
 * No cash-path information is mixed in.
 *
 * @param {object} input
 * @param {number} input.earningsBase  starting sustainable earnings per share.
 * @param {number} input.discountRate  required return in percent.
 * @param {number} input.growth  growth rate in percent.
 * @param {number} input.terminalGrowth  terminal growth in percent.
 * @param {number} input.years  explicit forecast years.
 * @param {number|null} input.fundingRoe  the ROE used for retention sizing.
 * @param {number|null} input.payoutRatio  reported payout ratio (0..1), if any.
 * @param {number|null} input.yearsOfTerminalGrowth  optional terminal growth years.
 * @returns {{ value: number|null, payoutRate: number, payoutSource: string, base: number|null }}
 */
export function earningsPathValue (input) {
  const base = positive(input.earningsBase)
  const r = finite(input.discountRate)
  const g = finite(input.growth)
  const terminal = finite(input.terminalGrowth)
  const years = finite(input.years)
  if (!base || !r || g === null || terminal === null || !years) {
    return { value: null, payoutRate: null, payoutSource: 'unavailable', base }
  }

  const fundingRoe = finite(input.fundingRoe)
  const reportedPayout = finite(input.payoutRatio)

  // Derive payout from growth and funding ROE.
  const payoutRatio = reportedPayout !== null
    ? Math.min(1, Math.max(0, reportedPayout))
    : g === 0 ? 1
      : fundingRoe ? Math.min(1, Math.max(0.1, 1 - g / fundingRoe))
        : 1
  const payoutSource = reportedPayout !== null ? 'reported'
    : g === 0 ? 'assumed-full'
      : fundingRoe ? 'derived'
        : 'assumed-full'

  const reinvestedBase = round4(base * payoutRatio)
  const fairValue = presentValue(0, years, r, g, reinvestedBase, terminal, input.yearsOfTerminalGrowth, false).fairValue

  return {
    value: positive(fairValue) ? round2(fairValue) : null,
    payoutRate: round4(payoutRatio),
    payoutSource,
    base: reinvestedBase,
  }
}

/**
 * Compute the independent cash-path value.
 *
 * Path B: historical operating cash → capex & cash-quality verification →
 * normalized cash → cash-growth assumption → discount.
 *
 * This path does NOT re-deduct growth-driven reinvestment from the cash base,
 * because OCF - Capex already deducts capital spending. The cash base is
 * discounted directly with the given growth and terminal assumptions.
 *
 * @param {object} input
 * @param {number} input.cashBase  normalized cash per share (after capex).
 * @param {number} input.discountRate  required return in percent.
 * @param {number} input.growth  growth rate in percent (may differ from earnings path).
 * @param {number} input.terminalGrowth  terminal growth in percent.
 * @param {number} input.years  explicit forecast years.
 * @param {number|null} input.yearsOfTerminalGrowth  optional terminal growth years.
 * @returns {{ value: number|null, base: number|null }}
 */
export function cashPathValue (input) {
  const cashBase = positive(input.cashBase)
  const r = finite(input.discountRate)
  const g = finite(input.growth)
  const terminal = finite(input.terminalGrowth)
  const years = finite(input.years)
  if (!cashBase || !r || g === null || terminal === null || !years) {
    return { value: null, base: cashBase }
  }

  const fairValue = presentValue(0, years, r, g, cashBase, terminal, input.yearsOfTerminalGrowth, false).fairValue

  return {
    value: positive(fairValue) ? round2(fairValue) : null,
    base: cashBase,
  }
}

/**
 * Compute the residual-income path value for financial institutions.
 *
 * Equity value = book + PV of future residual income.
 * ResidualIncome_t = Book_(t-1) × (ROE_t - r)
 *
 * @param {object} input
 * @param {number} input.book  tangible book value per share.
 * @param {number} input.earningsBase  starting sustainable earnings per share.
 * @param {number} input.discountRate  required return in percent.
 * @param {number} input.growth  growth rate in percent.
 * @param {number} input.terminalGrowth  terminal growth in percent.
 * @param {number} input.years  explicit forecast years.
 * @param {number} input.fadeYears  total ROE fade years (may exceed `years`).
 * @returns {{ value: number|null, roe: number|null }}
 */
export function residualIncomePathValue (input) {
  const book = positive(input.book)
  const base = positive(input.earningsBase)
  const r = finite(input.discountRate)
  const g = finite(input.growth)
  const terminal = finite(input.terminalGrowth)
  const years = finite(input.years)
  const fadeYears = finite(input.fadeYears) ?? years
  if (!book || !base || !r || g === null || terminal === null || !years) {
    return { value: null, terminalShare: null }
  }

  const result = residualIncomeValue(book, base, r, g, terminal, years, fadeYears)
  return {
    value: positive(result?.fairValue) ? round2(result.fairValue) : null,
    roe: result?.roe ?? null,
  }
}

/**
 * Symmetric percentage gap between two values.
 * gapPct = 200 × |Va - Vb| / (Va + Vb)
 *
 * @param {number} a
 * @param {number} b
 * @returns {number|null}
 */
export function gapPct (a, b) {
  const va = positive(a)
  const vb = positive(b)
  if (!va || !vb) return null
  return round4(200 * Math.abs(va - vb) / (va + vb))
}

/**
 * Candidate A: earnings-path primary with cash cross-validation.
 *
 * The primary value comes from the earnings path. The cash path provides a
 * cross-check: if the two disagree by more than the threshold, the result is
 * marked as a scenario (not a point estimate) and the cash value is reported
 * as a diagnostic.
 *
 * @param {object} input  combined inputs for both paths.
 * @param {number} disagreementThreshold  percentage gap that triggers scenario mode.
 * @returns {{
 *   value: number|null,
 *   earningsPath: object,
 *   cashPath: object|null,
 *   crossModelGapPct: number|null,
 *   pointEstimateAllowed: boolean,
 * }}
 */
export function candidateA (input, disagreementThreshold = 50) {
  const earnings = earningsPathValue(input)
  const cash = input.cashBase ? cashPathValue(input) : null

  const gap = earnings.value && cash?.value ? gapPct(earnings.value, cash.value) : null
  const pointEstimateAllowed = earnings.value !== null
    && (gap === null || gap <= disagreementThreshold)

  return {
    value: earnings.value,
    earningsPath: earnings,
    cashPath: cash,
    crossModelGapPct: gap,
    pointEstimateAllowed,
  }
}
