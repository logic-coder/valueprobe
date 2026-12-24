import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { evaluateV4, V4_POLICY } from '../../src/lib/valuationV4.js'
import { PREPARED_STOCK_KIND, PREPARED_STOCK_SCHEMA_VERSION } from '../../src/lib/stockRecord.js'
import { policyValue } from '../../src/lib/policy.js'
import { entryAnnualRows, entryStockFromCompany, evaluateOfficialCompany, med, officialDiscountRate, officialHorizon, scorePublished } from './forecast-validation-lib.mjs'

export const V4_VALIDATION_OUT = 'public/research/v4-validation-2006.json'
export const V4_INTERVAL_SCORE_ALPHA = 0.2
const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const p90 = (values) => {
  const rows = values.filter(Number.isFinite).sort((a, b) => a - b)
  return rows.length ? rows[Math.ceil(rows.length * 0.9) - 1] : null
}
const coverage = (rows, lowKey, highKey) => {
  const scored = rows.filter((row) => Number.isFinite(row.realisedCash) && Number.isFinite(row[lowKey]) && Number.isFinite(row[highKey]))
  return scored.length ? round4(100 * scored.filter((row) => row.realisedCash >= row[lowKey] && row.realisedCash <= row[highKey]).length / scored.length) : null
}
const relativeWidth = (row, lowKey, highKey) => {
  if (!(row.realisedCash > 0) || !Number.isFinite(row[lowKey]) || !Number.isFinite(row[highKey]) || row[highKey] < row[lowKey]) return null
  return round4((row[highKey] - row[lowKey]) / row.realisedCash)
}
export function relativeIntervalScore (actual, low, high, alpha = V4_INTERVAL_SCORE_ALPHA) {
  if (!(actual > 0) || !Number.isFinite(actual) || !Number.isFinite(low) || !Number.isFinite(high) || high < low || !(alpha > 0 && alpha < 1)) return null
  const width = high - low
  const penalty = actual < low ? 2 / alpha * (low - actual) : actual > high ? 2 / alpha * (actual - high) : 0
  return round4((width + penalty) / actual)
}
const bandMetrics = (rows, lowKey, highKey) => {
  const valid = rows.filter((row) => row.realisedCash > 0 && Number.isFinite(row[lowKey]) && Number.isFinite(row[highKey]) && row[highKey] >= row[lowKey])
  const missingBounds = rows.filter((row) => !Number.isFinite(row[lowKey]) || !Number.isFinite(row[highKey]) || row[highKey] < row[lowKey]).length
  const nonPositiveRealisedCash = rows.filter((row) => !(row.realisedCash > 0)).length
  const widths = valid.map((row) => relativeWidth(row, lowKey, highKey))
  const scores = valid.map((row) => relativeIntervalScore(row.realisedCash, row[lowKey], row[highKey]))
  return {
    scored: valid.length,
    missingBounds,
    nonPositiveRealisedCash,
    coveragePct: coverage(rows, lowKey, highKey),
    medianWidthPct: round4(100 * med(widths)),
    p90WidthPct: round4(100 * p90(widths)),
    medianIntervalScorePct: round4(100 * med(scores)),
    p90IntervalScorePct: round4(100 * p90(scores)),
  }
}
const widthRatios = (rows, lowKey, highKey) => {
  const ratios = rows.map((row) => {
    const baseline = relativeWidth(row, 'v3Low', 'v3High')
    const candidate = relativeWidth(row, lowKey, highKey)
    return baseline > 0 && candidate !== null ? round4(candidate / baseline) : null
  })
  return { median: round4(med(ratios)), p90: round4(p90(ratios)) }
}

function roeOf (company) {
  const values = (company.baseYears || [])
    .map((row) => Number(row.income) / Number(row.openingEquity))
    .filter((value) => Number.isFinite(value) && value > 0)
  return values.length ? round4(med(values) * 100) : null
}

