/**
 * A deliberately modest CAPM diagnostic. It does not set the V4 discount rate:
 * it answers whether a single policy hurdle is close to a beta-based estimate
 * built from each listing's own recent monthly returns. Read betaStandardError
 * and rSquared before treating the point estimate as evidence.
 */
export const BETA_DIAGNOSTIC_SCHEMA_VERSION = 1
export const BETA_DIAGNOSTIC_METHOD = 'capm-5y-monthly-ols-blume-adjusted'
export const BETA_DIAGNOSTIC_MINIMUM_MONTHS = 36
export const BETA_DIAGNOSTIC_FULL_MONTHS = 60

const finite = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
const round4 = (value) => finite(value) === null ? null : Math.round(value * 10_000) / 10_000

const monthNumber = (month) => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(month))
  if (!match) throw new Error('invalid YYYY-MM month: ' + month)
  return Number(match[1]) * 12 + Number(match[2])
}
const previousMonth = (month) => {
  const n = monthNumber(month) - 1
  return Math.floor((n - 1) / 12) + '-' + String(((n - 1) % 12) + 1).padStart(2, '0')
}
const monthCloses = (rows, firstPriceMonth, lastMonth, label) => {
  if (!Array.isArray(rows)) throw new Error('monthly rows missing for ' + label)
  const byMonth = new Map()
  for (const entry of rows) {
    if (!Array.isArray(entry) || entry.length < 2) throw new Error('invalid monthly row for ' + label)
    const date = String(entry[0])
    const close = finite(entry[1])
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('invalid date for ' + label + ': ' + date)
    const month = date.slice(0, 7)
    if (month < firstPriceMonth || month > lastMonth) continue
    if (close === null || !(close > 0)) throw new Error('non-positive or invalid close for ' + label + ' at ' + date)
    if (byMonth.has(month)) throw new Error('duplicate monthly close for ' + label + ' at ' + month)
    byMonth.set(month, close)
  }
  return byMonth
}

/**
 * Build matched monthly simple returns without bridging a missing month.
 * A return exists only when both the month and its immediate predecessor are
 * present for the stock and the market. Duplicate monthly closes are rejected
 * rather than silently replaced. Only months from the caller's priced window
 * through its last return month are considered.
 */
export function alignedMonthlyReturnPairs (stockRows, marketRows, returnMonths, firstPriceMonth, labels = {}) {
  if (!Array.isArray(returnMonths) || !returnMonths.length) throw new Error('returnMonths must be non-empty')
  const lastMonth = returnMonths.at(-1)
  const stock = monthCloses(stockRows, firstPriceMonth, lastMonth, labels.stock ?? 'stock')
  const market = monthCloses(marketRows, firstPriceMonth, lastMonth, labels.market ?? 'market')
  const stockReturns = []
  const marketReturns = []
  const usedMonths = []
  for (const month of returnMonths) {
    const previous = previousMonth(month)
    if (!stock.has(month) || !stock.has(previous) || !market.has(month) || !market.has(previous)) continue
    stockReturns.push(stock.get(month) / stock.get(previous) - 1)
    marketReturns.push(market.get(month) / market.get(previous) - 1)
    usedMonths.push(month)
  }
  return { stockReturns, marketReturns, usedMonths }
}

/**
 * OLS slope, its conventional standard error and R-squared for equal-length
 * arrays of simple returns. The beta slope is unchanged if a constant monthly
 * risk-free rate is subtracted from both return series.
 */
