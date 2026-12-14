import { POLICY_V4_HASH } from '../../src/lib/policy.js'
import { annualEvidence, fitAccrualPersistence, fitCashWeight, median, V4_RESEARCH_POLICY, winklerScore } from '../../src/lib/valuationV4Research.js'
import { canonicalV4ResearchPanelHash, validateV4ResearchPanel } from './v4-research-data-contract.mjs'
import { V4_RESEARCH_PROTOCOL, V4_RESEARCH_REASON_CODES, v4ResearchPromotionBlockers, v4ResearchProtocolHash } from './v4-research-protocol.mjs'

export const V4_RESEARCH_ARTIFACT_SCHEMA_VERSION = 2

const finite = (value) => Number.isFinite(Number(value)) && value !== null && value !== undefined && value !== ''
const SHA256 = /^[a-f0-9]{64}$/
const round4 = (value) => finite(value) ? Math.round(Number(value) * 10000) / 10000 : null
const mean = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
const datePart = (value) => typeof value === 'string' ? value.slice(0, 10) : null
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(datePart(value)) && Number.isFinite(Date.parse(value))
const candidateKeys = Object.freeze(['v3', 'zeroGrowthEarnings', 'zeroGrowthCash', 'symmetricBlend', 'accrualQuality'])

function holdoutIndependence (development, holdout, developmentCompanies = development, holdoutCompanies = holdout) {
  const developmentIssuers = new Set(developmentCompanies.map((row) => String(row.cik ?? row.issuer)))
  const holdoutIssuers = new Set(holdoutCompanies.map((row) => String(row.cik ?? row.issuer)))
  const overlappingIssuers = [...holdoutIssuers].filter((issuer) => developmentIssuers.has(issuer)).sort()
  const developmentDates = development.map((row) => datePart(row.decisionAt)).filter(Boolean).sort()
  const holdoutDates = holdout.map((row) => datePart(row.decisionAt)).filter(Boolean).sort()
  const disjointDecisionPeriods = Boolean(developmentDates.length && holdoutDates.length && holdoutDates[0] > developmentDates.at(-1))
  return {
    independent: overlappingIssuers.length === 0 && disjointDecisionPeriods,
    overlappingIssuers,
    disjointDecisionPeriods,
    developmentDecisionRange: developmentDates.length ? [developmentDates[0], developmentDates.at(-1)] : null,
    holdoutDecisionRange: holdoutDates.length ? [holdoutDates[0], holdoutDates.at(-1)] : null,
  }
}

// The first ten fiscal years after entry. Deciding by a tenth-row anniversary
// alone dropped December year-ends whose tenth 10-K lands after the anniversary;
// a partial first year still belongs to the first of the ten years.
export function fullTenYearPeriods (observations, entryAt) {
  if (!validDate(entryAt)) return []
  const entry = datePart(entryAt)
  const periods = (observations ?? []).filter((row) => validDate(row.periodEnd) && datePart(row.periodEnd) > entry)
    .sort((left, right) => datePart(left.periodEnd).localeCompare(datePart(right.periodEnd)))
  return periods.length < 10 ? [] : periods.slice(0, 10)
}

export function summarizeV4SafetyMarginFeasibility (panel, protocol = V4_RESEARCH_PROTOCOL) {
  const companies = (panel?.companies ?? []).filter((company) => company.split === 'final-holdout')
  const signals = []
  const unresolved = []
  let completeOutcomeHistories = 0
  for (const company of companies) {
    const forecast = (company.v3Forecasts ?? []).find((row) => row.decisionAt === company.decisionAt)
    const entryAt = forecast?.entryAt ?? company.entryAt ?? null
    const outcomes = fullTenYearPeriods(company.observations, entryAt)
    const complete = outcomes.length >= 10
      && outcomes.every((row, index) => Number(row.fy) === Number(outcomes[0].fy) + index
        && validDate(row.periodStart) && validDate(row.periodEnd) && datePart(row.periodEnd) > datePart(entryAt)
        && validDate(row.availableAt) && datePart(row.availableAt) > datePart(entryAt) && datePart(row.availableAt) >= datePart(row.periodEnd)
        && finite(row.ocf) && finite(row.capex) && row.capex >= 0
        && (index === 0 || (() => {
          const gap = (Date.parse(`${datePart(row.periodStart)}T00:00:00Z`) - Date.parse(`${datePart(outcomes[index - 1].periodEnd)}T00:00:00Z`)) / 86400000 - 1
          return gap >= 0 && gap <= 7
        })()))
    if (complete) completeOutcomeHistories += 1
    if (forecast?.status !== 'ok' || forecast.marginAssessable !== true || !(Number(forecast.marginOfSafety) > 0)) continue
    const row = { cik: company.cik, ticker: company.ticker, industry: company.industry, decisionAt: company.decisionAt, entryAt: forecast?.entryAt ?? null, marginOfSafety: forecast.marginOfSafety, outcomeYears: outcomes.length || (company.observations?.length ?? 0) }
    signals.push(row)
    const resolved = company.status === 'eligible' && finite(company.entryShares) && Number(company.entryShares) > 0
      && complete && (company.corporateActionAttribution?.status === 'resolved' || company.corporateActionAttribution?.issuer?.attributionStatus === 'resolved')
    if (!resolved) unresolved.push({ ...row, companyStatus: company.status, entryShares: company.entryShares, attributionStatus: company.corporateActionAttribution?.status ?? company.corporateActionAttribution?.issuer?.attributionStatus ?? null })
  }
  const minimumRequired = protocol.gates.risk.safetyMargin.minimumResolvedSignals
  const resolvedSignals = signals.length - unresolved.length
  if (signals.length !== resolvedSignals + unresolved.length) throw Error('Final-holdout signal count does not reconcile')
  return {
    universe: companies.length,
    positiveSignals: signals.length,
    resolvedSignals,
    unresolvedSignals: unresolved.length,
    signalCountReconciles: true,
    completeOutcomeHistories,
    minimumRequired,
    shortfall: Math.max(0, minimumRequired - resolvedSignals),
    meetsMinimum: resolvedSignals >= minimumRequired,
    signals,
    unresolved,
  }
}

