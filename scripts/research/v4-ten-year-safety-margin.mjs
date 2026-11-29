import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { POLICY_V1, POLICY_V1_HASH, policyDiscountRate } from '../../src/lib/policy.js'
import { presentValue, residualIncomeValue } from '../../src/lib/dcf.js'
import { annualBaseEvidence, annualEvidence } from '../../src/lib/valuationV4Research.js'
import { V4_RESEARCH_PROTOCOL, v4ResearchProtocolHash } from './v4-research-protocol.mjs'
import { buildV4ResearchTrainingRows, fittedWeights } from './v4-research-validation-lib.mjs'
import { validateV4ResearchPanel } from './v4-research-data-contract.mjs'

const DAY = 86400000
const models = Object.freeze(['v3', 'v3NormalizedEarnings', 'zeroGrowthCash', 'symmetricBlend'])
const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
const date = (value) => typeof value === 'string' ? value.slice(0, 10) : null
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date(value)) && Number.isFinite(Date.parse(value))
const days = (later, earlier) => (Date.parse(`${date(later)}T00:00:00Z`) - Date.parse(`${date(earlier)}T00:00:00Z`)) / DAY
const round4 = (value) => finite(value) ? Math.round(Number(value) * 10000) / 10000 : null
const ratio = (numerator, denominator) => finite(numerator) && finite(denominator) && denominator !== 0 ? numerator / denominator : null
const supersededArtifactPath = 'scripts/research/v4-ten-year-safety-margin-development-raw-cash-invalid.json'

