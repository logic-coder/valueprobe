import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { presentValue, residualIncomeValue, valueBand } from '../../src/lib/dcf.js'
import { policyValue, POLICY_V3_VERSION as POLICY_VERSION, POLICY_V1, POLICY_V1_HASH } from '../../src/lib/policy.js'
import { toStock } from '../../src/lib/stockRecord.js'
import { candidateGrowth, CANDIDATE_POLICY } from '../../src/lib/candidateValuation.js'
import { readRates, snapshotFiles } from '../lib/policy-artifact.mjs'

const OUT = 'public/research/valuation-diagnostics.json'
const readJson = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const root = process.cwd()
const med = values => {
  const rows = values.filter(Number.isFinite).sort((a, b) => a - b)
  return rows.length ? rows[Math.floor(rows.length / 2)] : null
}
const round4 = value => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const gap = (a, b) => a != null && b != null && a !== 0 && b !== 0 ? round4(200 * Math.abs(a - b) / (Math.abs(a) + Math.abs(b))) : null

export function randomOrder (symbols, seed) {
  let state = Number.parseInt(seed, 16) >>> 0
  return [...symbols].map(symbol => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return { symbol, key: state >>> 0 }
  }).sort((a, b) => a.key - b.key || a.symbol.localeCompare(b.symbol)).map(row => row.symbol)
}

function priceGap (entry) {
  return entry.price > 0 && entry.value > 0 ? round4((entry.price / entry.value - 1) * 100) : null
}

export function loadDiagnostics (root = process.cwd(), dataDir = 'public/data') {
  const artifact = readJson('public/data/intrinsic/v3.json')
  const rates = readRates(root, dataDir).rates
  const rows = []
  for (const name of snapshotFiles(root, dataDir)) {
    const raw = readJson(dataDir + '/' + name)
    const stock = toStock(raw)
    const symbol = stock.exchange_ + ':' + stock.symbol
    const published = policyValue(stock, { rates, generatedAt: artifact.generatedAt })
    const entry = artifact.entries[symbol]
    if (entry.value !== published.value || entry.status !== published.status) throw Error('Published artifact drift: ' + symbol)
    const dividends = (raw.financials?.annual || []).map(row => row.dividends_per_share)
      .filter(value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))).map(Number)
    const eps = (raw.financials?.annual || []).map(row => Number(row.eps_without_nri)).filter(value => Number.isFinite(value) && value > 0)
    const fcf = (raw.financials?.annual || []).map(row => Number(row.free_cash_flow_per_share)).filter(value => Number.isFinite(value) && value > 0)
    const fcfBook = stock.tangible_book > 0 && stock.cash_base > 0 ? round4(stock.cash_base / stock.tangible_book * 100) : null
    rows.push({
      symbol,
      name: stock.company || symbol,
      industry: stock.industry || null,
      financial: stock.financial_institution === true,
      classification: stock.classification_basis || 'none',
      status: published.status,
      price: published.price,
      value: published.value,
      priceValueGapPct: priceGap(entry),
      bandLow: entry.band?.low ?? null,
      bandHigh: entry.band?.high ?? null,
      outsideBand: entry.band && published.price > 0 ? published.price < entry.band.low ? 'below' : published.price > entry.band.high ? 'above' : 'inside' : null,
      reasons: published.reasons,
      warnings: published.warnings,
      comparisonStatus: published.comparisonStatus || null,
      tinyPricedBase: published.price > 0 && published.value > 0 && published.value / published.price < 0.1,
      residualAlternative: !stock.financial_institution && stock.tangible_book > 0
        ? residualIncomeValue(stock.tangible_book, published.inputs.eps, published.inputs.discountRate, published.inputs.growth, published.inputs.terminalGrowthRate, published.inputs.years)?.fairValue ?? null : null,
      base: published.inputs.eps,
      baseKind: published.inputs.baseKind,
      earningsBase: stock.earnings_base,
      cashBase: stock.cash_base,
      cashGapPct: published.cash?.gapPct ?? null,
      cashGapFraction: gap(stock.earnings_base, stock.cash_base),
      terminalShare: published.terminalShare,
      growth: published.inputs.growth,
      growth10: published.inputs.growth10,
      growth5: published.inputs.growth5,
      growthWindow: published.inputs.growthWindow,
      growthCap: published.inputs.growthCap,
      sustainableGrowth: published.inputs.sustainableGrowth,
      payoutRatio: published.inputs.payoutRatio,
      retentionBound: published.inputs.retentionBound === true,
      regimeUncertain: published.inputs.regimeUncertain === true,
      discountRate: published.inputs.discountRate,
      terminalGrowthRate: published.inputs.terminalGrowthRate,
      years: published.inputs.years,
      yearsOfTerminalGrowth: published.inputs.yearsOfTerminalGrowth,
      tangibleBook: published.inputs.tangibleBook,
      dividendsObserved: dividends.length,
      latestDividend: dividends.length ? dividends.at(-1) : null,
      epsYears: eps.length,
      epsVolatilityPct: eps.length >= 3 ? round4(Math.sqrt(eps.reduce((sum, value) => sum + (value / med(eps) - 1) ** 2, 0) / eps.length) * 100) : null,
      fcfYears: fcf.length,
      fcfVolatilityPct: fcf.length >= 3 ? round4(Math.sqrt(fcf.reduce((sum, value) => sum + (value / med(fcf) - 1) ** 2, 0) / fcf.length) * 100) : null,
      fcfBookGrowthPct: fcfBook,
      cashFallback: stock.cash_bounded_fallback === true,
      persistentStep: stock.persistent_step === true,
      throughCycle: stock.through_cycle === true,
      maintenanceCapexMethod: stock.maintenance_capex_method || null,
    })
  }
  return { artifact, rows }
}

