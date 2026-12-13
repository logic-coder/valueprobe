export const V4_RESEARCH_POLICY = Object.freeze({
  version: 'v4',
  promoted: false,
  baseline: 'v3',
  minimumAnnualHistory: 3,
})

const finite = (value) => Number.isFinite(Number(value)) && value !== null && value !== undefined && value !== ''
const num = (value) => finite(value) ? Number(value) : null
const round4 = (value) => finite(value) ? Math.round(Number(value) * 10000) / 10000 : null

export function median (values) {
  const rows = values.map(num).filter((value) => value !== null).sort((left, right) => left - right)
  if (!rows.length) return null
  const middle = Math.floor(rows.length / 2)
  return rows.length % 2 ? rows[middle] : (rows[middle - 1] + rows[middle]) / 2
}

function stdev (values) {
  const rows = values.map(num).filter((value) => value !== null)
  if (rows.length < 2) return null
  const mean = rows.reduce((sum, value) => sum + value, 0) / rows.length
  return Math.sqrt(rows.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (rows.length - 1))
}

function coefficientOfVariation (values) {
  const rows = values.map(num).filter((value) => value !== null)
  const mean = rows.length ? rows.reduce((sum, value) => sum + value, 0) / rows.length : null
  const deviation = stdev(rows)
  return mean === null || deviation === null || mean === 0 ? null : deviation / Math.abs(mean)
}

function ratio (numerator, denominator) {
  const top = num(numerator)
  const bottom = num(denominator)
  return top === null || bottom === null || bottom === 0 ? null : top / bottom
}

function yearOf (date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}/.test(date)) return null
  return Number(date.slice(0, 4))
}

function pairedHistory (annual, minimumYears = V4_RESEARCH_POLICY.minimumAnnualHistory, required = ['earnings', 'cash']) {
  if (!Array.isArray(annual)) return { rows: [], reasons: ['V4_RESEARCH_INPUT_MISSING'] }
  const ordered = annual
    .map((row) => ({ row, year: Number.isFinite(Number(row?.fy)) && Number(row?.fy) > 0 ? Number(row.fy) : yearOf(row?.date) }))
    .filter(({ row, year }) => row && year !== null)
    .sort((left, right) => left.year - right.year)
  if (!ordered.length) return { rows: [], reasons: ['V4_RESEARCH_INPUT_MISSING'] }
  const hasRequired = (row) => required.every((field) => num(field === 'earnings' ? row.eps_without_nri ?? row.eps : row.free_cash_flow_per_share) !== null)
  const latest = ordered.at(-1)
  if (!hasRequired(latest.row)) return { rows: [], reasons: ['V4_RESEARCH_INPUT_MISSING'] }
  const rows = [latest]
  for (let index = ordered.length - 2; index >= 0 && rows.length < minimumYears; index -= 1) {
    const candidate = ordered[index]
    if (latest.year - candidate.year !== rows.length || !hasRequired(candidate.row)) break
    rows.unshift(candidate)
  }
  return rows.length === minimumYears
    ? { rows: rows.map(({ row }) => row), reasons: [] }
    : { rows: [], reasons: ['V4_RESEARCH_NON_CONSECUTIVE_HISTORY'] }
}

export function annualBaseEvidence (annual, basis) {
  if (!['earnings', 'cash'].includes(basis)) return { status: 'refused', reasons: ['V4_RESEARCH_INPUT_MISSING'], years: 0, base: null }
  const history = pairedHistory(annual, V4_RESEARCH_POLICY.minimumAnnualHistory, [basis])
  if (history.reasons.length) return { status: 'refused', reasons: history.reasons, years: 0, base: null }
  const values = history.rows.map((row) => num(basis === 'earnings' ? row.eps_without_nri ?? row.eps : row.free_cash_flow_per_share))
  return { status: 'ok', reasons: [], years: values.length, base: round4(median(values)) }
}

