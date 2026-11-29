import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { policyDiscountRate } from '../../src/lib/policy.js'
import { annualEvidence } from '../../src/lib/valuationV4Research.js'
import { V4_RESEARCH_PROTOCOL, v4ResearchProtocolHash } from './v4-research-protocol.mjs'
import { buildV4ResearchTrainingRows, fittedWeights } from './v4-research-validation-lib.mjs'

const DAY = 86400000
const models = Object.freeze(['v3', 'zeroGrowthCash', 'symmetricBlend'])
const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
const date = (value) => typeof value === 'string' ? value.slice(0, 10) : null
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date(value)) && Number.isFinite(Date.parse(value))
const days = (later, earlier) => (Date.parse(`${date(later)}T00:00:00Z`) - Date.parse(`${date(earlier)}T00:00:00Z`)) / DAY
const round4 = (value) => finite(value) ? Math.round(Number(value) * 10000) / 10000 : null
const ratio = (numerator, denominator) => finite(numerator) && finite(denominator) && denominator !== 0 ? numerator / denominator : null
const mean = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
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

export function buildTenYearOutcome (company, outcomes, discountPct) {
  const reasons = []
  const ordered = [...(outcomes ?? [])]
    .filter((row) => validDate(row.periodStart) && validDate(row.periodEnd) && date(row.periodEnd) > date(company.decisionAt))
    .sort((left, right) => date(left.periodEnd).localeCompare(date(right.periodEnd)))
    .slice(0, 10)
  if (company.status !== 'eligible') reasons.push('V4_RESEARCH_INPUT_MISSING')
  if (!finite(company.entryShares) || !(company.entryShares > 0)) reasons.push('V4_RESEARCH_DATA_LINEAGE_MISSING')
  if (!resolvedAttribution(company)) reasons.push('V4_RESEARCH_DATA_LINEAGE_MISSING')
  if (!finite(discountPct) || !(discountPct > 0)) reasons.push('V4_RESEARCH_INPUT_MISSING')
  if (ordered.length !== 10) reasons.push('V4_RESEARCH_INPUT_MISSING')
  for (const [index, row] of ordered.entries()) {
    if (!finite(row.ocf) || !finite(row.capex) || !(row.capex >= 0) || !validDate(row.availableAt) || date(row.availableAt) <= date(company.decisionAt) || date(row.availableAt) < date(row.periodEnd)) {
      reasons.push('V4_RESEARCH_DATA_LINEAGE_MISSING')
    }
    if (index > 0) {
      const gap = days(row.periodStart, ordered[index - 1].periodEnd) - 1
      if (!(gap >= 0 && gap <= 7)) reasons.push('V4_RESEARCH_NON_CONSECUTIVE_HISTORY')
    }
  }
  const uniqueReasons = [...new Set(reasons)]
  if (uniqueReasons.length) return { status: 'unresolved', reasons: uniqueReasons, classification: 'insufficient-evidence', outcomeYears: ordered.length, annualRows: [], values: null }
  const annualRows = ordered.map((row) => {
    const postStart = date(row.periodStart) > date(company.decisionAt) ? date(row.periodStart) : new Date(Date.parse(`${date(company.decisionAt)}T00:00:00Z`) + DAY).toISOString().slice(0, 10)
    const totalDays = days(row.periodEnd, row.periodStart) + 1
    const postDays = Math.max(0, days(row.periodEnd, postStart) + 1)
    const fraction = postDays / totalDays
    const attributableCash = (Number(row.ocf) - Number(row.capex)) * fraction
    return {
      fy: row.fy, periodStart: row.periodStart, periodEnd: row.periodEnd, availableAt: row.availableAt, source: row.source,
      postStart, totalDays, postDays, fraction: round4(fraction), ocf: row.ocf, capex: row.capex,
      attributableCash: round4(attributableCash), cashPerEntryShare: round4(attributableCash / Number(company.entryShares)),
      years: round4(days(row.periodEnd, company.decisionAt) / 365.25),
    }
  })
  const values = valueTenYearCash(annualRows.map((row) => row.cashPerEntryShare), annualRows.map((row) => row.years), discountPct)
  return { status: 'resolved', reasons: [], classification: 'insufficient-evidence', outcomeYears: 10, annualRows, values, discountRatePct: discountPct }
}

function bootstrap (rows, statistic, options = {}) {
  const groups = new Map()
  for (const row of rows) {
    if (!groups.has(row.issuer)) groups.set(row.issuer, [])
    groups.get(row.issuer).push(row)
  }
  const values = [...groups.values()]
  if (values.length < 2) return { estimate: round4(statistic(rows)), lower95: null, upper95: null, clusters: values.length, replicates: 0 }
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
  return { estimate: round4(statistic(rows)), lower95: round4(quantile(samples, 0.05)), upper95: round4(quantile(samples, 0.95)), clusters: values.length, replicates }
}