function quantile (values, probability) {
  const rows = values.filter(finite).sort((left, right) => left - right)
  if (!rows.length) return null
  const position = (rows.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return rows[lower] + (rows[upper] - rows[lower]) * (position - lower)
}

function resolvedAttribution (company) {
  return company?.corporateActionAttribution?.status === 'resolved'
    || company?.corporateActionAttribution?.issuer?.attributionStatus === 'resolved'
}

export function valueTenYearCash (annualCash, timing, discountPct) {
  if (!annualCash.every(finite) || !finite(discountPct) || !(discountPct > 0)) return null
  const rate = discountPct / 100
  const explicitOperatingValue = annualCash.reduce((sum, cash, index) => sum + cash / (1 + rate) ** timing[index], 0)
  const continuationValue = Math.max(annualCash.at(-1), 0) / rate / (1 + rate) ** timing.at(-1)
  return { explicitOperatingValue: round4(explicitOperatingValue), continuationValue: round4(continuationValue), totalOperatingValue: round4(explicitOperatingValue + continuationValue) }
}

export function classifyTenYearCash (price, values) {
  if (!finite(price) || !(price > 0) || !values) return 'insufficient-evidence'
  if (price <= values.explicitOperatingValue) return 'supported'
  if (price > values.totalOperatingValue) return 'overturned'
  return 'continuation-dependent'
}

export function valueWithV3Kernel (base, kernel) {
  if (!finite(base) || !(Number(base) > 0) || !finite(kernel?.growthPct)
    || !finite(kernel?.discountRatePct) || !(Number(kernel.discountRatePct) >= 0)
    || !finite(kernel?.terminalGrowthRatePct) || !finite(kernel?.years)
    || !finite(kernel?.yearsOfTerminalGrowth)) return null
  if (kernel.model === POLICY_V1.model.financialInstitution) {
    if (!finite(kernel.tangibleBook) || !(Number(kernel.tangibleBook) > 0)) return null
    return residualIncomeValue(
      Number(kernel.tangibleBook), Number(base), Number(kernel.discountRatePct),
      Number(kernel.growthPct), Number(kernel.terminalGrowthRatePct), Number(kernel.years),
    )?.fairValue ?? null
  }
  if (kernel.model === POLICY_V1.model.nonFinancial) {
    const result = presentValue(
      Number(kernel.tangibleBook) || 0, Number(kernel.years), Number(kernel.discountRatePct),
      Number(kernel.growthPct), Number(base), Number(kernel.terminalGrowthRatePct),
      Number(kernel.yearsOfTerminalGrowth), false,
    )
    return Number.isFinite(result.fairValue) && result.fairValue > 0 ? result.fairValue : null
  }
  return null
}

export function buildTenYearOutcome (company, outcomes, discountPct) {
  const reasons = []
  const decisionAt = date(company.decisionAt ?? company.entryAt)
  const entryAt = date(company.entryAt) ?? null
  if (!validDate(entryAt)) reasons.push('V4_RESEARCH_INPUT_MISSING')
  const ordered = [...(outcomes ?? [])]
    .filter((row) => validDate(row.periodStart) && validDate(row.periodEnd) && validDate(entryAt) && date(row.periodEnd) > entryAt)
    .sort((left, right) => date(left.periodEnd).localeCompare(date(right.periodEnd)))
    .slice(0, 10)
  if (company.status !== 'eligible') reasons.push('V4_RESEARCH_INPUT_MISSING')
  if (!finite(company.entryShares) || !(company.entryShares > 0)) reasons.push('V4_RESEARCH_DATA_LINEAGE_MISSING')
  if (!resolvedAttribution(company)) reasons.push('V4_RESEARCH_DATA_LINEAGE_MISSING')
  if (!finite(discountPct) || !(discountPct > 0)) reasons.push('V4_RESEARCH_INPUT_MISSING')
  if (ordered.length !== 10) reasons.push('V4_RESEARCH_INPUT_MISSING')
  for (const [index, row] of ordered.entries()) {
    if (!finite(row.ocf) || !finite(row.capex) || !(row.capex >= 0) || !validDate(row.availableAt) || !validDate(entryAt) || date(row.availableAt) <= entryAt || date(row.availableAt) < date(row.periodEnd)) {
      reasons.push('V4_RESEARCH_DATA_LINEAGE_MISSING')
    }
    if (index > 0) {
      const gap = days(row.periodStart, ordered[index - 1].periodEnd) - 1
      if (!(gap >= 0 && gap <= 7)) reasons.push('V4_RESEARCH_NON_CONSECUTIVE_HISTORY')
    }
  }
  const uniqueReasons = [...new Set(reasons)]
  if (uniqueReasons.length) return { status: 'unresolved', reasons: uniqueReasons, decisionAt, entryAt, classification: 'insufficient-evidence', outcomeYears: ordered.length, annualRows: [], values: null }
  const annualRows = ordered.map((row) => {
    const postStart = date(row.periodStart) > entryAt ? date(row.periodStart) : new Date(Date.parse(`${entryAt}T00:00:00Z`) + DAY).toISOString().slice(0, 10)
    const totalDays = days(row.periodEnd, row.periodStart) + 1
    const postDays = Math.max(0, days(row.periodEnd, postStart) + 1)
    const fraction = postDays / totalDays
    const attributableCash = (Number(row.ocf) - Number(row.capex)) * fraction
    return {
      fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, source: row.source,
      postStart, totalDays, postDays, fraction: round4(fraction), ocf: row.ocf, capex: row.capex,
      attributableCash: round4(attributableCash), cashPerEntryShare: round4(attributableCash / Number(company.entryShares)),
      years: round4(days(row.periodEnd, entryAt) / 365.25),
    }
  })
  const values = valueTenYearCash(annualRows.map((row) => row.cashPerEntryShare), annualRows.map((row) => row.years), discountPct)
  return { status: 'resolved', reasons: [], decisionAt, entryAt, classification: 'insufficient-evidence', outcomeYears: 10, annualRows, values, discountRatePct: discountPct }
}

function bootstrap (rows, statistic, options = {}) {
  const groups = new Map()
  for (const row of rows) {
    if (!groups.has(row.issuer)) groups.set(row.issuer, [])
    groups.get(row.issuer).push(row)
  }
  const values = [...groups.values()]
  if (values.length < 2) return { estimate: round4(statistic(rows)), lower95: null, upper95: null, clusters: values.length, replicates: 0, validReplicates: 0 }
  const replicates = options.replicates ?? V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin.bootstrapReplicates
  let state = (options.seed ?? V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin.bootstrapSeed) >>> 0
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  const samples = []
  for (let iteration = 0; iteration < replicates; iteration += 1) {
    const sampled = Array.from({ length: values.length }, () => values[Math.floor(random() * values.length)]).flat()
    const value = statistic(sampled)
    if (finite(value)) samples.push(value)
  }
  return { estimate: round4(statistic(rows)), lower95: samples.length === replicates ? round4(quantile(samples, 0.05)) : null, upper95: samples.length === replicates ? round4(quantile(samples, 0.95)) : null, clusters: values.length, replicates, validReplicates: samples.length }
}

function modelMetrics (rows, model, bootstrapOptions = {}) {
  const selected = rows.filter((row) => row.model === model)
  const output = selected.filter((row) => row.outputStatus === 'ok')
  const comparable = selected.filter((row) => row.outputStatus === 'ok' && row.quoteComparable)
  const outcomeResolved = selected.filter((row) => row.outcome?.status === 'resolved')
  const resolved = comparable.filter((row) => row.classification !== 'insufficient-evidence')
  const allSignals = selected.filter((row) => row.signal)
  const signals = resolved.filter((row) => row.signal)
  const unresolvedSignals = allSignals.filter((row) => row.classification === 'insufficient-evidence')
  const nonSignals = resolved.filter((row) => !row.signal)
  const counts = Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((key) => [key, selected.filter((row) => row.classification === key).length]))
  if (allSignals.length !== signals.length + unresolvedSignals.length) throw Error(`Signal count does not reconcile for ${model}`)
  const coverageReconciles = selected.length === output.length + selected.filter((row) => row.outputStatus === 'refused').length
    && comparable.length <= output.length && outcomeResolved.length <= selected.length
  if (!coverageReconciles) throw Error(`Coverage does not reconcile for ${model}`)
  return {
    universe: selected.length,
    coverageReconciles,
    outputCount: output.length,
    outputRate: round4(ratio(output.length, selected.length)),
    comparisonCount: comparable.length,
    comparisonRate: round4(ratio(comparable.length, selected.length)),
    outcomeResolvedCount: outcomeResolved.length,
    outcomeResolutionRate: round4(ratio(outcomeResolved.length, selected.length)),
    refusalCount: selected.filter((row) => row.outputStatus === 'refused').length,
    refusalRate: round4(ratio(selected.filter((row) => row.outputStatus === 'refused').length, selected.length)),
    quotePresentCount: selected.filter((row) => finite(row.price) && Number(row.price) > 0).length,
    quoteMissingCount: selected.filter((row) => !finite(row.price) || !(Number(row.price) > 0)).length,
    resolvedCount: resolved.length,
    unresolvedCount: output.filter((row) => row.outcome?.status !== 'resolved').length,
    unresolvedShare: round4(ratio(unresolvedSignals.length, allSignals.length)),
    unresolvedShareDefinition: 'unresolvedSignals / signalCount; missing quotes and refusals remain in separate coverage accounting',
    signalCount: allSignals.length,
    resolvedSignals: signals.length,
    unresolvedSignals: unresolvedSignals.length,
    signalCountReconciles: true,
    classificationCounts: counts,
    primaryRate: round4(ratio(signals.filter((row) => row.classification === 'overturned').length, signals.length)),
    missedOpportunityCount: nonSignals.filter((row) => row.classification === 'supported').length,
    missedOpportunityRate: round4(ratio(nonSignals.filter((row) => row.classification === 'supported').length, nonSignals.length)),
    signalInterval: bootstrap(signals, (sample) => ratio(sample.filter((row) => row.classification === 'overturned').length, sample.length), bootstrapOptions),
    missedOpportunityInterval: bootstrap(nonSignals, (sample) => ratio(sample.filter((row) => row.classification === 'supported').length, sample.length), bootstrapOptions),
  }
}