function robustness (paired, candidateScoreKey = 'v4Score') {
  const scores = paired.map((row) => ({ v3: row.v3Score, candidate: row[candidateScoreKey] }))
  const leaveOneOut = scores.map((_, index) => {
    const sample = scores.filter((row, position) => position !== index)
    return med(sample.map((row) => row.candidate)) - med(sample.map((row) => row.v3))
  })
  const active = scores.filter((row) => row.v3 !== row.candidate)
  if (!active.length) return {
    active: 0, activeWins: 0, activeLosses: 0,
    leaveOneOutBetter: leaveOneOut.filter((delta) => delta < 0).length,
    leaveOneOutTied: leaveOneOut.filter((delta) => delta === 0).length,
    leaveOneOutWorse: leaveOneOut.filter((delta) => delta > 0).length,
    bootstrapReplicates: 0, bootstrapMedianBetterPct: null,
  }
  let state = 0x76f329
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  let better = 0
  const replicates = 2000
  for (let iteration = 0; iteration < replicates; iteration++) {
    const sample = Array.from({ length: scores.length }, () => scores[Math.floor(random() * scores.length)])
    if (med(sample.map((row) => row.candidate)) < med(sample.map((row) => row.v3))) better++
  }
  return {
    active: active.length,
    activeWins: active.filter((row) => row.candidate < row.v3).length,
    activeLosses: active.filter((row) => row.candidate > row.v3).length,
    leaveOneOutBetter: leaveOneOut.filter((delta) => delta < 0).length,
    leaveOneOutTied: leaveOneOut.filter((delta) => delta === 0).length,
    leaveOneOutWorse: leaveOneOut.filter((delta) => delta > 0).length,
    bootstrapReplicates: replicates,
    bootstrapSeed: '76f329',
    bootstrapMedianBetterPct: round4(100 * better / replicates),
  }
}

function pairedSummary (paired) {
  const deltas = paired.map((row) => row.v4Score - row.v3Score)
  const v3Band = bandMetrics(paired, 'v3Low', 'v3High')
  const v4Band = bandMetrics(paired, 'v4Low', 'v4High')
  const widths = widthRatios(paired, 'v4Low', 'v4High')
  return {
    paired: paired.length,
    v3MedianSmapePct: round4(med(paired.map((row) => row.v3Score))),
    v4MedianSmapePct: round4(med(paired.map((row) => row.v4Score))),
    v3P90SmapePct: round4(p90(paired.map((row) => row.v3Score))),
    v4P90SmapePct: round4(p90(paired.map((row) => row.v4Score))),
    v3MedianBiasPct: round4(med(paired.map((row) => row.v3BiasPct))),
    v4MedianBiasPct: round4(med(paired.map((row) => row.v4BiasPct))),
    v3BandCoveragePct: v3Band.coveragePct,
    v4BandCoveragePct: v4Band.coveragePct,
    v3IntervalScored: v3Band.scored,
    v4IntervalScored: v4Band.scored,
    v3MissingBounds: v3Band.missingBounds,
    v4MissingBounds: v4Band.missingBounds,
    v3NonPositiveRealisedCash: v3Band.nonPositiveRealisedCash,
    v4NonPositiveRealisedCash: v4Band.nonPositiveRealisedCash,
    v3MedianWidthPct: v3Band.medianWidthPct,
    v4MedianWidthPct: v4Band.medianWidthPct,
    v3P90WidthPct: v3Band.p90WidthPct,
    v4P90WidthPct: v4Band.p90WidthPct,
    v3MedianIntervalScorePct: v3Band.medianIntervalScorePct,
    v4MedianIntervalScorePct: v4Band.medianIntervalScorePct,
    v3P90IntervalScorePct: v3Band.p90IntervalScorePct,
    v4P90IntervalScorePct: v4Band.p90IntervalScorePct,
    medianWidthRatio: widths.median,
    p90WidthRatio: widths.p90,
    v4Wins: deltas.filter((delta) => delta < 0).length,
    v4Losses: deltas.filter((delta) => delta > 0).length,
    ties: deltas.filter((delta) => delta === 0).length,
    medianDeltaPp: round4(med(deltas)),
  }
}

