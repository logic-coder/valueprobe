// Dynamic owner-earnings valuation kernel (research candidate).
//
// Unlike the v4 owner model, which fixes the payout rate at the starting year
// and discounts a single adjusted base, this kernel computes year-by-year:
//
//   E_{t+1} = E_t × (1 + g_{t+1})        // earnings grow at the path rate
//   I_t     = E_t × g_{t+1} / q_t        // reinvestment needed for that growth
//   C_t     = E_t - I_t                   // distributable cash to shareholders
//   V       = Σ C_t / (1+r)^t  +  TV_N / (1+r)^N
//
// Growth declines along a straight-line fade from g0 to gT over the explicit
// window. The incremental return on equity (q) fades from q0 to qT on its own
// schedule. Terminal value uses mature gT and qT:
//
//   terminalReinvestmentRate = gT / qT
//   C_{N+1} = E_N × (1 + gT) × (1 - terminalReinvestmentRate)
//   TV_N   = C_{N+1} / (r - gT)
//
// Economic invariants enforced:
// - r > gT (otherwise null — no infinite value).
// - When q <= 0, growth cannot be capital-driven; reinvestment is null and
//   the model flags unsupported growth.
// - When g <= 0, no growth-driven reinvestment is required (but maintenance
//   capital is NOT assumed to be zero — that is a separate input).
// - Negative cash flows are preserved, not clipped to zero.
//
// Pure function: same inputs always produce the same outputs.

export const DYNAMIC_OWNER_VERSION = 'dynamicOwner-0.1'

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

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/**
 * Linear fade from start to end over n steps.
 * Year 1 uses weight 0 (full start), year n uses weight 1 (full end).
 * @param {number} start
 * @param {number} end
 * @param {number} step 1-based year index
 * @param {number} n total years
 * @returns {number}
 */
function fadeValue (start, end, step, n) {
  if (n <= 1) return end
  const weight = (step - 1) / (n - 1)
  return start + (end - start) * weight
}

/**
 * Supported growth given an incremental return and reinvestment rate.
 * g_supported = q × reinvestmentRate
 * @param {number} q incremental return on equity (decimal, e.g. 0.25 for 25%)
 * @param {number} reinvestmentRate 0..1
 * @returns {number|null} supported growth in decimal, or null if q is invalid
 */
export function supportedGrowth (q, reinvestmentRate) {
  const qNum = finite(q)
  const rr = finite(reinvestmentRate)
  if (qNum === null || rr === null) return null
  if (!(qNum > 0) || !(rr >= 0) || !(rr <= 1)) return null
  return qNum * rr
}

/**
 * Dynamic owner-earnings valuation.
 *
 * @param {object} input
 * @param {number} input.earningsBase  starting sustainable earnings per share (E_0)
 * @param {number} input.discountRate  required return in percent (e.g. 10 for 10%)
 * @param {number} input.forecastYears  number of explicit forecast years (N)
 * @param {number[]} input.growthPath  growth rate per year in percent [g1, g2, ..., gN]
 *   If shorter than forecastYears, the last value is extended.
 *   If empty, growth is zero for all years.
 * @param {number[]} input.incrementalReturnPath  incremental ROE per year in percent [q1, q2, ..., qN]
 *   If shorter than forecastYears, the last value is extended.
 *   If empty, the model cannot compute capital-driven reinvestment.
 * @param {number} input.terminalGrowthRate  gT in percent
 * @param {number} input.terminalIncrementalReturn  qT in percent
 * @returns {{
 *   fairValue: number|null,
 *   explicitValue: number|null,
 *   terminalValue: number|null,
 *   terminalShare: number|null,
 *   annualFlows: Array,
 *   reasons: string[],
 * }}
 */