function scoreSafetyMargin (panel, training, { validateContract = true, diagnostic = false } = {}) {
  if (!['development', ...(diagnostic ? ['diagnostic'] : [])].includes(panel?.split)) throw Error('Ten-year safety-margin scoring is development-only, or diagnostic-only when explicitly selected; final holdout remains sealed')
  const contract = validateContract ? validateV4ResearchPanel(panel) : null
  if (contract && !contract.valid) throw Error(`Ten-year safety-margin panel contract failed: ${JSON.stringify(contract.issues)}`)
  const rows = training ?? buildV4ResearchTrainingRows(panel).rows
  const evidence = []
  const replayMismatches = []
  let replayComparableCount = 0
  for (const company of panel.companies) {
    const effectiveDecision = date(company.decisionAt ?? panel.asOf)
    const forecast = (company.v3Forecasts ?? []).find((candidate) => candidate.decisionAt === effectiveDecision) ?? null
    const effectiveEntryAt = date(forecast?.entryAt ?? forecast?.quote?.asOf) ?? null
    const outcomeCompany = { ...company, decisionAt: effectiveDecision, entryAt: effectiveEntryAt }
    const price = forecast?.quote?.price ?? null
    const discountPct = finite(forecast?.rate?.yieldPct) ? policyDiscountRate(forecast.rate.yieldPct) : null
    const outcome = buildTenYearOutcome(outcomeCompany, company.observations, discountPct)
    if (finite(price) && outcome.values) outcome.classification = classifyTenYearCash(price, outcome.values)
    const epsByFy = new Map((company.epsSeries ?? []).map((row) => [Number(row.fy), row]))
    const revenueByFy = new Map((company.revenueChecks ?? []).map((row) => [Number(row.fy), row]))
    const bases = [...(company.baseYears ?? [])].sort((left, right) => Number(left.fy) - Number(right.fy)).slice(-3)
    const annual = bases.map((base) => {
      const shares = Number(base.shares)
      const eps = epsByFy.get(Number(base.fy))?.val
      const revenue = revenueByFy.get(Number(base.fy))?.revenue
      return {
        date: base.periodEnd,
        eps_without_nri: finite(eps) ? Number(eps) : null,
        free_cash_flow_per_share: finite(base.ocf) && finite(base.capex) && shares > 0 ? (Number(base.ocf) - Number(base.capex)) / shares : null,
        revenue_per_share: finite(revenue) && shares > 0 ? Number(revenue) / shares : null,
        capex_per_share: finite(base.capex) && shares > 0 ? Number(base.capex) / shares : null,
        depreciation_per_share: finite(base.depreciation) && shares > 0 ? Number(base.depreciation) / shares : null,
        sbc_per_share: finite(base.sbc) && shares > 0 ? Number(base.sbc) / shares : null,
      }
    })
    const entryEvidence = annualEvidence(annual)
    const earningsEvidence = annualBaseEvidence(annual, 'earnings')
    const cashEvidence = annualBaseEvidence(annual, 'cash')
    const trainingYear = Number(effectiveDecision.slice(0, 4))
    const eligibleTraining = rows.filter((candidate) => candidate.split === 'development' && Number(candidate.decisionYear) <= trainingYear - V4_RESEARCH_PROTOCOL.split.purgeYears - V4_RESEARCH_PROTOCOL.split.embargoYears)
    const weights = eligibleTraining.length >= 15 ? fittedWeights(eligibleTraining) : fittedWeights([])
    const cashWeight = weights.cash.cashWeight
    const cashBase = cashEvidence.base
    const earningsBase = earningsEvidence.base
    const replayValue = forecast?.status === 'ok' && forecast.kernel ? valueWithV3Kernel(forecast.kernel.base, forecast.kernel) : null
    const replayPolicyConsistent = forecast?.policyVersion === 'v3' && forecast.policySha256 === POLICY_V1_HASH
    const replayValueConsistent = finite(replayValue) && Number(replayValue) > 0 && Math.abs(Number(replayValue) - Number(forecast.value)) <= 0.011
    const replayComparable = forecast?.status === 'ok' && replayPolicyConsistent && replayValueConsistent
      && finite(price) && Number(price) > 0 && finite(discountPct) && discountPct > 0
      && forecast.marginAssessable === true && finite(forecast.marginOfSafety)
    if (forecast?.status === 'ok' && (!replayPolicyConsistent || !replayValueConsistent)) replayMismatches.push({ issuer: String(company.cik), ticker: company.ticker, decisionAt: effectiveDecision })
    if (replayComparable) replayComparableCount += 1
    const modelBases = {
      v3: replayValueConsistent ? replayValue : null,
      v3NormalizedEarnings: finite(earningsBase) ? Number(earningsBase) : null,
      zeroGrowthCash: finite(cashBase) ? Number(cashBase) : null,
      symmetricBlend: finite(earningsBase) && finite(cashBase) ? (1 - cashWeight) * Number(earningsBase) + cashWeight * Number(cashBase) : null,
    }
    evidence.push({ issuer: String(company.cik), cik: company.cik, ticker: company.ticker, industry: company.industry, decisionAt: effectiveDecision, entryAt: effectiveEntryAt,
      entryYear: company.entryYear, companyStatus: company.status, price, discountRatePct: discountPct, treasuryYieldPct: forecast?.rate?.yieldPct ?? null,
      quote: forecast?.quote ?? null, v3Status: forecast?.status ?? null, v3Reasons: forecast?.reasons ?? [], v3Warnings: forecast?.warnings ?? [],
      cashWeight, weightStatus: weights.cash.status, weightObservations: weights.cash.observations,
      entryEvidence: { status: entryEvidence.status, reasons: entryEvidence.reasons, earningsBase, cashBase, earningsStatus: earningsEvidence.status, cashStatus: cashEvidence.status }, outcome })
    for (const model of models) {
      const base = modelBases[model]
      const refusalReasons = []
      if (!finite(base)) refusalReasons.push('V4_RESEARCH_INPUT_MISSING')
      if (model !== 'v3' && (!finite(discountPct) || !(discountPct > 0))) refusalReasons.push('V4_RESEARCH_INPUT_MISSING')
      const kernelValue = model === 'v3NormalizedEarnings' && finite(base) ? valueWithV3Kernel(base, forecast?.kernel) : null
      const values = !['v3', 'v3NormalizedEarnings'].includes(model) && finite(base) && finite(discountPct) ? valueTenYearCash(Array.from({ length: 10 }, () => base), Array.from({ length: 10 }, (_, index) => index + 1), discountPct) : null
      const fairValue = model === 'v3' ? base : model === 'v3NormalizedEarnings' ? kernelValue : values?.totalOperatingValue ?? null
      if (model !== 'v3' && (!finite(fairValue) || !(fairValue > 0))) refusalReasons.push('V4_RESEARCH_INPUT_MISSING')
      const outputStatus = refusalReasons.length ? 'refused' : 'ok'
      const quoteComparable = outputStatus === 'ok' && finite(price) && Number(price) > 0
      const comparisonStatus = quoteComparable ? 'ok' : 'refused'
      const signalMargin = model === 'v3' && replayComparable ? ratio(fairValue - price, fairValue) : quoteComparable ? ratio(fairValue - price, fairValue) : null
      const signal = quoteComparable && finite(signalMargin) && signalMargin > 0
      const classification = quoteComparable ? outcome.classification : 'insufficient-evidence'
      const replayConsistent = model !== 'v3' ? null : replayComparable ? outputStatus === 'ok'
        && Math.abs(fairValue - Number(forecast.value)) <= 0.011
        && Math.abs(Number(forecast.marginOfSafety) / 100 - signalMargin) <= 0.00011
        && signal === (Number(forecast.marginOfSafety) > 0) : null
      if (model === 'v3' && replayComparable && !replayConsistent) replayMismatches.push({ issuer: String(company.cik), ticker: company.ticker, decisionAt: effectiveDecision })
      evidence.at(-1)[model] = {
        model, base: round4(base), signal, signalMargin: round4(signalMargin),
        marginOfSafetyPct: model === 'v3' && replayComparable ? Number(forecast.marginOfSafety) : finite(signalMargin) ? round4(signalMargin * 100) : null,
        cashProxyDiagnostic: model === 'v3' ? round4(forecast?.cashProxy) : undefined,
        replayConsistent,
        outputStatus, quoteComparable, comparisonStatus, refusalReasons: [...new Set(refusalReasons)], fairValue, modelValue: fairValue,
        classification, signalResolved: signal && classification !== 'insufficient-evidence',
      }
    }
  }
  evidence.sort((left, right) => left.issuer.localeCompare(right.issuer))
  const scored = evidence.flatMap((row) => models.map((model) => ({ ...row, ...row[model], issuer: row.issuer })))
  const bootstrapOptions = diagnostic ? { replicates: 2000, seed: 7795529 } : {}
  const metrics = Object.fromEntries(models.map((model) => [model, modelMetrics(scored, model, bootstrapOptions)]))
  const sectors = [...new Set(evidence.map((row) => row.industry))].sort()
  const sectorMetrics = sectors.map((industry) => ({ industry, companies: evidence.filter((row) => row.industry === industry).length,
    models: Object.fromEntries(models.map((model) => [model, modelMetrics(scored.filter((row) => row.industry === industry), model, bootstrapOptions)])) }))
  const leaveOneSectorOut = sectors.map((industry) => {
    const remaining = scored.filter((row) => row.industry !== industry)
    const summary = Object.fromEntries(models.map((model) => [model, modelMetrics(remaining, model, bootstrapOptions)]))
    return { excludedSector: industry, companies: evidence.filter((row) => row.industry !== industry).length, models: summary,
      primaryRateRegression: Object.fromEntries(models.map((model) => [model, round4(summary[model].primaryRate - metrics[model].primaryRate)])) }
  })
  const pairedIntervals = Object.fromEntries(models.filter((model) => model !== 'v3').map((model) => {
    const byIssuer = new Map(scored.filter((row) => row.model === model && row.outputStatus === 'ok' && row.classification !== 'insufficient-evidence').map((row) => [row.issuer, row]))
    const pairs = evidence.filter((row) => row.v3.outputStatus === 'ok' && row.v3.classification !== 'insufficient-evidence' && byIssuer.has(row.issuer)).map((row) => ({ issuer: row.issuer,
      baseline: row.v3, candidate: byIssuer.get(row.issuer) }))
    const statistic = (sample) => {
      const baselineSignals = sample.filter((row) => row.baseline.signal)
      const candidateSignals = sample.filter((row) => row.candidate.signal)
      const baselineRate = ratio(baselineSignals.filter((row) => row.baseline.classification === 'overturned').length, baselineSignals.length)
      const candidateRate = ratio(candidateSignals.filter((row) => row.candidate.classification === 'overturned').length, candidateSignals.length)
      return finite(baselineRate) && finite(candidateRate) ? baselineRate - candidateRate : null
    }
    return [model, bootstrap(pairs, statistic, bootstrapOptions)]
  }))
  if (replayMismatches.length) throw Error('Scored v3 fair value or signal differs from the official replay')
  const coverageAccounting = {
    universe: evidence.length,
    quotePresent: evidence.filter((row) => finite(row.price) && Number(row.price) > 0).length,
    quoteMissing: evidence.filter((row) => !finite(row.price) || !(Number(row.price) > 0)).length,
    v3Published: evidence.filter((row) => row.v3Status === 'ok').length,
    v3FairValueAvailable: evidence.filter((row) => row.v3?.outputStatus === 'ok' && finite(row.v3.fairValue) && Number(row.v3.fairValue) > 0).length,
    v3QuoteComparable: evidence.filter((row) => row.v3?.quoteComparable === true).length,
    outcomeResolved: evidence.filter((row) => row.outcome?.status === 'resolved').length,
    v3Refused: evidence.filter((row) => row.v3Status !== 'ok').length,
    publishedWithQuote: evidence.filter((row) => row.v3Status === 'ok' && finite(row.price) && Number(row.price) > 0).length,
    publishedWithoutQuote: evidence.filter((row) => row.v3Status === 'ok' && (!finite(row.price) || !(Number(row.price) > 0))).length,
    refusedWithQuote: evidence.filter((row) => row.v3Status !== 'ok' && finite(row.price) && Number(row.price) > 0).length,
    refusedWithoutQuote: evidence.filter((row) => row.v3Status !== 'ok' && (!finite(row.price) || !(Number(row.price) > 0))).length,
  }
  if (coverageAccounting.universe !== coverageAccounting.quotePresent + coverageAccounting.quoteMissing
    || coverageAccounting.universe !== coverageAccounting.v3Published + coverageAccounting.v3Refused
    || coverageAccounting.v3QuoteComparable > coverageAccounting.v3FairValueAvailable) throw Error('Coverage accounting does not reconcile')
  const coverageDefinitions = {
    valuationOutput: 'outputStatus=ok: a positive model fair value is available independently of quote availability',
    quoteComparison: 'quoteComparable=true: a positive valuation output and a positive actual-session quote are both available',
    outcomeResolution: 'outcome.status=resolved: ten consecutive attributable cash periods and required outcome evidence are available',
    rates: 'All coverage rates use the full selected universe as denominator; resolvedCount is the intersection of quote comparison and outcome resolution',
  }
  return {
    schemaVersion: 2, kind: diagnostic ? 'v4-independent-diagnostic-effectiveness-score' : 'v4-ten-year-safety-margin-development-score', protocolVersion: V4_RESEARCH_PROTOCOL.version,
    protocolHash: v4ResearchProtocolHash(), officialBaseline: 'v3', promoted: false, role: diagnostic ? 'independent-diagnostic-not-final-holdout' : 'development-feasibility-not-final-holdout',
    ...(diagnostic ? { statisticalPlan: { unit: 'issuer', bootstrapReplicates: 2000, bootstrapSeed: 7795529, confidence: 'one-sided-95-percent-lower-bound-using-the-5th-percentile' } } : {}),
    supersededArtifact: { file: supersededArtifactPath, sha256: createHash('sha256').update(readFileSync(resolve(supersededArtifactPath))).digest('hex'), status: 'invalid', reason: 'raw annual cash and inconsistent model-specific margins were compared with price instead of discounted fair value' },
    invalidatedBaselineArtifact: { file: 'scripts/research/v4-ten-year-safety-margin-development-cash-proxy-baseline-invalid.json', status: 'invalid', reason: 'v3 cashProxy was substituted for the genuine policyValue replay baseline' },
    panelSha256: createHash('sha256').update(JSON.stringify(panel)).digest('hex'), universe: evidence.length,
    v3Replay: { comparable: replayComparableCount, consistent: replayComparableCount - replayMismatches.length, mismatches: replayMismatches, assertionPassed: true },
    coverageAccounting, coverageDefinitions,
    methodology: V4_RESEARCH_PROTOCOL.metrics.safetyMargin, metrics, sectorMetrics, leaveOneSectorOut, pairedSignalOverturnIntervals: pairedIntervals,
    securities: evidence, rows: scored.map((row) => {
      const flat = { ...row }
      delete flat.outcome
      delete flat.v3
      delete flat.v3NormalizedEarnings
      delete flat.zeroGrowthCash
      delete flat.symmetricBlend
      return { ...flat,
        outcome: { status: row.outcome.status, decisionAt: row.outcome.decisionAt, entryAt: row.outcome.entryAt, classification: row.outcome.classification, outcomeYears: row.outcome.outcomeYears, values: row.outcome.values, annualRows: row.outcome.annualRows, reasons: row.outcome.reasons },
        modelBase: row.base, modelClassification: row.classification }
    }),
  }
}