function scenarioValue (row, growth) {
  if (row.status !== 'ok' || !(row.base > 0) || !Number.isFinite(growth)) return null
  return presentValue(0, row.years, row.discountRate, growth, row.base,
    row.terminalGrowthRate, row.yearsOfTerminalGrowth, false).fairValue
}

export function candidateValues (row) {
  if (row.status !== 'ok') return null
  const slower = [row.growth10, row.growth5].filter(Number.isFinite).sort((a, b) => a - b)[0] ?? 0
  const historical = Math.max(0, Math.min(15, slower))
  const gdpBound = Math.min(historical, 4)
  const cashBound = Math.min(historical, Math.max(0, row.fcfBookGrowthPct ?? 0))
  const neutral = candidateGrowth({
    growth10: row.growth10, growth5: row.growth5, hasPositiveBase: row.base > 0,
    sustainableGrowth: row.sustainableGrowth, payoutRatio: row.payoutRatio, financial: row.financial,
  }).adopted
  const band = valueBand({
    tbv: 0, base: row.base, cashBase: row.cashBase, blend: row.baseKind, discountRate: row.discountRate, growthRate: neutral,
    terminalGrowthRate: row.terminalGrowthRate, years: row.years,
    yearsOfTerminalGrowth: row.yearsOfTerminalGrowth, addToFairValue: false,
    bandSpread: POLICY_V1.band.discountSpread, growthSpread: POLICY_V1.band.growthSpread,
    growthCap: 15, sustainableGrowth: row.sustainableGrowth,
    highGrowth: neutral, lowGrowth: neutral,
  })
  return {
    official: row.value,
    missingPayoutNeutral: round4(scenarioValue(row, neutral)),
    missingPayoutBand: { low: band.low, mid: band.mid, high: band.high },
    payoutNeutralAll: round4(scenarioValue(row, Math.min(row.growth, 4))),
    gdpBound: round4(scenarioValue(row, gdpBound)),
    fcfBookBound: round4(scenarioValue(row, cashBound)),
    historicalOnly: round4(scenarioValue(row, historical)),
    zeroStart: round4(scenarioValue(row, 0)),
  }
}

function stats (rows, key) {
  const valueOf = row => row.candidates[key]
  const scored = rows.filter(row => Number.isFinite(valueOf(row)))
  return { count: scored.length, medianValue: med(scored.map(valueOf)), medianGapPct: med(scored.map(row => (row.price / valueOf(row) - 1) * 100)) }
}

function selectSamples (rows, count = 30) {
  const random = randomOrder(rows.filter(row => row.status === 'ok').map(row => row.symbol), '766f29')
  const bySymbol = new Map(rows.map(row => [row.symbol, row]))
  const randomSample = random.slice(0, count).map(symbol => bySymbol.get(symbol))
  const extreme = [...bySymbol.values()].filter(row => Number.isFinite(row.priceValueGapPct))
    .sort((a, b) => Math.abs(b.priceValueGapPct) - Math.abs(a.priceValueGapPct)).slice(0, count)
  const missingPayout = [...bySymbol.values()].filter(row => row.status === 'ok' && row.payoutRatio == null && !row.financial)
    .sort((a, b) => b.growth - a.growth).slice(0, count)
  const priced = [...bySymbol.values()].filter(row => Number.isFinite(row.priceValueGapPct))
  const overvalued = [...priced].filter(row => row.priceValueGapPct > 0).sort((a, b) => b.priceValueGapPct - a.priceValueGapPct).slice(0, count)
  const underpriced = [...priced].filter(row => row.priceValueGapPct < 0).sort((a, b) => a.priceValueGapPct - b.priceValueGapPct).slice(0, count)
  return { randomSeed: '766f29', random: randomSample, extreme, overvalued, underpriced, missingPayout: missingPayout }
}