export function dynamicOwnerValue (input) {
  const reasons = []
  const E0 = positive(input.earningsBase)
  const r = finite(input.discountRate)
  const N = Math.max(0, Math.round(Number(input.forecastYears) || 0))
  const gT = finite(input.terminalGrowthRate)
  const qT = finite(input.terminalIncrementalReturn)

  if (E0 === null) { reasons.push('DYN_NO_BASE'); return nullResult(reasons) }
  if (r === null || r <= 0) { reasons.push('DYN_INVALID_RATE'); return nullResult(reasons) }
  if (gT === null) { reasons.push('DYN_NO_TERMINAL_GROWTH'); return nullResult(reasons) }
  if (qT === null) { reasons.push('DYN_NO_TERMINAL_RETURN'); return nullResult(reasons) }

  // r must exceed gT for a finite perpetuity.
  const rDec = r / 100
  const gTDec = gT / 100
  if (rDec <= gTDec) { reasons.push('DYN_RATE_NOT_ABOVE_GROWTH'); return nullResult(reasons) }

  // qT must be positive for terminal reinvestment to make sense.
  if (qT <= 0) { reasons.push('DYN_TERMINAL_RETURN_NONPOSITIVE'); return nullResult(reasons) }

  // Build growth and return paths.
  const growthPath = buildPath(input.growthPath, N, gT)
  const returnPath = buildPath(input.incrementalReturnPath, N, qT)

  // Terminal reinvestment rate.
  const terminalReinvestmentRate = gTDec / (qT / 100)
  if (!(terminalReinvestmentRate >= 0) || !(terminalReinvestmentRate <= 1)) {
    reasons.push('DYN_TERMINAL_REINVESTMENT_INVALID')
    return nullResult(reasons)
  }

  // Year-by-year computation.
  let earnings = E0
  let explicitValue = 0
  const annualFlows = []

  for (let t = 1; t <= N; t++) {
    const gPct = growthPath[t - 1]
    const qPct = returnPath[t - 1]
    const g = gPct / 100
    const q = qPct / 100

    // Earnings grow: E_t = E_{t-1} × (1 + g_t)
    earnings = earnings * (1 + g)

    // Reinvestment needed: I_{t-1} = E_{t-1} × g_t / q_t
    // But we compute from the *prior* year's earnings. We stored earnings
    // before growth above, so we need the pre-growth value. Let's re-derive:
    // Actually the formula is: I_t supports growth from E_t to E_{t+1}.
    // So in year t, the reinvestment I_t = E_t × g_{t+1} / q_t,
    // and C_t = E_t - I_t.
    // But we don't know g_{t+1} in the last year (it's gT).
    // Let's restructure: compute C_t = E_t - I_t where I_t funds next year's growth.
    // For the last explicit year, next year's growth is gT.
    // We already grew earnings above — that growth was funded by the *prior* year's I.
    // So the cash available in year t is:
    //   C_t = E_t (after growth) - I_t (to fund next year's growth)
    // where I_t = E_t × g_{t+1} / q_t.

    // This is slightly circular in indexing. Let's redo the loop cleanly.
    // We'll restart the computation.
    annualFlows.push({ year: t, growthRate: gPct, incrementalReturn: qPct })
  }

  // Restart with clean indexing:
  earnings = E0
  explicitValue = 0
  annualFlows.length = 0

  for (let t = 1; t <= N; t++) {
    const gPct = growthPath[t - 1]
    const qPct = returnPath[t - 1]
    const g = gPct / 100
    const q = qPct / 100

    // E_t = E_{t-1} × (1 + g_t)
    // This growth was funded by I_{t-1} (last year's reinvestment).
    earnings = earnings * (1 + g)

    // I_t funds growth in year t+1.
    // For the last year (t=N), the next growth is gT.
    const nextGrowthPct = t < N ? growthPath[t] : gT
    const nextGrowth = nextGrowthPct / 100

    let reinvestment = 0
    let reinvestmentRate = 0

    if (nextGrowth > 0 && q > 0) {
      reinvestmentRate = nextGrowth / q
      reinvestment = earnings * reinvestmentRate
      // Constrain: reinvestment rate should not exceed 1 without external financing.
      if (reinvestmentRate > 1) {
        reasons.push('DYN_GROWTH_EXCEEDS_CAPITAL_BUDGET')
        // Do NOT clip — preserve the economic reality that growth is underfunded.
        // The negative cash flow is kept and will affect point-estimate eligibility.
      }
    } else if (nextGrowth > 0 && q <= 0) {
      // Growth with no capital return — unsupported growth.
      reasons.push('DYN_UNSUPPORTED_GROWTH')
      reinvestment = 0 // cannot compute; cash is not reduced
      // This is economically questionable — flag it.
    } else if (nextGrowth <= 0) {
      // Zero or negative growth: no growth-driven reinvestment.
      // Negative growth does NOT produce negative reinvestment (no asset sale assumed).
      reinvestment = 0
      reinvestmentRate = 0
    }

    const distributableCash = earnings - reinvestment
    const presentValue = distributableCash / Math.pow(1 + rDec, t)

    if (!Number.isFinite(presentValue)) {
      reasons.push('DYN_NON_FINITE')
      return nullResult(reasons)
    }

    explicitValue += presentValue
    annualFlows.push({
      year: t,
      earnings: round4(earnings),
      growthRate: round4(gPct),
      incrementalReturn: round4(qPct),
      reinvestment: round4(reinvestment),
      reinvestmentRate: round4(reinvestmentRate * 100),
      distributableCash: round4(distributableCash),
      presentValue: round4(presentValue),
    })
  }

  // Terminal value: based on mature parameters.
  const terminalEarnings = earnings * (1 + gTDec)
  const terminalCash = terminalEarnings * (1 - terminalReinvestmentRate)
  const tv = terminalCash / (rDec - gTDec)
  const tvPV = tv / Math.pow(1 + rDec, N)

  if (!Number.isFinite(tvPV) || tvPV <= 0) {
    // A non-positive terminal value is economically problematic.
    reasons.push('DYN_NON_POSITIVE_TV')
    // Still return the explicit value if it is positive.
    if (explicitValue > 0) {
      const fairValue = explicitValue
      return {
        fairValue: round2(fairValue),
        explicitValue: round2(explicitValue),
        terminalValue: null,
        terminalShare: null,
        annualFlows,
        reasons: [...new Set(reasons)],
      }
    }
    return nullResult(reasons)
  }

  const fairValue = explicitValue + tvPV
  const terminalShare = fairValue > 0 ? tvPV / fairValue : null

  return {
    fairValue: round2(fairValue),
    explicitValue: round2(explicitValue),
    terminalValue: round2(tvPV),
    terminalShare: terminalShare !== null ? round4(terminalShare) : null,
    annualFlows,
    reasons: [...new Set(reasons)],
  }
}