export function longMedianEvidence (annual, basis, years = 5) {
  if (!['earnings', 'cash'].includes(basis)) return { status: 'refused', reasons: ['V4_RESEARCH_INPUT_MISSING'], years: 0, base: null }
  const rows = (Array.isArray(annual) ? annual : [])
    .map((row) => ({ row, year: Number.isFinite(Number(row?.fy)) && Number(row.fy) > 0 ? Number(row.fy) : yearOf(row?.date) }))
    .filter(({ row, year }) => row && year !== null)
    .sort((left, right) => left.year - right.year)
    .slice(-years)
    .map(({ row }) => num(basis === 'earnings' ? row.eps_without_nri ?? row.eps : row.free_cash_flow_per_share))
    .filter((value) => value !== null)
  if (!rows.length) return { status: 'refused', reasons: ['V4_RESEARCH_INPUT_MISSING'], years: 0, base: null }
  return { status: 'ok', reasons: [], years: rows.length, base: round4(median(rows)) }
}

export function annualEvidence (annual) {
  const history = pairedHistory(annual)
  if (history.reasons.length) {
    return {
      status: 'refused', reasons: history.reasons, years: 0,
      earningsBase: null, cashBase: null, features: null, rows: [],
    }
  }
  const rows = history.rows
  const earnings = rows.map((row) => num(row.eps_without_nri) ?? num(row.eps))
  const cash = rows.map((row) => num(row.free_cash_flow_per_share))
  const earningsBase = median(earnings)
  const cashBase = median(cash)
  const accruals = earnings.map((value, index) => value - cash[index])
  const bookRows = rows.map((row) => num(row.book_value_per_share)).filter((value) => value !== null && value > 0)
  const roe = bookRows.length === rows.length ? median(earnings.map((value, index) => value / bookRows[index])) : null
  const capexIntensity = median(rows.map((row) => ratio(row.capex_per_share, row.revenue_per_share)))
  const sbcIntensity = median(rows.map((row) => ratio(row.sbc_per_share, row.revenue_per_share)))
  return {
    status: 'ok', reasons: [], years: rows.length,
    earningsBase: round4(earningsBase), cashBase: round4(cashBase),
    features: {
      accrualMedian: round4(median(accruals)),
      accrualVolatility: round4(stdev(accruals)),
      cashConversion: round4(ratio(cashBase, earningsBase === 0 ? null : Math.abs(earningsBase))),
      earningsVolatility: round4(coefficientOfVariation(earnings)),
      cashVolatility: round4(coefficientOfVariation(cash)),
      capexIntensity: round4(capexIntensity),
      sbcIntensity: round4(sbcIntensity),
      roe: round4(roe),
      negativeCashYears: cash.filter((value) => value < 0).length,
    },
    rows,
  }
}

export function fitCashWeight (training, options = {}) {
  const rows = (Array.isArray(training) ? training : []).filter((row) => (
    finite(row?.earnings) && finite(row?.cash) && finite(row?.actual)
  ))
  const priorStrength = Math.max(0, Number(options.priorStrength ?? 20))
  const prior = Math.min(0.75, Math.max(0.25, Number(options.prior ?? 0.5)))
  const bounds = options.bounds ?? [0.25, 0.75]
  const low = Math.max(0, Number(bounds[0]))
  const high = Math.min(1, Number(bounds[1]))
  if (!rows.length) {
    return { cashWeight: prior, earningsWeight: 1 - prior, observations: 0, priorStrength, rawCashWeight: null, mae: null, status: 'prior-only' }
  }
  let bestWeight = prior
  let bestLoss = Infinity
  for (let step = 0; step <= 40; step += 1) {
    const weight = low + (high - low) * step / 40
    const loss = rows.reduce((sum, row) => {
      const prediction = (1 - weight) * Number(row.earnings) + weight * Number(row.cash)
      return sum + Math.abs(prediction - Number(row.actual))
    }, 0) / rows.length
    if (loss < bestLoss) {
      bestLoss = loss
      bestWeight = weight
    }
  }
  const cashWeight = Math.min(high, Math.max(low, (rows.length * bestWeight + priorStrength * prior) / (rows.length + priorStrength)))
  return {
    cashWeight: round4(cashWeight), earningsWeight: round4(1 - cashWeight), observations: rows.length,
    priorStrength, rawCashWeight: round4(bestWeight), mae: round4(bestLoss), status: 'fitted',
  }
}