function hybridSummary (paired) {
  const deltas = paired.map((row) => row.hybridScore - row.v3Score)
  const band = bandMetrics(paired, 'hybridLow', 'hybridHigh')
  const widths = widthRatios(paired, 'hybridLow', 'hybridHigh')
  return {
    paired: paired.length,
    v4Adopted: paired.filter((row) => row.hybridSource === 'v4').length,
    v3Fallback: paired.filter((row) => row.hybridSource === 'v3-fallback').length,
    medianSmapePct: round4(med(paired.map((row) => row.hybridScore))),
    p90SmapePct: round4(p90(paired.map((row) => row.hybridScore))),
    medianBiasPct: round4(med(paired.map((row) => row.hybridBiasPct))),
    bandCoveragePct: band.coveragePct,
    intervalScored: band.scored,
    missingBounds: band.missingBounds,
    nonPositiveRealisedCash: band.nonPositiveRealisedCash,
    medianWidthPct: band.medianWidthPct,
    p90WidthPct: band.p90WidthPct,
    medianIntervalScorePct: band.medianIntervalScorePct,
    p90IntervalScorePct: band.p90IntervalScorePct,
    medianWidthRatio: widths.median,
    p90WidthRatio: widths.p90,
    wins: deltas.filter((delta) => delta < 0).length,
    losses: deltas.filter((delta) => delta > 0).length,
    ties: deltas.filter((delta) => delta === 0).length,
    medianDeltaPp: round4(med(deltas)),
  }
}

export function summarizeV4Rows (rows) {
  const paired = rows.filter((row) => Number.isFinite(row.v3Score) && Number.isFinite(row.v4Score))
  const comparablePaired = paired.filter((row) => row.v4Comparability === 'comparable')
  const hybridPaired = rows.filter((row) => Number.isFinite(row.v3Score) && Number.isFinite(row.hybridScore))
  const summary = {
    eligible: rows.length,
    ...pairedSummary(paired),
    minimumPaired: 15,
    robustness: robustness(paired),
    pointEstimate: pairedSummary(comparablePaired),
    pointEstimateRobustness: robustness(comparablePaired),
    hybrid: hybridSummary(hybridPaired),
    hybridRobustness: robustness(hybridPaired, 'hybridScore'),
  }
  const gate = summary.pointEstimate
  const gateValues = [
    gate.v3MedianSmapePct, gate.v4MedianSmapePct, gate.v3P90SmapePct, gate.v4P90SmapePct,
    gate.v3MedianIntervalScorePct, gate.v4MedianIntervalScorePct, gate.v3P90IntervalScorePct, gate.v4P90IntervalScorePct,
  ]
  summary.passesPredeclaredGates = gate.paired >= summary.minimumPaired
    && gateValues.every(Number.isFinite)
    && gate.v3IntervalScored === gate.paired
    && gate.v4IntervalScored === gate.paired
    && gate.v4MedianSmapePct < gate.v3MedianSmapePct
    && gate.v4P90SmapePct <= gate.v3P90SmapePct
    && gate.v4Wins > gate.v4Losses
    && gate.v4MedianIntervalScorePct <= gate.v3MedianIntervalScorePct
    && gate.v4P90IntervalScorePct <= gate.v3P90IntervalScorePct
  return summary
}

