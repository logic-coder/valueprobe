import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { policyValue, POLICY_V1, POLICY_V1_HASH } from '../../src/lib/policy.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { evaluateV4, V4_POLICY, v4Summary } from '../../src/lib/valuationV4.js'
import { snapshotFiles } from '../lib/policy-artifact.mjs'
import { randomOrder } from './valuation-diagnostics-lib.mjs'

export const V4_OUT = 'public/research/valuation-v4-shadow.json'
const readJson = (root, path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const median = (values) => {
  const rows = values.filter(Number.isFinite).sort((a, b) => a - b)
  return rows.length ? rows[Math.floor(rows.length / 2)] : null
}
const priceGap = (row) => row.price > 0 && row.value > 0 ? round4((row.price / row.value - 1) * 100) : null

export function loadV4Rows (root = process.cwd(), dataDir = 'public/data') {
  const artifact = readJson(root, 'public/data/intrinsic/v3.json')
  // The frozen v3 artifact carries the rates it was built with; live rates can postdate it.
  const rates = artifact.rates
  const rows = []
  for (const name of snapshotFiles(root, dataDir)) {
    const raw = readJson(root, dataDir + '/' + name)
    const prepared = standardizeStock(raw)
    const stock = prepared.stock
    const symbol = stock.exchange_ + ':' + stock.symbol
    const v3 = policyValue(stock, { rates, generatedAt: artifact.generatedAt, units: prepared.units })
    const published = artifact.entries[symbol]
    if (published.value !== v3.value || published.status !== v3.status) throw Error('Published v3 drift: ' + symbol)
    const v4 = evaluateV4(prepared, { v3, rates })
    rows.push({
      symbol, name: stock.company || symbol, industry: stock.industry || null,
      price: v3.price, v3: { status: v3.status, value: v3.value, band: v3.band, priceGapPct: priceGap({ price: v3.price, value: v3.value }) },
      v4,
      changePct: v3.value > 0 && v4.value > 0 ? round4((v4.value / v3.value - 1) * 100) : null,
    })
  }
  return { artifact, rows }
}

function samples (rows) {
  const random = randomOrder(rows.map((row) => row.symbol), '766f29').slice(0, 30)
  const bySymbol = new Map(rows.map((row) => [row.symbol, row]))
  return {
    randomSeed: '766f29',
    random: random.map((symbol) => bySymbol.get(symbol)),
    largestChanges: [...rows].filter((row) => Number.isFinite(row.changePct))
      .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct)).slice(0, 30),
    v3Extremes: [...rows].filter((row) => Number.isFinite(row.v3.priceGapPct))
      .sort((a, b) => Math.abs(b.v3.priceGapPct) - Math.abs(a.v3.priceGapPct)).slice(0, 30),
  }
}

export function buildV4Report (input) {
  const paired = input.rows.filter((row) => row.v3.status === 'ok' && row.v4.status === 'ok')
  const comparable = paired.filter((row) => row.v4.comparability === 'comparable')
  return {
    kind: 'valuation-v4-shadow-comparison',
    policyVersion: V4_POLICY.version,
    officialPolicyVersion: POLICY_V1.version,
    officialPolicyHash: POLICY_V1_HASH,
    generatedAt: input.artifact.generatedAt,
    policy: V4_POLICY,
    promoted: false,
    note: '影子算法对照，不替代官方 v3。市价偏离仅用于诊断，不作为模型优劣证明；晋级必须另通过冻结历史样本外验证。',
    summary: {
      ...v4Summary(input.rows.map((row) => row.v4)),
      pairedWithV3: paired.length,
      medianChangePct: median(paired.map((row) => row.changePct)),
      medianAbsoluteChangePct: median(paired.map((row) => Math.abs(row.changePct))),
      lowered: paired.filter((row) => row.changePct < 0).length,
      raised: paired.filter((row) => row.changePct > 0).length,
      unchanged: paired.filter((row) => row.changePct === 0).length,
      comparableMedianV3PriceGapPct: median(comparable.map((row) => row.v3.priceGapPct)),
      comparableMedianV4PriceGapPct: median(comparable.map((row) => priceGap({ price: row.price, value: row.v4.value }))),
    },
    rows: input.rows,
    samples: samples(input.rows),
  }
}

export function runV4 ({ check = false } = {}) {
  const root = process.cwd()
  const report = buildV4Report(loadV4Rows(root))
  const body = JSON.stringify(report, null, 2) + '\n'
  if (check) {
    const committed = readFileSync(resolve(root, V4_OUT), 'utf8')
    if (committed !== body) throw Error('V4 shadow report differs from committed research artifact')
  } else writeFileSync(resolve(root, V4_OUT), body)
  console.log(JSON.stringify(report.summary, null, 2))
}