function quantile (values, probability) {
  const rows = values.filter(finite).sort((left, right) => left - right)
  if (!rows.length) return null
  const position = (rows.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return rows[lower] + (rows[upper] - rows[lower]) * (position - lower)
}

function p90 (values) {
  return quantile(values, 0.9)
}

function cashPerShare (row) {
  if (!finite(row?.ocf) || !finite(row?.capex) || !finite(row?.shares) || !(Number(row.shares) > 0)) return null
  return (Number(row.ocf) - Number(row.capex)) / Number(row.shares)
}

function byFy (rows) {
  return new Map((Array.isArray(rows) ? rows : []).map((row) => [Number(row.fy), row]))
}

function annualRow (base, eps, revenue) {
  const cash = cashPerShare(base)
  if (cash === null || !finite(eps?.val) || !finite(base?.shares) || !(Number(base.shares) > 0)) return null
  return {
    date: base.periodEnd,
    eps_without_nri: Number(eps.val),
    free_cash_flow_per_share: cash,
    revenue_per_share: finite(revenue?.revenue) ? Number(revenue.revenue) / Number(base.shares) : null,
    capex_per_share: Number(base.capex) / Number(base.shares),
    depreciation_per_share: finite(base.depreciation) ? Number(base.depreciation) / Number(base.shares) : null,
    sbc_per_share: finite(base.sbc) ? Number(base.sbc) / Number(base.shares) : null,
  }
}

export function buildV4ResearchTrainingRows (panel) {
  const contract = validateV4ResearchPanel(panel)
  if (!contract.valid) return { rows: [], skipped: [{ reason: contract.reasons.join(',') }] }
  const rows = []
  const skipped = []
  for (const company of panel.companies) {
    if (company.status !== 'eligible') continue
    const eps = byFy(company.epsSeries)
    const revenue = byFy(company.revenueChecks)
    const observations = byFy(company.observations)
    const bases = [...company.baseYears].sort((left, right) => Number(left.fy) - Number(right.fy))
    for (let index = 2; index < bases.length; index += 1) {
      const history = bases.slice(index - 2, index + 1)
      if (history.some((row, position) => position > 0 && Number(row.fy) !== Number(history[position - 1].fy) + 1)) continue
      const annual = history.map((base) => annualRow(base, eps.get(Number(base.fy)), revenue.get(Number(base.fy))))
      if (annual.some((row) => row === null)) {
        skipped.push({ cik: company.cik, fy: bases[index].fy, reason: 'V4_RESEARCH_INPUT_MISSING' })
        continue
      }
      const evidence = annualEvidence(annual)
      if (evidence.status !== 'ok') {
        skipped.push({ cik: company.cik, fy: bases[index].fy, reason: evidence.reasons.join(',') })
        continue
      }
      const targetFy = Number(bases[index].fy) + 1
      const actualRow = observations.get(targetFy)
      const actual = cashPerShare(actualRow)
      if (actual === null) {
        skipped.push({ cik: company.cik, fy: bases[index].fy, reason: 'V4_RESEARCH_INPUT_MISSING' })
        continue
      }
      const v3Forecast = (company.v3Forecasts ?? []).find((row) => Number(row.fy) === Number(bases[index].fy))
      const decisionAt = v3Forecast?.decisionAt ?? null
      const entryAt = v3Forecast?.entryAt ?? null
      if (!v3Forecast || !validDate(entryAt)) {
        skipped.push({ cik: company.cik, fy: bases[index].fy, reason: 'V4_RESEARCH_FACT_NOT_PIT' })
        continue
      }
      const inputRows = [...history, ...history.map((base) => eps.get(Number(base.fy))), ...history.map((base) => revenue.get(Number(base.fy)))].filter(Boolean)
      const membership = v3Forecast?.membershipEvidence
      const membershipDates = (value) => typeof datePart(value?.observedAt) === 'string' && typeof datePart(value?.availableAt) === 'string'
      const decisionValid = typeof decisionAt === 'string' && !Number.isNaN(Date.parse(decisionAt))
        && inputRows.every((row) => datePart(row.availableAt) <= datePart(decisionAt) && datePart(row.periodEnd) <= datePart(decisionAt))
        && inputRows.every((row) => membershipDates(row.membershipEvidence) && datePart(row.membershipEvidence.observedAt) <= datePart(decisionAt) && datePart(row.membershipEvidence.availableAt) <= datePart(decisionAt))
        && membershipDates(membership) && datePart(membership.observedAt) <= datePart(decisionAt) && datePart(membership.availableAt) <= datePart(decisionAt)
      if (!decisionValid || datePart(actualRow.periodEnd) <= datePart(entryAt) || datePart(actualRow.availableAt) <= datePart(entryAt)) {
        skipped.push({ cik: company.cik, fy: bases[index].fy, reason: 'V4_RESEARCH_FACT_NOT_PIT' })
        continue
      }
      const v3 = v3Forecast.status === 'ok' && finite(v3Forecast.cashProxy) ? round4(v3Forecast.cashProxy) : null
      rows.push({
        issuer: String(company.cik),
        ticker: company.ticker,
        industry: company.industry,
        entryYear: company.entryYear,
        decisionAt,
        entryAt,
        decisionYear: Number(datePart(decisionAt).slice(0, 4)),
        targetFy,
        split: ['holdout', 'final-holdout'].includes(company.split) ? 'holdout' : 'development',
        earnings: evidence.earningsBase,
        cash: evidence.cashBase,
        accrual: evidence.features.accrualMedian,
        actual: round4(actual),
        v3,
        v3CashProxyMethod: v3Forecast.cashProxyMethod ?? null,
        v3Status: v3Forecast.status,
        v3Reasons: v3Forecast.reasons,
        v3Warnings: v3Forecast.warnings,
        v3FairValue: v3Forecast.value,
        v3Band: v3Forecast.band,
        quote: v3Forecast.quote ?? null,
        marginAssessable: v3Forecast.marginAssessable === true,
        rate: v3Forecast.rate ?? null,
        features: evidence.features,
      })
    }
  }
  rows.sort((left, right) => left.decisionAt.localeCompare(right.decisionAt) || left.issuer.localeCompare(right.issuer))
  const forecasts = panel.companies.flatMap((company) => (company.v3Forecasts ?? []).map((row) => ({ cik: company.cik, ticker: company.ticker, ...row })))
  const published = forecasts.filter((row) => row.status === 'ok')
  const refused = forecasts.filter((row) => row.status !== 'ok')
  const quoteMissing = forecasts.filter((row) => !row.quote)
  const refusalReasonCounts = {}
  for (const row of refused) for (const reason of row.reasons ?? []) refusalReasonCounts[reason] = (refusalReasonCounts[reason] ?? 0) + 1
  const fallbacks = forecasts.filter((row) => !row.rate)
  const warningRows = forecasts.filter((row) => row.warnings?.length)
  const cashRowsWithoutQuote = rows.filter((row) => !row.quote)
  const coverage = {
    forecasts: forecasts.length,
    published: published.length,
    publicationRate: round4(published.length / forecasts.length),
    pairedCashRows: rows.filter((row) => finite(row.v3)).length,
    cashRows: rows.length,
    refused: refused.length,
    v3RefusalRate: round4(refused.length / forecasts.length),
    refusalReasonCounts: Object.fromEntries(Object.entries(refusalReasonCounts).sort(([left], [right]) => left.localeCompare(right))),
    publicationQuoteCounts: {
      publishedWithQuote: published.filter((row) => row.quote).length,
      publishedWithoutQuote: published.filter((row) => !row.quote).length,
      refusedWithQuote: refused.filter((row) => row.quote).length,
      refusedWithoutQuote: refused.filter((row) => !row.quote).length,
    },
    refusals: refused.map((row) => ({ cik: row.cik, ticker: row.ticker, fy: row.fy, decisionAt: row.decisionAt, reasons: row.reasons })),
    quoteMissing: quoteMissing.length,
    quoteMissingRows: quoteMissing.map((row) => ({ cik: row.cik, ticker: row.ticker, fy: row.fy, decisionAt: row.decisionAt })),
    cashRowsWithoutQuote: cashRowsWithoutQuote.length,
    marginAssessable: published.filter((row) => row.marginAssessable).length,
    fallbacks: fallbacks.length,
    fallbackRows: fallbacks.map((row) => ({ cik: row.cik, ticker: row.ticker, fy: row.fy, decisionAt: row.decisionAt, reason: 'DGS10_MISSING' })),
    warnings: warningRows.length,
    warningRows: warningRows.map((row) => ({ cik: row.cik, ticker: row.ticker, fy: row.fy, decisionAt: row.decisionAt, warnings: row.warnings })),
  }
  return { rows, skipped, coverage }
}

export function fittedWeights (training) {
  return {
    cash: fitCashWeight(training.map((row) => ({ earnings: row.earnings, cash: row.cash, actual: row.actual })), {
      prior: V4_RESEARCH_PROTOCOL.estimation.weightPrior,
      priorStrength: V4_RESEARCH_PROTOCOL.estimation.weightPriorStrength,
      bounds: V4_RESEARCH_PROTOCOL.estimation.cashWeightBounds,
    }),
    accrual: fitAccrualPersistence(training.map((row) => ({ earnings: row.earnings, accrual: row.accrual, actual: row.actual })), {
      prior: V4_RESEARCH_PROTOCOL.estimation.accrualPersistencePrior,
      priorStrength: V4_RESEARCH_PROTOCOL.estimation.weightPriorStrength,
    }),
  }
}

function predictionFor (row, key, weights) {
  if (key === 'v3') return finite(row.v3) ? Number(row.v3) : null
  if (key === 'zeroGrowthEarnings') return Number(row.earnings)
  if (key === 'zeroGrowthCash') return Number(row.cash)
  if (key === 'symmetricBlend') return (1 - weights.cash.cashWeight) * Number(row.earnings) + weights.cash.cashWeight * Number(row.cash)
  if (key === 'accrualQuality') return Number(row.earnings) - weights.accrual.persistence * Number(row.accrual)
  return null
}

function intervalFor (row, key, weights, residuals) {
  const prediction = predictionFor(row, key, weights)
  // Candidate intervals reuse the baseline residual quantiles, so a model is
  // compared on its point forecast under the same uncertainty assumption.
  const values = residuals.v3
  if (prediction === null || !values || values.length < 10) return { low: null, high: null }
  const lowerResidual = quantile(values, 0.1)
  const upperResidual = quantile(values, 0.9)
  return { low: round4(prediction + lowerResidual), high: round4(prediction + upperResidual) }
}

export function fitPredictions (training, test) {
  const weights = fittedWeights(training)
  const residuals = Object.fromEntries(candidateKeys.map((key) => [
    key,
    training.filter((row) => finite(predictionFor(row, key, weights))).map((row) => Number(row.actual) - predictionFor(row, key, weights)),
  ]))
  return {
    weights,
    rows: test.map((row) => ({
      issuer: row.issuer,
      ticker: row.ticker,
      industry: row.industry,
      entryYear: row.entryYear,
      decisionAt: row.decisionAt,
      entryAt: row.entryAt ?? null,
      decisionYear: row.decisionYear,
      targetFy: row.targetFy,
      split: row.split,
      actual: row.actual,
      v3Status: row.v3Status ?? null,
      v3CashProxyMethod: row.v3CashProxyMethod ?? null,
      v3Reasons: row.v3Reasons ?? [],
      v3Warnings: row.v3Warnings ?? [],
      v3FairValue: row.v3FairValue ?? null,
      v3Band: row.v3Band ?? null,
      quote: row.quote ?? null,
      marginAssessable: row.marginAssessable === true,
      rate: row.rate ?? null,
      predictions: Object.fromEntries(candidateKeys.map((key) => [key, round4(predictionFor(row, key, weights))])),
      intervals: Object.fromEntries(candidateKeys.map((key) => [key, intervalFor(row, key, weights, residuals)])),
    })),
  }
}

export function walkForward (rows, { minimumTrainingRows = 15, purgeYears = 5, embargoYears = 1 } = {}) {
  const development = rows.filter((row) => row.split !== 'holdout')
  const years = [...new Set(development.map((row) => row.decisionYear))].sort((left, right) => left - right)
  const predictions = []
  const folds = []
  for (const year of years) {
    const training = development.filter((row) => row.decisionYear <= year - purgeYears - embargoYears)
    const test = development.filter((row) => row.decisionYear === year)
    if (training.length < minimumTrainingRows || !test.length) {
      folds.push({ year, status: 'skipped', training: training.length, test: test.length, reason: 'V4_RESEARCH_SAMPLE_INSUFFICIENT' })
      continue
    }
    const fitted = fitPredictions(training, test)
    predictions.push(...fitted.rows)
    folds.push({ year, status: 'scored', training: training.length, test: test.length, weights: fitted.weights })
  }
  return { predictions, folds }
}

export function scoreHoldout (development, holdout) {
  return fitPredictions(development, holdout).rows
}

export function scoredCandidates (predictions) {
  const scored = []
  for (const row of predictions) {
    for (const candidate of candidateKeys) {
      const predicted = row.predictions?.[candidate]
      if (!finite(predicted)) continue
      const interval = row.intervals?.[candidate] ?? {}
      const actual = Number(row.actual)
      const predictedValue = Number(predicted)
      const error = round4(predictedValue - actual)
      const absoluteError = round4(Math.abs(predictedValue - actual))
      const smapeDenominator = Math.abs(predictedValue) + Math.abs(actual)
      const smape = smapeDenominator === 0 ? 0 : 2 * Math.abs(predictedValue - actual) / smapeDenominator
      const rawIntervalScore = winklerScore(actual, interval.low, interval.high, 0.2)
      const intervalScale = Math.max(Math.abs(actual), Math.abs(Number(interval.low)), Math.abs(Number(interval.high)), 1e-6)
      scored.push({
        issuer: row.issuer,
        industry: row.industry,
        entryYear: row.entryYear,
        decisionYear: row.decisionYear,
        candidate,
        actual,
        predicted: predictedValue,
        error,
        absoluteError,
        smape: round4(smape),
        low: interval.low ?? null,
        high: interval.high ?? null,
        intervalScore: finite(rawIntervalScore) ? round4(rawIntervalScore / intervalScale) : null,
        covered: finite(interval.low) && finite(interval.high) ? actual >= Number(interval.low) && actual <= Number(interval.high) : null,
      })
    }
  }
  return scored
}

function metrics (rows) {
  const errors = rows.map((row) => row.absoluteError).filter(finite)
  const intervals = rows.filter((row) => finite(row.intervalScore))
  const widths = intervals.map((row) => Number(row.high) - Number(row.low))
  return {
    paired: rows.length,
    mae: round4(mean(errors)),
    medianAe: round4(median(errors)),
    p90Ae: round4(p90(errors)),
    smape: round4(mean(rows.map((row) => row.smape).filter(finite))),
    medianSmape: round4(median(rows.map((row) => row.smape).filter(finite))),
    p90Smape: round4(p90(rows.map((row) => row.smape).filter(finite))),
    bias: round4(mean(rows.map((row) => row.error).filter(finite))),
    intervalScored: intervals.length,
    coverage: round4(mean(intervals.map((row) => row.covered ? 1 : 0))),
    medianIntervalScore: round4(median(intervals.map((row) => row.intervalScore))),
    p90IntervalScore: round4(p90(intervals.map((row) => row.intervalScore))),
    meanWidth: round4(mean(widths)),
  }
}

export function summarizePredictions (predictions) {
  const scored = scoredCandidates(predictions.filter((row) => finite(row.predictions?.v3)))
  return Object.fromEntries(candidateKeys.map((candidate) => [candidate, metrics(scored.filter((row) => row.candidate === candidate))]))
}

export function clusterBootstrapMeanLowerBound (differences, clusters, { replicates = 2000, seed = 0x76f329 } = {}) {
  const groups = new Map()
  for (const [index, difference] of differences.entries()) {
    if (!finite(difference)) continue
    const key = String(clusters[index])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(Number(difference))
  }
  const values = [...groups.values()]
  if (values.length < 2) return { mean: round4(mean(differences.filter(finite))), lower95: null, upper95: null, clusters: values.length, replicates: 0 }
  let state = seed >>> 0
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  const samples = []
  for (let iteration = 0; iteration < replicates; iteration += 1) {
    const sampled = []
    for (let index = 0; index < values.length; index += 1) sampled.push(...values[Math.floor(random() * values.length)])
    samples.push(mean(sampled))
  }
  return {
    mean: round4(mean(differences.filter(finite))),
    lower95: round4(quantile(samples, 0.05)),
    upper95: round4(quantile(samples, 0.95)),
    clusters: values.length,
    replicates,
    seed,
  }
}

export function validateV4ResearchRiskBudget (budget) {
  const issues = []
  if (!budget || typeof budget !== 'object') return ['V4_RESEARCH_RISK_BUDGET_MISSING']
  if (budget.protocolHash !== v4ResearchProtocolHash()) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (!Number.isInteger(Number(budget.minimumPaired)) || Number(budget.minimumPaired) < 2) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  for (const key of ['economicMargin', 'maximumP90Regression', 'intervalNonInferiorityMargin', 'coverageTolerance', 'maximumRefusalRate', 'minimumSubgroupSize', 'maximumSubgroupRegression']) {
    if (!finite(budget[key])) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  }
  const safety = V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin
  for (const key of ['minimumResolvedSignals', 'maximumUnresolvedShare', 'economicMargin', 'oneSidedConfidence', 'maximumMissedOpportunityRegression', 'maximumSubgroupOverturnRegression', 'bootstrapReplicates', 'bootstrapSeed']) {
    if (!finite(budget.safetyMargin?.[key])) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  }
  if (finite(budget.safetyMargin?.maximumUnresolvedShare) && !(Number(budget.safetyMargin.maximumUnresolvedShare) >= 0 && Number(budget.safetyMargin.maximumUnresolvedShare) <= 1)) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (finite(budget.safetyMargin?.economicMargin) && !(Number(budget.safetyMargin.economicMargin) > 0)) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (finite(budget.safetyMargin?.oneSidedConfidence) && !(Number(budget.safetyMargin.oneSidedConfidence) > 0.5 && Number(budget.safetyMargin.oneSidedConfidence) < 1)) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (Number.isInteger(Number(budget.safetyMargin?.minimumResolvedSignals)) && Number(budget.safetyMargin.minimumResolvedSignals) < 2) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (finite(budget.economicMargin) && !(Number(budget.economicMargin) > 0)) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (finite(budget.coverageTolerance) && !(Number(budget.coverageTolerance) > 0)) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (finite(budget.maximumRefusalRate) && !(Number(budget.maximumRefusalRate) >= 0 && Number(budget.maximumRefusalRate) <= 1)) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (finite(budget.minimumSubgroupSize) && Number(budget.minimumSubgroupSize) < 2) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  const predeclared = {
    minimumPaired: V4_RESEARCH_PROTOCOL.gates.risk.minimumPaired,
    economicMargin: V4_RESEARCH_PROTOCOL.gates.primary.economicMargin,
    maximumP90Regression: V4_RESEARCH_PROTOCOL.gates.point.maximumP90Regression,
    intervalNonInferiorityMargin: V4_RESEARCH_PROTOCOL.gates.interval.nonInferiorityMargin,
    coverageTolerance: V4_RESEARCH_PROTOCOL.gates.interval.coverageTolerance,
    maximumRefusalRate: V4_RESEARCH_PROTOCOL.gates.risk.maximumRefusalRate,
    minimumSubgroupSize: V4_RESEARCH_PROTOCOL.gates.risk.minimumSubgroupSize,
    maximumSubgroupRegression: V4_RESEARCH_PROTOCOL.gates.risk.maximumSubgroupRegression,
  }
  for (const [key, expected] of Object.entries(predeclared)) {
    if (!finite(budget[key]) || Number(budget[key]) !== expected) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  }
  for (const [key, expected] of Object.entries(safety)) {
    const actual = budget.safetyMargin?.[key]
    const mismatch = typeof expected === 'string' ? actual !== expected : !finite(actual) || Number(actual) !== expected
    if (mismatch) issues.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  }
  const engineering = budget.engineering ?? {}
  if (!['deterministicReplay', 'registeredReasonCodesOnly', 'zeroCriticalFindings', 'engineeringVerified', 'rollbackDrill'].every((key) => engineering[key] === true)) {
    issues.push('V4_RESEARCH_ENGINEERING_GATE_FAILED')
  }
  // F03: independentReviewPassed is tracked but NOT a blocker for
  // eligibleForIndependentReview. It blocks productionApproved separately.
  // The old independentApproval conflated self-acceptance with independent review.
  const holdout = budget.finalHoldout
  if (!holdout || holdout.sealed !== true || typeof holdout.source !== 'string' || !holdout.source.trim()
    || !SHA256.test(holdout.universeHash ?? '') || !SHA256.test(holdout.panelSha256 ?? '')) {
    issues.push('V4_RESEARCH_HOLDOUT_NOT_SCORED')
  }
  return [...new Set(issues)]
}

export function evaluateV4ResearchPromotion ({ predictions, dataContract, riskBudget, holdoutSealed, holdoutScored, universeCount, refusedCount, protocol = V4_RESEARCH_PROTOCOL }) {
  const blockers = [...v4ResearchPromotionBlockers(protocol)]
  const underpowered = []
  const checks = {}
  if (!dataContract.valid) blockers.push(...(dataContract.reasons.length ? dataContract.reasons : ['V4_RESEARCH_PIT_UNIVERSE_MISSING']))
  if (!holdoutSealed || !holdoutScored) blockers.push('V4_RESEARCH_HOLDOUT_NOT_SCORED')
  const budgetIssues = validateV4ResearchRiskBudget(riskBudget)
  blockers.push(...budgetIssues)
  if (budgetIssues.some((code) => code !== 'V4_RESEARCH_ENGINEERING_GATE_FAILED')) return { promoted: false, eligibleForIndependentReview: false, blockers: [...new Set(blockers)].sort(), underpowered, checks }
  const candidate = V4_RESEARCH_PROTOCOL.evaluationCandidate
  const scored = scoredCandidates(predictions)
  const candidateRows = scored.filter((row) => row.candidate === candidate)
  const v3Rows = scored.filter((row) => row.candidate === 'v3')
  const v3ByIssuerYear = new Map(v3Rows.map((row) => [`${row.issuer}:${row.decisionYear}`, row]))
  const paired = candidateRows.map((row) => ({ candidate: row, v3: v3ByIssuerYear.get(`${row.issuer}:${row.decisionYear}`) })).filter((row) => row.v3)
  checks.paired = paired.length
  checks.minimumPaired = riskBudget.minimumPaired
  if (paired.length < riskBudget.minimumPaired) blockers.push('V4_RESEARCH_SAMPLE_INSUFFICIENT')
  const candidateMetrics = metrics(paired.map((row) => row.candidate))
  const v3Metrics = metrics(paired.map((row) => row.v3))
  checks.primaryImprovement = round4(v3Metrics.smape - candidateMetrics.smape)
  checks.economicMargin = riskBudget.economicMargin
  if (!(checks.primaryImprovement > riskBudget.economicMargin)) blockers.push('V4_RESEARCH_PRIMARY_MARGIN_NOT_MET')
  const bootstrap = clusterBootstrapMeanLowerBound(
    paired.map((row) => row.v3.smape - row.candidate.smape),
    paired.map((row) => `${row.candidate.issuer}:${row.candidate.entryYear}`),
  )
  checks.bootstrap = bootstrap
  if (!(bootstrap.lower95 > 0)) blockers.push('V4_RESEARCH_CONFIDENCE_INCLUDES_ZERO')
  checks.tailRegression = round4(candidateMetrics.p90Smape - v3Metrics.p90Smape)
  checks.maximumP90Regression = riskBudget.maximumP90Regression
  if (!(checks.tailRegression <= riskBudget.maximumP90Regression)) blockers.push('V4_RESEARCH_TAIL_REGRESSION')
  checks.intervalRegression = finite(candidateMetrics.medianIntervalScore) && finite(v3Metrics.medianIntervalScore) && finite(candidateMetrics.p90IntervalScore) && finite(v3Metrics.p90IntervalScore)
    ? round4(Math.max(candidateMetrics.medianIntervalScore - v3Metrics.medianIntervalScore, candidateMetrics.p90IntervalScore - v3Metrics.p90IntervalScore))
    : null
  checks.intervalNonInferiorityMargin = riskBudget.intervalNonInferiorityMargin
  if (candidateMetrics.intervalScored !== candidateMetrics.paired || v3Metrics.intervalScored !== v3Metrics.paired || !finite(checks.intervalRegression) || checks.intervalRegression > riskBudget.intervalNonInferiorityMargin) blockers.push('V4_RESEARCH_INTERVAL_REGRESSION')
  checks.coverageDeviation = finite(candidateMetrics.coverage) ? round4(Math.abs(candidateMetrics.coverage - 0.8)) : null
  checks.coverageTolerance = riskBudget.coverageTolerance
  if (!finite(checks.coverageDeviation) || checks.coverageDeviation > riskBudget.coverageTolerance) blockers.push('V4_RESEARCH_INTERVAL_REGRESSION')
  checks.refusalRate = round4(refusedCount / universeCount)
  checks.maximumRefusalRate = riskBudget.maximumRefusalRate
  if (!finite(checks.refusalRate) || checks.refusalRate > riskBudget.maximumRefusalRate) blockers.push('V4_RESEARCH_REFUSAL_BUDGET_EXCEEDED')
  const industries = [...new Set(paired.map((row) => row.candidate.industry))]
  const subgroupRegression = industries.map((industry) => {
    const group = paired.filter((row) => row.candidate.industry === industry)
    return {
      industry,
      paired: group.length,
      regression: round4(metrics(group.map((row) => row.candidate)).smape - metrics(group.map((row) => row.v3)).smape),
    }
  }).filter((row) => row.paired >= riskBudget.minimumSubgroupSize)
  checks.subgroups = subgroupRegression
  if (subgroupRegression.some((row) => row.regression > riskBudget.maximumSubgroupRegression)) blockers.push('V4_RESEARCH_SUBGROUP_REGRESSION')
  checks.candidate = candidateMetrics
  checks.v3 = v3Metrics
  const uniqueBlockers = [...new Set(blockers)].sort()
  const eligibleForIndependentReview = uniqueBlockers.length === 0
  // F03: productionApproved requires both eligibility and independent review.
  // Self-acceptance (engineeringVerified) alone does not produce production approval.
  const independentReviewPassed = riskBudget.engineering?.independentReviewPassed === true
  return { promoted: false, eligibleForIndependentReview, productionApproved: eligibleForIndependentReview && independentReviewPassed, blockers: uniqueBlockers, underpowered, checks }
}

function contractSummary (contract) {
  const issueCounts = {}
  for (const row of contract.issues) issueCounts[row.code] = (issueCounts[row.code] ?? 0) + 1
  return {
    valid: contract.valid,
    reasons: contract.reasons,
    companies: contract.companies,
    asOf: contract.asOf,
    universeHash: contract.universeHash,
    issueCounts,
    issues: contract.issues.slice(0, 20),
  }
}

export function validateV4ResearchArtifact (report) {
  const issues = []
  if (report?.schemaVersion !== V4_RESEARCH_ARTIFACT_SCHEMA_VERSION) issues.push('V4_RESEARCH_INPUT_MISSING')
  if (report?.policyVersion !== V4_RESEARCH_POLICY.version || report?.protocolVersion !== V4_RESEARCH_PROTOCOL.version) issues.push('V4_RESEARCH_INPUT_MISSING')
  if (report?.protocolHash !== v4ResearchProtocolHash()) issues.push('V4_RESEARCH_DATA_LINEAGE_MISSING')
  if (report?.officialBaseline !== 'v3' || report?.promoted !== false) issues.push('V4_RESEARCH_ENGINEERING_GATE_FAILED')
  if (report?.release?.stage !== 'research' || report.release.promoted !== false || report.release.preview?.enabled !== false || report.release.canary?.enabled !== false || report.release.rollback?.target !== 'v3') {
    issues.push('V4_RESEARCH_ENGINEERING_GATE_FAILED')
  }
  if (!['blocked', 'eligible-for-independent-review'].includes(report?.status)) issues.push('V4_RESEARCH_INPUT_MISSING')
  if (report?.status === 'eligible-for-independent-review' && (!report.finalHoldout?.sealed || !report.finalHoldout?.scored
    || report.finalHoldout?.tenYearSafetyMargin?.passed !== true
    || report.finalHoldout?.tenYearSafetyMargin?.panelSha256 !== report.finalHoldout?.actualPanelSha256
    || !SHA256.test(report.finalHoldout?.actualPanelSha256 ?? '') || report.promotion?.blockers?.length)) {
    issues.push('V4_RESEARCH_HOLDOUT_NOT_SCORED')
  }
  const codes = [...(report?.dataContract?.reasons ?? []), ...(report?.promotion?.blockers ?? [])]
  if (codes.some((code) => !V4_RESEARCH_REASON_CODES.includes(code))) issues.push('V4_RESEARCH_ENGINEERING_GATE_FAILED')
  return { valid: issues.length === 0, issues: [...new Set(issues)] }
}

export function buildV4ResearchValidation (panel, { riskBudget = null, holdoutPanel = null, scoreTenYearHoldout = null } = {}) {
  const contract = validateV4ResearchPanel(panel)
  const base = {
    schemaVersion: V4_RESEARCH_ARTIFACT_SCHEMA_VERSION,
    kind: 'v4-research-purged-walk-forward-validation',
    policyVersion: V4_RESEARCH_POLICY.version,
    protocolVersion: V4_RESEARCH_PROTOCOL.version,
    protocolHash: v4ResearchProtocolHash(),
    releaseCandidatePolicySha256: POLICY_V4_HASH,
    officialBaseline: V4_RESEARCH_PROTOCOL.officialBaseline,
    release: V4_RESEARCH_PROTOCOL.release,
    promoted: false,
    dataContract: contractSummary(contract),
  }
  if (!contract.valid) {
    return {
      ...base,
      status: 'blocked',
      promotion: { promoted: false, eligibleForIndependentReview: false, blockers: contract.reasons, underpowered: [], checks: {} },
      summary: null,
      rows: [],
    }
  }
  const training = buildV4ResearchTrainingRows(panel)
  const development = training.rows.filter((row) => row.split !== 'holdout')
  const holdoutContract = holdoutPanel ? validateV4ResearchPanel(holdoutPanel) : null
  const holdoutPanelHash = holdoutPanel ? canonicalV4ResearchPanelHash(holdoutPanel) : null
  const holdoutEvidence = riskBudget?.finalHoldout
  const holdoutSealCandidate = Boolean(
    holdoutContract?.valid
    && holdoutEvidence?.sealed === true
    && holdoutEvidence.source === holdoutPanel?.source
    && holdoutEvidence.universeHash === (holdoutPanel?.universe?.selectionUniverseHash ?? holdoutPanel?.universeHash)
    && holdoutEvidence.panelSha256 === holdoutPanelHash
    && holdoutPanel?.universeHash !== panel.universeHash
    && datePart(holdoutPanel?.asOf) > datePart(panel.asOf)
  )
  const holdoutTraining = holdoutSealCandidate ? buildV4ResearchTrainingRows(holdoutPanel) : { rows: [], skipped: [], coverage: null }
  const holdoutRows = holdoutTraining.rows
  const independence = holdoutIndependence(development, holdoutRows, panel.companies, holdoutPanel?.companies ?? [])
  const fixedHoldout = (holdoutPanel?.companies ?? []).some((company) => company.split === 'final-holdout')
  const safetyMarginFeasibility = holdoutSealCandidate ? summarizeV4SafetyMarginFeasibility(holdoutPanel) : null
  const holdoutSealed = Boolean(
    holdoutSealCandidate
    && holdoutRows.length
    && independence.independent
    && (!fixedHoldout || safetyMarginFeasibility?.meetsMinimum)
  )
  const walk = walkForward(development)
  const holdout = holdoutSealed ? scoreHoldout(development, holdoutRows) : []
  const oneYearScored = holdout.length > 0
  const tenYearSafetyMargin = fixedHoldout && holdoutSealed && scoreTenYearHoldout
    ? scoreTenYearHoldout(holdoutPanel, development, riskBudget)
    : null
  const holdoutScored = oneYearScored && Boolean(tenYearSafetyMargin)
  const predictions = holdoutSealed ? holdout : walk.predictions
  const universeCount = holdoutSealed ? holdoutPanel.companies.length : panel.companies.length
  const promotionPanel = holdoutSealed ? holdoutPanel : panel
  const latestV3Forecasts = promotionPanel.companies.map((company) => company.v3Forecasts?.find((row) => row.decisionAt === company.decisionAt) ?? company.v3Forecasts?.at(-1) ?? null)
  const refusedCount = latestV3Forecasts.filter((row) => row?.status !== 'ok').length
  const promotion = evaluateV4ResearchPromotion({
    predictions,
    dataContract: contract,
    riskBudget,
    holdoutSealed,
    holdoutScored,
    universeCount,
    refusedCount,
  })
  if (tenYearSafetyMargin) tenYearSafetyMargin.blocking = !tenYearSafetyMargin.passed
  if (tenYearSafetyMargin?.blocking) {
    promotion.blockers.push('V4_RESEARCH_PRIMARY_MARGIN_NOT_MET')
    if (tenYearSafetyMargin.power?.powered === false) {
      promotion.blockers.push('V4_RESEARCH_SAMPLE_INSUFFICIENT')
      promotion.underpowered.push('V4_RESEARCH_SECONDARY_MARGIN_UNDERPOWERED')
    }
  }
  if (fixedHoldout && holdoutSealCandidate && !safetyMarginFeasibility?.meetsMinimum) promotion.blockers.push('V4_RESEARCH_SAMPLE_INSUFFICIENT')
  promotion.blockers = [...new Set(promotion.blockers)].sort()
  promotion.eligibleForIndependentReview = promotion.blockers.length === 0
  return {
    ...base,
    status: promotion.blockers.length ? 'blocked' : 'eligible-for-independent-review',
    riskBudget: riskBudget ?? null,
    finalHoldout: {
      sealed: holdoutSealed,
      scored: holdoutScored,
      oneYearScored,
      tenYearSafetyMargin,
      rows: holdoutRows.length,
      source: holdoutEvidence?.source ?? null,
      expectedUniverseHash: holdoutEvidence?.universeHash ?? null,
      actualUniverseHash: holdoutPanel?.universe?.selectionUniverseHash ?? holdoutPanel?.universeHash ?? null,
      canonicalPanelUniverseHash: holdoutPanel?.universeHash ?? null,
      expectedPanelSha256: holdoutEvidence?.panelSha256 ?? null,
      actualPanelSha256: holdoutPanelHash,
      safetyMarginFeasibility,
      independence,
    },
    development: { rows: development.length, skipped: training.skipped, coverage: training.coverage, folds: walk.folds },
    holdoutDiagnostics: { rows: holdoutRows.length, skipped: holdoutTraining.skipped, coverage: holdoutTraining.coverage },
    summary: summarizePredictions(predictions),
    promotionCoverage: {
      basis: 'latest-v3-forecast-per-company',
      universeCount,
      refusedCount,
      refusalRate: round4(refusedCount / universeCount),
      quoteMissingCount: latestV3Forecasts.filter((row) => !row?.quote).length,
      publishedCount: latestV3Forecasts.filter((row) => row?.status === 'ok').length,
    },
    promotion,
    predictions,
    note: '开发面板只用于方法研究；未封存独立 holdout、未提供风险预算或 PIT 数据契约失败时，晋级门禁失败关闭。即使方法门禁通过，也不自动改变官方 v3 或 v4 shadow 状态。',
  }
}
