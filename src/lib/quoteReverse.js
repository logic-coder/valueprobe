// What a quoted price requires the business to deliver.
//
// A price is a claim on future cash. Holding the quote, the share count and a
// required return fixed, this solves for the cash the first mature year must
// produce so that the discounted stream matches the quote. It is a question
// about the price, not a valuation: it does not say the requirement is
// achievable, and it never produces a fair value.
//
// All amounts are in the quote currency, nominal. Rates are percent.

const finite = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

const rate = (value) => {
  const number = finite(value)
  return number === null ? null : number / 100
}

const optionalCash = (value) => value == null || value === '' ? 0 : finite(value)

/**
 * @param {object} input
 * @param {number} input.price quoted price per share
 * @param {number} input.shares external common shares with the same economic rights
 * @param {number} input.years transition years before maturity; the first mature year is years + 1
 * @param {number} input.requiredReturn required return in percent
 * @param {number} input.matureGrowth nominal growth from the first mature year on, in percent
 * @param {number} [input.distributableCashPv] present value of cash that can be distributed independently of the transition
 * @param {number} [input.transitionCashPv] present value of transition-period cash to existing holders; negative when they must fund it
 * @returns {{ requiredCash: number|null, equityValue: number, covered: boolean, reason: string|null }}
 *   requiredCash is null when there is no solution; covered is true when the
 *   already-distributable cash accounts for the whole quote.
 */
export function requiredMatureCash (input = {}) {
  const price = finite(input.price)
  const shares = finite(input.shares)
  const years = finite(input.years)
  const r = rate(input.requiredReturn)
  const g = rate(input.matureGrowth)
  const distributable = optionalCash(input.distributableCashPv)
  const transition = optionalCash(input.transitionCashPv)
  if (price === null || !(price > 0)) return { requiredCash: null, equityValue: null, covered: false, reason: 'price' }
  if (shares === null || !(shares > 0)) return { requiredCash: null, equityValue: null, covered: false, reason: 'shares' }
  if (years === null || years < 0 || !Number.isInteger(years)) return { requiredCash: null, equityValue: null, covered: false, reason: 'years' }
  if (r === null || g === null || r <= -1 || g < -1) return { requiredCash: null, equityValue: null, covered: false, reason: 'rate' }
  if (!(r > g)) return { requiredCash: null, equityValue: null, covered: false, reason: 'no-solution' }
  if (distributable === null || distributable < 0 || transition === null) {
    return { requiredCash: null, equityValue: null, covered: false, reason: 'cash' }
  }
  const equityValue = price * shares
  const residual = equityValue - distributable - transition
  if (!Number.isFinite(equityValue) || !Number.isFinite(residual)) {
    return { requiredCash: null, equityValue: null, covered: false, reason: 'range' }
  }
  if (residual <= 0) return { requiredCash: 0, equityValue, covered: true, reason: null }
  const requiredCash = residual * Math.pow(1 + r, years) * (r - g)
  if (!Number.isFinite(requiredCash) || requiredCash <= 0) {
    return { requiredCash: null, equityValue, covered: false, reason: 'range' }
  }
  return { requiredCash, equityValue, covered: false, reason: null }
}

/**
 * Inverse of requiredMatureCash: the price per share that a given first-mature-year
 * cash implies under the same assumptions. Used to check that the solver round-trips.
 */
export function priceFromMatureCash (input = {}) {
  const shares = finite(input.shares)
  const years = finite(input.years)
  const r = rate(input.requiredReturn)
  const g = rate(input.matureGrowth)
  const cash = finite(input.requiredCash)
  const distributable = optionalCash(input.distributableCashPv)
  const transition = optionalCash(input.transitionCashPv)
  if (shares === null || !(shares > 0) || years === null || years < 0 || !Number.isInteger(years)) return null
  if (r === null || g === null || r <= -1 || g < -1 || !(r > g) || cash === null || cash < 0) return null
  if (distributable === null || distributable < 0 || transition === null) return null
  const factor = Math.pow(1 + r, years) * (r - g)
  if (!Number.isFinite(factor) || factor <= 0) return null
  return finite((cash / factor + distributable + transition) / shares)
}