export function scoreV4TenYearSafetyMargin (panel, training, options = {}) {
  return scoreSafetyMargin(panel, training, { ...options, diagnostic: false })
}

export function diagnosticEffectivenessGates (report) {
  const candidate = report.metrics.symmetricBlend
  const baseline = report.metrics.v3
  const paired = report.pairedSignalOverturnIntervals.symmetricBlend
  const subgroup = report.sectorMetrics.map((row) => ({
    industry: row.industry, candidateResolvedSignals: row.models.symmetricBlend.resolvedSignals,
    primaryRateRegression: Number.isFinite(row.models.symmetricBlend.primaryRate) && Number.isFinite(row.models.v3.primaryRate)
      ? row.models.symmetricBlend.primaryRate - row.models.v3.primaryRate : null,
  }))
  const leaveOneSectorOut = report.leaveOneSectorOut.map((row) => ({
    excludedSector: row.excludedSector, candidateResolvedSignals: row.models.symmetricBlend.resolvedSignals,
    primaryRateRegression: Number.isFinite(row.primaryRateRegression.symmetricBlend) ? row.primaryRateRegression.symmetricBlend : null,
  }))
  const economicMargin = Number.isFinite(baseline.primaryRate) && Number.isFinite(candidate.primaryRate)
    ? baseline.primaryRate - candidate.primaryRate : null
  const checks = [
    { gate: 'minimumResolvedSignals', passed: Number.isFinite(candidate.resolvedSignals) && candidate.resolvedSignals >= 20, observed: candidate.resolvedSignals, required: 20 },
    { gate: 'maximumUnresolvedShare', passed: Number.isFinite(candidate.unresolvedShare) && candidate.unresolvedShare <= 0.25, observed: candidate.unresolvedShare, maximum: 0.25 },
    { gate: 'economicMargin', passed: economicMargin !== null && economicMargin >= 0.02, observed: economicMargin, minimum: 0.02 },
    { gate: 'maximumRefusalRate', passed: Number.isFinite(candidate.refusalRate) && candidate.refusalRate <= 0.25, observed: candidate.refusalRate, maximum: 0.25 },
    { gate: 'coverageNonInferiority', passed: Number.isFinite(candidate.outputRate) && Number.isFinite(baseline.outputRate) && candidate.outputRate >= baseline.outputRate - 0.05, observed: Number.isFinite(candidate.outputRate) && Number.isFinite(baseline.outputRate) ? candidate.outputRate - baseline.outputRate : null, minimum: -0.05 },
    { gate: 'maximumMissedOpportunityRegression', passed: Number.isFinite(candidate.missedOpportunityRate) && Number.isFinite(baseline.missedOpportunityRate) && candidate.missedOpportunityRate <= baseline.missedOpportunityRate + 0.05, observed: Number.isFinite(candidate.missedOpportunityRate) && Number.isFinite(baseline.missedOpportunityRate) ? candidate.missedOpportunityRate - baseline.missedOpportunityRate : null, maximum: 0.05 },
    { gate: 'minimumPaired', passed: paired.clusters >= 20, observed: paired.clusters, minimum: 20 },
    { gate: 'pairedNull', passed: paired.clusters >= 20 && paired.lower95 > 0, observed: paired.lower95, minimumExclusive: 0 },
    { gate: 'maximumSubgroupOverturnRegression', passed: subgroup.every((row) => row.candidateResolvedSignals >= 5 && row.primaryRateRegression !== null && row.primaryRateRegression <= 0.05)
      && leaveOneSectorOut.every((row) => row.candidateResolvedSignals >= 5 && row.primaryRateRegression !== null && row.primaryRateRegression <= 0.05), subgroup, leaveOneSectorOut, maximum: 0.05, minimumSize: 5 },
  ]
  return { passed: checks.every((row) => row.passed), checks, subgroups: subgroup, leaveOneSectorOut, candidate: 'symmetricBlend', promotionAllowed: false }
}