export function buildV4Validation (study) {
  const horizon = officialHorizon()
  const discountRate = officialDiscountRate(study)
  const rows = []
  for (const company of study.companies) {
    if (company.status && company.status !== 'eligible') continue
    const official = evaluateOfficialCompany(company, study, discountRate, horizon)
    if (official.excludedAfterSplit) continue
    const roe = roeOf(company)
    const stock = entryStockFromCompany(company, study)
    const annual = entryAnnualRows(company, study)
    const prepared = stock ? {
      kind: PREPARED_STOCK_KIND, schemaVersion: PREPARED_STOCK_SCHEMA_VERSION, stock, annual,
      units: { quoteCurrency: 'USD', perShareCurrency: 'USD', originalPerShareCurrency: 'USD', perShareToQuoteFx: 1 },
    } : null
    const v3 = stock ? policyValue(stock, { rate: study.yieldPct, generatedAt: study.asOf }) : { status: 'refused', reasons: ['ENTRY_DATA_MISSING'] }
    const v4 = prepared ? evaluateV4(prepared, { v3, roe }) : { status: 'refused', value: null, comparability: 'refused', pointEstimateAllowed: false, band: { low: null, high: null }, inputs: {} }
    const useV4 = v4.comparability === 'comparable' && v4.pointEstimateAllowed === true && Number.isFinite(v4.value)
    const hybrid = useV4 ? v4 : v3
    const base = official.bases.officialSelected
    const growth = official.growths.slower
    rows.push({
      ticker: company.ticker,
      industry: company.industry || null,
      entryYear: official.entryYear,
      roe,
      base: base == null ? null : round4(base),
      growth: growth == null ? null : round4(growth),
      v3: v3.value ?? null,
      v3Low: v3.band?.low ?? null,
      v3High: v3.band?.high ?? null,
      v4: v4.value,
      v4CashBase: v4.cashBase ?? null,
      v4EarningsBase: v4.inputs?.earningsBase ?? null,
      v4Low: v4.band.low,
      v4High: v4.band.high,
      v4Model: v4.model,
      v4Comparability: v4.comparability,
      v4Reasons: v4.reasons,
      reinvestmentDiagnostic: v4.diagnosticValue ?? null,
      realisedCash: official.realisedCash,
      v3Score: scorePublished(v3.value, official.realisedCash),
      v4Score: scorePublished(v4.value, official.realisedCash),
      v3BiasPct: v3.value > 0 && official.realisedCash > 0 ? round4((v3.value / official.realisedCash - 1) * 100) : null,
      v4BiasPct: v4.value > 0 && official.realisedCash > 0 ? round4((v4.value / official.realisedCash - 1) * 100) : null,
      hybridSource: useV4 ? 'v4' : 'v3-fallback',
      hybrid: hybrid.value ?? null,
      hybridLow: hybrid.band?.low ?? null,
      hybridHigh: hybrid.band?.high ?? null,
      hybridScore: scorePublished(hybrid.value, official.realisedCash),
      hybridBiasPct: hybrid.value > 0 && official.realisedCash > 0 ? round4((hybrid.value / official.realisedCash - 1) * 100) : null,
    })
  }
  return {
    kind: 'v4-frozen-panel-validation',
    policy: V4_POLICY,
    asOf: study.asOf,
    role: 'frozen-research-panel',
    source: study.source || 'scripts/research/cash-path-inputs.json',
    discountRate,
    note: '冻结点时面板；ROE 仅用入口前三年 income/openingEquity。v3 与 v4 使用相同折现率、显式期、有限终值期和终值口径。非金融企业 v4 以 earnings 与最近三个连续完整年度正 OCF-capex 的中位数为证据：现金高于 earnings 至少 10% 时才采用现金，否则完全保留官方 earnings 基数；被采用的现金模型再以 2/3 权重与官方 earnings 基数集成。现金基数已扣除资本开支，不再扣除再投资，也不套用 ROE 增长上限。缺少同期现金证据时保留 earnings 代理，但标记 scenario 且不允许发布点估值；金融企业保留 residual-income。区间同时覆盖现金与盈利两种基数，并与官方 v3 区间取并集，避免把模型选择误当确定性。晋级门禁评估混合策略在 comparable 行上的边际效应：comparable 只由入口日信息决定，不按事后结果筛选；这些行的混合输出就是 v4。全样本混合策略仍只作诊断，不改变当前 v4 的 promoted 状态或官方 v3。区间覆盖率保留为诊断，不再进门禁；晋级要求相对 Winkler interval score 的中位数和 p90 均不退化，边界缺失、无效或 realisedCash 非正时失败关闭并分别计数。p90 可能由严重未命中的越界距离主导；alpha 敏感性留到新的独立面板与验收规则一起预声明。结果只证明该面板上的相对表现，不外推为全市场准确性。',
    intervalScorePolicy: { method: 'relative-winkler', alpha: V4_INTERVAL_SCORE_ALPHA, scale: 'realisedCash', coverageRole: 'diagnostic-only', p90Role: 'guardrail-can-be-dominated-by-miss-distance', alphaSensitivity: 'deferred-to-independent-acceptance' },
    horizon,
    summary: summarizeV4Rows(rows),
    rows,
  }
}

export function runV4Validation ({ check = false, panel = 'scripts/research/cash-path-inputs.json', out = V4_VALIDATION_OUT } = {}) {
  const root = process.cwd()
  const study = JSON.parse(readFileSync(resolve(root, panel), 'utf8'))
  const report = buildV4Validation(study)
  const body = JSON.stringify(report, null, 2) + '\n'
  if (check) {
    const committed = readFileSync(resolve(root, out), 'utf8')
    if (committed !== body) throw Error('V4 validation differs from committed research artifact')
  } else writeFileSync(resolve(root, out), body)
  console.log(JSON.stringify(report.summary, null, 2))
  if (!check && !report.summary.passesPredeclaredGates) process.exitCode = 1
}