function modelMetrics (rows, model) {
  const selected = rows.filter((row) => row.model === model)
  const output = selected.filter((row) => row.outputStatus === 'ok')
  const resolved = selected.filter((row) => row.outputStatus === 'ok' && row.classification !== 'insufficient-evidence')
  const signals = resolved.filter((row) => row.signal)
  const nonSignals = resolved.filter((row) => !row.signal)
  const counts = Object.fromEntries(['supported', 'overturned', 'continuation-dependent', 'insufficient-evidence'].map((key) => [key, selected.filter((row) => row.classification === key).length]))
  return {
    universe: selected.length,
    outputCount: output.length,
    outputRate: round4(ratio(output.length, selected.length)),
    refusalCount: selected.filter((row) => row.outputStatus === 'refused').length,
    refusalRate: round4(ratio(selected.filter((row) => row.outputStatus === 'refused').length, selected.length)),
    unresolvedCount: selected.filter((row) => row.outputStatus === 'ok' && row.classification === 'insufficient-evidence').length,
    unresolvedShare: round4(ratio(selected.filter((row) => row.outputStatus === 'ok' && row.classification === 'insufficient-evidence').length, output.length)),
    signalCount: signals.length,
    resolvedSignals: signals.length,
    classificationCounts: counts,
    primaryRate: round4(ratio(signals.filter((row) => row.classification === 'overturned').length, signals.length)),
    missedOpportunityCount: nonSignals.filter((row) => row.classification === 'supported').length,
    missedOpportunityRate: round4(ratio(nonSignals.filter((row) => row.classification === 'supported').length, nonSignals.length)),
    signalInterval: bootstrap(signals, (sample) => ratio(sample.filter((row) => row.classification === 'overturned').length, sample.length)),
    missedOpportunityInterval: bootstrap(nonSignals, (sample) => ratio(sample.filter((row) => row.classification === 'supported').length, sample.length)),
  }
}