export function betaStatistics (stockReturns = [], marketReturns = []) {
  if (!Array.isArray(stockReturns) || !Array.isArray(marketReturns) || stockReturns.length !== marketReturns.length) {
    throw new Error('betaStatistics requires equal-length return arrays')
  }
  const stock = stockReturns.map(finite)
  const market = marketReturns.map(finite)
  const n = stock.length
  if (stock.some((value) => value === null) || market.some((value) => value === null)) {
    throw new Error('betaStatistics returns must be finite')
  }
  if (n < 3) return { observations: n, betaObserved: null, betaStandardError: null, rSquared: null }
  const meanStock = stock.reduce((sum, value) => sum + value, 0) / n
  const meanMarket = market.reduce((sum, value) => sum + value, 0) / n
  let covariance = 0
  let marketVariance = 0
  let stockVariance = 0
  for (let index = 0; index < n; index++) {
    const dx = stock[index] - meanStock
    const dy = market[index] - meanMarket
    covariance += dx * dy
    marketVariance += dy * dy
    stockVariance += dx * dx
  }
  if (!(marketVariance > 0) || !(stockVariance > 0)) {
    return { observations: n, betaObserved: null, betaStandardError: null, rSquared: null }
  }
  const beta = covariance / marketVariance
  const alpha = meanStock - beta * meanMarket
  let residualSumSquares = 0
  for (let index = 0; index < n; index++) {
    const fitted = alpha + beta * market[index]
    residualSumSquares += (stock[index] - fitted) ** 2
  }
  return {
    observations: n,
    betaObserved: round4(beta),
    betaStandardError: round4(Math.sqrt(residualSumSquares / (n - 2) / marketVariance)),
    rSquared: round4(1 - residualSumSquares / stockVariance),
  }
}

/**
 * Turn stored, already-estimated beta evidence into the published diagnostic.
 * The Blume-adjusted beta (0.67 * observed + 0.33) is used for
 * costOfEquityPct; the observed-beta result is kept beside it. CAPM inputs are
 * the current V4 risk-free yield and equity premium so the comparison isolates
 * beta from the rest of the policy assumptions.
 */
export function costOfEquityDiagnostic (evidence, rateEvidence = null, equityPremiumPct = null) {
  if (!evidence) return null
  const observations = Number.isInteger(evidence.observations) ? evidence.observations : null
  const common = {
    schemaVersion: BETA_DIAGNOSTIC_SCHEMA_VERSION,
    method: BETA_DIAGNOSTIC_METHOD,
    benchmarkName: evidence.benchmarkName ?? null,
    benchmarkSymbol: evidence.benchmarkSymbol ?? null,
    observations,
    firstReturnMonth: evidence.firstReturnMonth ?? null,
    lastReturnMonth: evidence.lastReturnMonth ?? null,
  }
  if (observations === null) return { ...common, status: 'invalid-evidence' }
  if (observations < BETA_DIAGNOSTIC_MINIMUM_MONTHS) {
    return { ...common, status: 'insufficient', minimumObservations: BETA_DIAGNOSTIC_MINIMUM_MONTHS, costOfEquityPct: null, costOfEquityAtObservedBetaPct: null, costOfEquityMinusPolicyPp: null }
  }
  const beta = finite(evidence.betaObserved)
  const standardError = finite(evidence.betaStandardError)
  const rSquared = finite(evidence.rSquared)
  if (beta === null || standardError === null || rSquared === null) return { ...common, status: 'invalid-evidence' }
  const adjusted = beta * 0.67 + 0.33
  const riskFreePct = finite(rateEvidence?.yieldPct)
  const equityPremium = finite(equityPremiumPct)
  const policyDiscountRatePct = finite(rateEvidence?.discountRate)
  const stats = {
    ...common,
    betaObserved: round4(beta),
    betaStandardError: round4(standardError),
    rSquared: round4(rSquared),
    betaBlumeAdjusted: round4(adjusted),
    riskFreePct: round4(riskFreePct),
    equityRiskPremiumPct: round4(equityPremium),
    policyDiscountRatePct: round4(policyDiscountRatePct),
  }
  if (riskFreePct === null || equityPremium === null || policyDiscountRatePct === null) {
    return { ...stats, status: 'rate-unavailable', costOfEquityPct: null, costOfEquityAtObservedBetaPct: null, costOfEquityMinusPolicyPp: null }
  }
  if (!(adjusted > 0)) {
    return { ...stats, status: 'non-positive-beta', costOfEquityPct: null, costOfEquityAtObservedBetaPct: null, costOfEquityMinusPolicyPp: null }
  }
  const cost = riskFreePct + adjusted * equityPremium
  return {
    ...stats,
    status: observations >= BETA_DIAGNOSTIC_FULL_MONTHS ? 'complete' : 'partial',
    costOfEquityPct: round4(cost),
    costOfEquityAtObservedBetaPct: round4(riskFreePct + beta * equityPremium),
    costOfEquityMinusPolicyPp: round4(cost - policyDiscountRatePct),
  }
}