export function fitAccrualPersistence (training, options = {}) {
  const rows = (Array.isArray(training) ? training : []).filter((row) => (
    finite(row?.earnings) && finite(row?.accrual) && finite(row?.actual)
  ))
  const priorStrength = Math.max(0, Number(options.priorStrength ?? 20))
  const prior = Math.min(1, Math.max(0, Number(options.prior ?? 0.5)))
  if (!rows.length) return { persistence: prior, observations: 0, priorStrength, rawPersistence: null, mae: null, status: 'prior-only' }
  let bestPersistence = prior
  let bestLoss = Infinity
  for (let step = 0; step <= 40; step += 1) {
    const persistence = step / 40
    const loss = rows.reduce((sum, row) => {
      const prediction = Number(row.earnings) - persistence * Number(row.accrual)
      return sum + Math.abs(prediction - Number(row.actual))
    }, 0) / rows.length
    if (loss < bestLoss) {
      bestLoss = loss
      bestPersistence = persistence
    }
  }
  const persistence = Math.min(1, Math.max(0, (rows.length * bestPersistence + priorStrength * prior) / (rows.length + priorStrength)))
  return {
    persistence: round4(persistence), observations: rows.length, priorStrength,
    rawPersistence: round4(bestPersistence), mae: round4(bestLoss), status: 'fitted',
  }
}

export function ownerEarningsFromInputs (input) {
  const required = ['eps', 'depreciation', 'maintenanceCapex', 'incrementalWorkingCapital']
  if (required.some((key) => !finite(input?.[key]))) {
    return { value: null, status: 'refused', reasons: ['V4_RESEARCH_INPUT_MISSING'] }
  }
  const sbcAddBack = input.addBackSbc === true && finite(input.sbc) ? Number(input.sbc) : 0
  const value = Number(input.eps) + Number(input.depreciation) + sbcAddBack
    - Number(input.maintenanceCapex) - Number(input.incrementalWorkingCapital)
  return { value: round4(value), status: 'ok', reasons: [] }
}

export function evaluateV4Research (annual, options = {}) {
  const evidence = annualEvidence(annual)
  if (evidence.status !== 'ok') {
    return { status: 'refused', reasons: evidence.reasons, candidates: {}, evidence }
  }
  const suppliedWeights = options.fittedWeights
  const hasFittedCashWeights = suppliedWeights?.status === 'fitted'
    && Number.isInteger(Number(suppliedWeights.observations))
    && Number(suppliedWeights.observations) > 0
    && finite(suppliedWeights.rawCashWeight)
    && finite(suppliedWeights.cashWeight)
    && Number(suppliedWeights.cashWeight) >= 0
    && Number(suppliedWeights.cashWeight) <= 1
  const fitted = hasFittedCashWeights
    ? suppliedWeights
    : fitCashWeight([], { priorStrength: 20, prior: 0.5, bounds: [0.25, 0.75] })
  const cashWeight = fitted.cashWeight
  const requestedPersistence = options.accrualPersistence ?? fitted.accrualPersistence
  const accrualPersistence = finite(requestedPersistence)
    ? Math.min(1, Math.max(0, Number(requestedPersistence)))
    : cashWeight
  const symmetric = (1 - cashWeight) * evidence.earningsBase + cashWeight * evidence.cashBase
  const accrualQuality = evidence.earningsBase - accrualPersistence * evidence.features.accrualMedian
  const ownerInputs = options.ownerInputs ?? {}
  const owner = ownerEarningsFromInputs({
    eps: evidence.earningsBase,
    depreciation: median(evidence.rows.map((row) => row.depreciation_per_share)),
    ...ownerInputs,
  })
  const candidates = {
    zeroGrowthEarnings: { base: evidence.earningsBase, status: 'ok', reasons: [] },
    zeroGrowthCash: { base: evidence.cashBase, status: 'ok', reasons: [] },
    symmetricBlend: { base: round4(symmetric), status: 'ok', reasons: [] },
    accrualQuality: { base: round4(accrualQuality), status: 'ok', reasons: [] },
    normalizedOwnerEarnings: owner,
  }
  return {
    status: fitted.status === 'fitted' ? 'ok' : 'prior-only',
    promoted: false,
    reasons: fitted.status === 'fitted' ? [] : ['V4_RESEARCH_WEIGHT_PRIOR_ONLY'],
    pointEstimateAllowed: fitted.status === 'fitted',
    fittedWeights: fitted,
    accrualPersistence: round4(accrualPersistence),
    candidates,
    evidence,
  }
}