export function buildReport (input) {
  const valued = input.rows.filter(row => row.status === 'ok')
  const candidates = input.rows.map(row => ({ ...row, candidates: candidateValues(row) }))
  const compared = candidates.filter(row => row.candidates)
  const retention = valued.filter(row => row.retentionBound)
  const midpoint = valued.filter(row => row.baseKind === 'midpoint')
  const thresholds = [0.4, 0.45, 0.5, 0.55, 2].flatMap(threshold => valued.filter(row => Math.abs((row.cashGapFraction ?? -1) - threshold) < 0.02)
    .map(row => ({ symbol: row.symbol, threshold, cashGapFraction: row.cashGapFraction, value: row.value })))
  const candidatesSummary = Object.fromEntries(Object.keys(compared[0]?.candidates || {}).filter(key => key !== 'missingPayoutBand')
    .map(key => [key, stats(compared, key)]))
  for (const row of compared) row.candidateGaps = Object.fromEntries(Object.entries(row.candidates)
    .filter(([key, value]) => key !== 'missingPayoutBand' && Number.isFinite(value))
    .map(([key, value]) => [key, round4((row.price / value - 1) * 100)]))
  return {
    kind: 'valuation-algorithm-diagnostics',
    researchVersion: 1,
    candidatePolicy: CANDIDATE_POLICY,
    generatedAt: input.artifact.generatedAt,
    policyVersion: POLICY_VERSION,
    policyHash: POLICY_V1_HASH,
    note: '只读横截面诊断，不是准确性回测；市价偏离不能证明模型错误。候选规则只使用同一批已发布快照，不引入未来收益，也不改变官方 v3。4% 仅为派息未知压力测试，不是经样本验证的默认参数。',
    summary: {
      universe: input.rows.length,
      valued: valued.length,
      refused: input.rows.length - valued.length,
      valuedWithoutPayout: valued.filter(row => row.payoutRatio == null && !row.financial).length,
      valuedWithPayout: valued.filter(row => row.payoutRatio != null).length,
      financialExcludedFromPayout: valued.filter(row => row.financial).length,
      tinyPricedBase: valued.filter(row => row.tinyPricedBase).length,
      ownerWithoutIndustryEvidence: valued.filter(row => !row.financial && row.classification === 'none').length,
      dividendsObserved: valued.filter(row => row.dividendsObserved > 0).length,
      retentionBound: retention.length,
      midpoint: midpoint.length,
      cashFallback: valued.filter(row => row.cashFallback).length,
      throughCycle: valued.filter(row => row.throughCycle).length,
      regimeUncertain: valued.filter(row => row.regimeUncertain).length,
      cashGapAtLeast50Pct: valued.filter(row => row.cashGapFraction >= 0.5).length,
      priceOutsideBand: valued.filter(row => row.outsideBand !== 'inside').length,
      priceBelowBand: valued.filter(row => row.outsideBand === 'below').length,
      priceAboveBand: valued.filter(row => row.outsideBand === 'above').length,
      terminalShareMedian: med(valued.map(row => row.terminalShare)),
      candidates: candidatesSummary,
      byIndustry: [...new Set(valued.map(row => row.industry || 'unknown'))].sort().map(industry => {
        const group = valued.filter(row => (row.industry || 'unknown') === industry)
        return { industry, count: group.length, medianPriceGapPct: med(group.map(row => row.priceValueGapPct)), retentionBound: group.filter(row => row.retentionBound).length }
      }),
      thresholdCases: thresholds,
    },
    rows: candidates,
    samples: selectSamples(candidates),
  }
}

export function run ({ check = false } = {}) {
  const report = buildReport(loadDiagnostics(root))
  const body = JSON.stringify(report, null, 2) + '\n'
  if (check) {
    const committed = readFileSync(resolve(root, OUT), 'utf8')
    if (committed !== body) throw Error('Valuation diagnostics differ from committed research artifact')
  } else writeFileSync(resolve(root, OUT), body)
  console.log(JSON.stringify(report.summary, null, 2))
}