export function scoreV4DiagnosticEffectiveness (panel, developmentTraining, { validateContract = true } = {}) {
  const path = 'scripts/research/v4-diagnostic-preregistration-2016.json'
  const bytes = readFileSync(resolve(path))
  const preregistration = JSON.parse(bytes)
  if (preregistration.protocolHash !== v4ResearchProtocolHash() || preregistration.status !== 'frozen-before-financial-scoring'
    || preregistration.models.evaluationCandidate !== 'symmetricBlend' || preregistration.statisticalPlan.bootstrapSeed !== 7795529) {
    throw Error('Diagnostic preregistration changed')
  }
  if (createHash('sha256').update(bytes).digest('hex') !== '6b8323c04d4dbbd3b54f487f0d95e144cdd16ae75f2981404ff854859873f5b1') {
    throw Error('Diagnostic preregistration hash changed')
  }
  if (!Array.isArray(developmentTraining) || !developmentTraining.length || developmentTraining.some((row) => row.split !== 'development')) {
    throw Error('Diagnostic scoring requires frozen development training rows only')
  }
  const developmentPanel = JSON.parse(readFileSync(resolve('scripts/research/v4-research-panel-2015.json'), 'utf8'))
  const frozenTraining = buildV4ResearchTrainingRows(developmentPanel).rows
  if (JSON.stringify(developmentTraining) !== JSON.stringify(frozenTraining)) throw Error('Diagnostic development training rows differ from the frozen development panel')
  if (panel?.split !== 'diagnostic') throw Error('Diagnostic scoring requires the independent diagnostic panel')
  const selectionBytes = readFileSync(resolve(preregistration.selectionFile))
  const selection = JSON.parse(selectionBytes)
  if (createHash('sha256').update(selectionBytes).digest('hex') !== preregistration.selectionSha256
    || panel.selectionUniverseHash !== preregistration.selectionUniverseHash || panel.asOf !== preregistration.decisionAt
    || panel.companies.length !== preregistration.issuerCount) {
    throw Error('Diagnostic panel does not match the frozen selection')
  }
  const selected = selection.securities.map((row) => `${Number(row.cik)}:${row.ticker}:${row.industry}`).sort()
  const actual = panel.companies.map((row) => `${Number(row.cik)}:${row.ticker}:${row.industry}`).sort()
  const priorCiks = new Set(preregistration.independence.priorPanelFiles.flatMap((file) =>
    JSON.parse(readFileSync(resolve('scripts/research', file))).companies.map((row) => Number(row.cik))))
  if (JSON.stringify(selected) !== JSON.stringify(actual) || panel.companies.some((row) => priorCiks.has(Number(row.cik)))) {
    throw Error('Diagnostic panel membership is changed or overlaps a prior panel')
  }
  const report = scoreSafetyMargin(panel, developmentTraining, { validateContract, diagnostic: true })
  return { ...report, preregistration: { file: path, sha256: createHash('sha256').update(bytes).digest('hex'), protocolHash: preregistration.protocolHash }, gates: diagnosticEffectivenessGates(report) }
}