export function presentValueOfFlows (flows, discountRate) {
  if (!Array.isArray(flows) || !flows.length || !flows.every(finite) || !(Number(discountRate) > -100)) return null
  const rate = Number(discountRate) / 100
  const value = flows.reduce((sum, flow, index) => sum + Number(flow) / (1 + rate) ** (index + 1), 0)
  return Number.isFinite(value) ? round4(value) : null
}

export function terminalValue ({ nopat, terminalGrowth, terminalRoic, discountRate, years = 0 }) {
  const earnings = num(nopat)
  const requestedGrowth = num(terminalGrowth)
  const roic = num(terminalRoic)
  const discount = num(discountRate)
  const periods = Math.max(0, Math.round(Number(years) || 0))
  if (earnings === null || requestedGrowth === null || roic === null || discount === null || roic <= 0 || discount <= 0) {
    return { status: 'refused', reasons: ['V4_RESEARCH_TERMINAL_ROIC_INVALID'] }
  }
  const requestedRate = requestedGrowth / 100
  const discountRateDecimal = discount / 100
  const growth = roic > discount ? Math.max(0, requestedRate) : 0
  if (growth >= discountRateDecimal) return { status: 'refused', reasons: ['V4_RESEARCH_TERMINAL_ROIC_INVALID'] }
  const reinvestmentRate = growth / (roic / 100)
  if (reinvestmentRate > 1) return { status: 'refused', reasons: ['V4_RESEARCH_TERMINAL_ROIC_INVALID'] }
  const distributableNopat = earnings * (1 - reinvestmentRate)
  const continuing = distributableNopat * (1 + growth) / (discountRateDecimal - growth)
  const presentValue = continuing / (1 + discountRateDecimal) ** periods
  return {
    status: 'ok', reasons: [], requestedGrowth: round4(requestedGrowth), effectiveGrowth: round4(growth * 100),
    reinvestmentRate: round4(reinvestmentRate), distributableNopat: round4(distributableNopat),
    continuingValue: round4(continuing), presentValue: round4(presentValue),
  }
}

export function winklerScore (actual, low, high, alpha = 0.2) {
  const observed = num(actual)
  const lower = num(low)
  const upper = num(high)
  if (observed === null || lower === null || upper === null || lower > upper || !(alpha > 0 && alpha < 1)) return null
  const width = upper - lower
  const penalty = observed < lower ? 2 / alpha * (lower - observed) : observed > upper ? 2 / alpha * (observed - upper) : 0
  return round4(width + penalty)
}

export function intervalCoverage (rows, actualKey = 'actual', lowKey = 'low', highKey = 'high') {
  const valid = rows.filter((row) => finite(row?.[actualKey]) && finite(row?.[lowKey]) && finite(row?.[highKey]) && Number(row[lowKey]) <= Number(row[highKey]))
  if (!valid.length) return null
  return round4(valid.filter((row) => Number(row[actualKey]) >= Number(row[lowKey]) && Number(row[actualKey]) <= Number(row[highKey])).length / valid.length)
}

export function crpsSamples (actual, samples) {
  const observed = num(actual)
  const values = (Array.isArray(samples) ? samples : []).map(num).filter((value) => value !== null).sort((left, right) => left - right)
  if (observed === null || !values.length) return null
  const first = values.reduce((sum, value) => sum + Math.abs(value - observed), 0) / values.length
  let pairwise = 0
  for (let left = 0; left < values.length; left += 1) {
    for (let right = left + 1; right < values.length; right += 1) pairwise += Math.abs(values[left] - values[right])
  }
  const second = values.length > 1 ? 2 * pairwise / (values.length * (values.length - 1)) : 0
  return round4(first - second / 2)
}