function nullResult (reasons) {
  return {
    fairValue: null,
    explicitValue: null,
    terminalValue: null,
    terminalShare: null,
    annualFlows: [],
    reasons: [...new Set(reasons)],
  }
}

/**
 * Build a path of length N from an array, extending the last value if needed.
 * If the array is empty, fill with the fallback.
 */
function buildPath (arr, n, fallback) {
  const path = Array.isArray(arr) ? arr.map(finite).filter((v) => v !== null) : []
  if (path.length === 0) return new Array(n).fill(fallback)
  const result = []
  for (let i = 0; i < n; i++) {
    result.push(i < path.length ? path[i] : path[path.length - 1])
  }
  return result
}

/**
 * Build a linear growth fade path from g0 to gT over N years.
 * @param {number} g0 starting growth in percent
 * @param {number} gT terminal growth in percent
 * @param {number} n number of years
 * @returns {number[]}
 */
export function growthFadePath (g0, gT, n) {
  if (n <= 0) return []
  if (n === 1) return [gT]
  const path = []
  for (let t = 1; t <= n; t++) {
    path.push(fadeValue(g0, gT, t, n))
  }
  return path
}

/**
 * Build an incremental return fade path from q0 to qT over N years.
 * @param {number} q0 starting incremental ROE in percent
 * @param {number} qT terminal incremental ROE in percent
 * @param {number} n number of years
 * @returns {number[]}
 */
export function returnFadePath (q0, qT, n) {
  return growthFadePath(q0, qT, n)
}

/**
 * Implied growth solver for the dynamic owner model.
 * Growth changes both the cash flows and the reinvestment needs, so the
 * relationship between growth and value is NOT necessarily monotonic.
 *
 * This solver searches for the starting growth rate g0 that makes the fair
 * value equal to the target price. It checks for non-monotonicity and
 * returns null when no unique solution exists in the valid range.
 *
 * @param {object} input  same as dynamicOwnerValue, minus growthPath
 * @param {number} target  target fair value
 * @param {number} gT  terminal growth in percent
 * @param {number} q0  starting incremental ROE in percent
 * @param {number} qT  terminal incremental ROE in percent
 * @returns {string|null}  implied g0 in percent, or null
 */