export function scoreV4TenYearSafetyMargin (panel, training) {
  const contractPanel = panel
  if (contractPanel.split !== 'development') throw Error('Ten-year safety-margin scoring is development-only until the independent holdout is explicitly unsealed')
  const rows = training ?? buildV4ResearchTrainingRows(panel).rows
  const evidence = []
  for (const company of panel.companies) {
    const effectiveDecision = date(company.decisionAt ?? panel.asOf)
    const outcomeCompany = { ...company, decisionAt: effectiveDecision }
    const forecast = (company.v3Forecasts ?? []).find((candidate) => candidate.decisionAt === effectiveDecision) ?? null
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
    const trainingYear = Number(effectiveDecision.slice(0, 4))
    const eligibleTraining = rows.filter((candidate) => candidate.split === 'development' && Number(candidate.decisionYear) <= trainingYear - V4_RESEARCH_PROTOCOL.split.purgeYears - V4_RESEARCH_PROTOCOL.split.embargoYears)
    const weights = eligibleTraining.length >= 15 ? fittedWeights(eligibleTraining) : fittedWeights([])
    const cashWeight = weights.cash.cashWeight
    const cashBase = entryEvidence.status === 'ok' ? entryEvidence.cashBase : null
    const earningsBase = entryEvidence.status === 'ok' ? entryEvidence.earningsBase : null
    const modelBases = {
      v3: forecast?.status === 'ok' && finite(forecast.cashProxy) ? Number(forecast.cashProxy) : null,
      zeroGrowthCash: finite(cashBase) ? Number(cashBase) : null,
      symmetricBlend: finite(earningsBase) && finite(cashBase) ? (1 - cashWeight) * Number(earningsBase) + cashWeight * Number(cashBase) : null,
    }
    evidence.push({ issuer: String(company.cik), cik: company.cik, ticker: company.ticker, industry: company.industry, decisionAt: effectiveDecision,
      entryYear: company.entryYear, companyStatus: company.status, price, discountRatePct: discountPct, treasuryYieldPct: forecast?.rate?.yieldPct ?? null,
      quote: forecast?.quote ?? null, v3Status: forecast?.status ?? null, v3Reasons: forecast?.reasons ?? [], v3Warnings: forecast?.warnings ?? [],
      cashWeight, weightStatus: weights.cash.status, weightObservations: weights.cash.observations,
      entryEvidence: { status: entryEvidence.status, reasons: entryEvidence.reasons, earningsBase, cashBase }, outcome })
    for (const model of models) {
      const base = modelBases[model]
      const refusalReasons = []
      if (!finite(base)) refusalReasons.push('V4_RESEARCH_INPUT_MISSING')
      if (!finite(price) || !(price > 0)) refusalReasons.push('V4_RESEARCH_INPUT_MISSING')
      if (!finite(discountPct) || !(discountPct > 0)) refusalReasons.push('V4_RESEARCH_INPUT_MISSING')
      const values = finite(base) && finite(discountPct) ? valueTenYearCash(Array.from({ length: 10 }, () => base), Array.from({ length: 10 }, (_, index) => index + 1), discountPct) : null
      const fairValue = values?.totalOperatingValue ?? null
      const outputStatus = refusalReasons.length ? 'refused' : 'ok'
      const signalMargin = ratio(fairValue - price, fairValue)
      const signal = outputStatus === 'ok' && signalMargin > 0
      evidence.at(-1)[model] = {
        model, base: round4(base), signal, signalMargin: round4(signalMargin),
        outputStatus, refusalReasons: [...new Set(refusalReasons)], fairValue, modelValue: fairValue,
        classification: outputStatus === 'ok' ? outcome.classification : 'insufficient-evidence',
      }
    }
  }
  evidence.sort((left, right) => left.issuer.localeCompare(right.issuer))
  const scored = evidence.flatMap((row) => models.map((model) => ({ ...row, ...row[model], issuer: row.issuer })))
  const metrics = Object.fromEntries(models.map((model) => [model, modelMetrics(scored, model)]))
  const sectors = [...new Set(evidence.map((row) => row.industry))].sort()
  const sectorMetrics = sectors.map((industry) => ({ industry, companies: evidence.filter((row) => row.industry === industry).length,
    models: Object.fromEntries(models.map((model) => [model, modelMetrics(scored.filter((row) => row.industry === industry), model)])) }))
  const leaveOneSectorOut = sectors.map((industry) => {
    const remaining = scored.filter((row) => row.industry !== industry)
    const summary = Object.fromEntries(models.map((model) => [model, modelMetrics(remaining, model)]))
    return { excludedSector: industry, companies: evidence.filter((row) => row.industry !== industry).length, models: summary,
      primaryRateRegression: Object.fromEntries(models.map((model) => [model, round4(summary[model].primaryRate - metrics[model].primaryRate)])) }
  })
  const pairedIntervals = Object.fromEntries(models.filter((model) => model !== 'v3').map((model) => {
    const byIssuer = new Map(scored.filter((row) => row.model === model && row.outputStatus === 'ok' && row.classification !== 'insufficient-evidence').map((row) => [row.issuer, row]))
    const pairs = evidence.filter((row) => row.v3.outputStatus === 'ok' && row.v3.classification !== 'insufficient-evidence' && byIssuer.has(row.issuer)).map((row) => ({ issuer: row.issuer,
      difference: Number(row.v3.signal && row.v3.classification === 'overturned') - Number(byIssuer.get(row.issuer).signal && byIssuer.get(row.issuer).classification === 'overturned') }))
    return [model, bootstrap(pairs, (sample) => mean(sample.map((row) => row.difference)))]
  }))
  return {
    schemaVersion: 2, kind: 'v4-ten-year-safety-margin-development-score', protocolVersion: V4_RESEARCH_PROTOCOL.version,
    protocolHash: v4ResearchProtocolHash(), officialBaseline: 'v3', promoted: false, role: 'development-feasibility-not-final-holdout',
    supersededArtifact: { file: supersededArtifactPath, sha256: createHash('sha256').update(readFileSync(resolve(supersededArtifactPath))).digest('hex'), status: 'invalid', reason: 'raw annual cash and inconsistent model-specific margins were compared with price instead of discounted fair value' },
    panelSha256: createHash('sha256').update(JSON.stringify(panel)).digest('hex'), universe: evidence.length,
    methodology: V4_RESEARCH_PROTOCOL.metrics.safetyMargin, metrics, sectorMetrics, leaveOneSectorOut, pairedSignalOverturnIntervals: pairedIntervals,
    securities: evidence, rows: scored.map((row) => {
      const flat = { ...row }
      delete flat.outcome
      delete flat.v3
      delete flat.zeroGrowthCash
      delete flat.symmetricBlend
      return { ...flat,
        outcome: { status: row.outcome.status, classification: row.outcome.classification, outcomeYears: row.outcome.outcomeYears, values: row.outcome.values, annualRows: row.outcome.annualRows, reasons: row.outcome.reasons },
        modelBase: row.base, modelClassification: row.classification }
    }),
  }
}

const args = process.argv.slice(2)
if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/research/v4-ten-year-safety-margin.mjs')) {
  const option = (name, fallback) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
  const panelPath = option('panel', 'scripts/research/v4-research-panel-2015.json')
  const out = option('out', 'scripts/research/v4-ten-year-safety-margin-development.json')
  const panel = JSON.parse(readFileSync(resolve(panelPath), 'utf8'))
  const report = scoreV4TenYearSafetyMargin(panel)
  const body = `${JSON.stringify(report, null, 2)}\n`
  if (args.includes('--check')) {
    if (readFileSync(resolve(out), 'utf8') !== body) throw Error('Ten-year development score differs from committed artifact')
  } else writeFileSync(resolve(out), body)
  console.log(JSON.stringify({ universe: report.universe, models: report.metrics, pairedSignalOverturnIntervals: report.pairedSignalOverturnIntervals, out }, null, 2))
}