const args = process.argv.slice(2)
if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/research/v4-ten-year-safety-margin.mjs')) {
  const option = (name, fallback) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
  const panelPath = option('panel', 'scripts/research/v4-research-panel-2015.json')
  const panel = JSON.parse(readFileSync(resolve(panelPath), 'utf8'))
  const diagnostic = panel.split === 'diagnostic'
  const out = option('out', diagnostic ? 'scripts/research/v4-diagnostic-effectiveness-2016.json' : 'scripts/research/v4-ten-year-safety-margin-development.json')
  const trainingPath = option('training', 'scripts/research/v4-research-panel-2015.json')
  const development = diagnostic ? buildV4ResearchTrainingRows(JSON.parse(readFileSync(resolve(trainingPath), 'utf8'))).rows : null
  const report = diagnostic ? scoreV4DiagnosticEffectiveness(panel, development) : scoreV4TenYearSafetyMargin(panel)
  const body = `${JSON.stringify(report, null, 2)}\n`
  if (args.includes('--check')) {
    if (readFileSync(resolve(out), 'utf8') !== body) throw Error(diagnostic ? 'Diagnostic effectiveness score differs from committed artifact' : 'Ten-year development score differs from committed artifact')
  } else writeFileSync(resolve(out), body)
  console.log(JSON.stringify({ universe: report.universe, models: report.metrics, pairedSignalOverturnIntervals: report.pairedSignalOverturnIntervals, gates: report.gates, out }, null, 2))
}