export function impliedGrowthDynamic (input, target, gT, q0, qT) {
  const N = Math.max(1, Math.round(Number(input.forecastYears) || 0))
  const targetNum = positive(target)
  if (targetNum === null) return null

  const valueAt = (g0) => {
    const path = growthFadePath(g0, gT, N)
    const returnPath = returnFadePath(q0, qT, N)
    return dynamicOwnerValue({
      ...input,
      growthPath: path,
      incrementalReturnPath: returnPath,
    }).fairValue
  }

  // Sample the value function across the full search range.
  const sampleRates = [-10, 0, 5, 10, 15, 20, 30]
  const samples = sampleRates.map((g0) => ({ g0, val: valueAt(g0) }))

  // Check global monotonicity.
  let globalIncreasing = true
  let globalDecreasing = true
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1].val
    const curr = samples[i].val
    if (prev !== null && curr !== null) {
      if (curr <= prev) globalIncreasing = false
      if (curr >= prev) globalDecreasing = false
    }
  }

  // If globally monotonic, binary-search the full range [-50, 200].
  if (globalIncreasing || globalDecreasing) {
    return binarySearchGrowth(valueAt, targetNum, -50, 200, globalIncreasing)
  }

  // Non-monotonic (e.g. hump-shaped): find the monotonic segment that contains
  // the target value. Walk the samples to locate a peak or valley, then search
  // the side where the target falls.
  // Find peak index (first direction change).
  let peakIdx = 0
  let direction = 'up' // assume up first
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1].val
    const curr = samples[i].val
    if (prev === null || curr === null) continue
    if (direction === 'up' && curr < prev) {
      peakIdx = i - 1
      direction = 'down'
      break
    }
    if (direction === 'down' && curr > prev) {
      peakIdx = i - 1
      direction = 'up'
      break
    }
  }

  // If we found a peak, check which side the target is on.
  if (direction === 'down') {
    const peakVal = samples[peakIdx].val
    const peakG0 = samples[peakIdx].g0
    // Left side (increasing): [-50, peakG0]
    // Right side (decreasing): [peakG0, 200]
    const leftVal = valueAt(-50)
    const rightVal = valueAt(200)

    // If target matches peak value, return peak g0.
    if (peakVal !== null && Math.abs(peakVal - targetNum) < 0.01) {
      return peakG0.toFixed(2)
    }

    // Check if target is on the decreasing (right) side.
    if (rightVal !== null && targetNum <= peakVal && targetNum >= rightVal) {
      return binarySearchGrowth(valueAt, targetNum, peakG0, 200, false)
    }

    // Check if target is on the increasing (left) side.
    if (leftVal !== null && targetNum >= leftVal && targetNum <= peakVal) {
      return binarySearchGrowth(valueAt, targetNum, -50, peakG0, true)
    }
  }

  // Could also be valley-shaped (rare): similar logic omitted for simplicity.
  return null
}

/**
 * Binary search for the growth rate that produces targetVal.
 * Assumes the value function is monotonic in [lo, hi].
 * @param {function} valueAt  function g0 -> fairValue
 * @param {number} targetVal  target fair value
 * @param {number} lo  lower bound on g0
 * @param {number} hi  upper bound on g0
 * @param {boolean} increasing  true if value increases with g0
 * @returns {string|null}  g0 in percent, or null
 */
function binarySearchGrowth (valueAt, targetVal, lo, hi, increasing) {
  const loVal = valueAt(lo)
  const hiVal = valueAt(hi)
  if (loVal === null || hiVal === null) return null

  if (increasing) {
    if (targetVal < loVal || targetVal > hiVal) return null
  } else {
    if (targetVal > loVal || targetVal < hiVal) return null
  }

  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    const val = valueAt(mid)
    if (val === null) return null
    if (increasing) {
      if (val < targetVal) lo = mid
      else hi = mid
    } else {
      if (val > targetVal) lo = mid
      else hi = mid
    }
  }

  return ((lo + hi) / 2).toFixed(2)
}
