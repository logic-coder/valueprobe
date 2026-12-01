import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { policyValue } from '../../src/lib/policy.js'
import { toStock } from '../../src/lib/stockRecord.js'
import { quoteUnitReconciliation } from '../../src/lib/unreconciledUnits.js'
import { readRates } from '../lib/policy-artifact.mjs'
import { CONTINUATION_CANDIDATE } from './v4-continuation-policy.mjs'
import { continuationFairValue } from './v4-ten-year-safety-margin.mjs'

const isoDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0

/** An independently reviewed filing can establish the currency of the observed earnings basis. */
export function reconcileReportingCurrency (raw, evidence, asOf) {
  const symbol = `${raw?.exchange_}:${raw?.symbol}`
  if (evidence?.symbol !== symbol || !isoDate(asOf) || !isoDate(evidence.filedAt) || evidence.filedAt > asOf ||
    !/^[A-Z]{3}$/.test(evidence.presentationCurrency ?? '') || !/^https:\/\/[^/\s]+\/\S+$/.test(evidence.source ?? '')) {
    return { status: 'invalid-filing-evidence' }
  }
  const currency = evidence.presentationCurrency
  if (raw?.reporting_currency && raw.reporting_currency !== currency) return { status: 'conflicting-reporting-currency' }
  const stock = toStock({ ...raw, reporting_currency: currency, reporting_currency_source: evidence.source })
  const units = quoteUnitReconciliation(stock)
  const fx = raw?.fx_to_quote
  if (!units.ok || raw.fundamentals_currency !== currency || !positive(fx) || raw.per_share_currency !== stock.per_share_currency ||
    (raw.per_share_currency === currency && fx !== 1)) {
    return { status: 'unverified-per-share-conversion' }
  }
  const anchors = evidence.annualDilutedEps
  if (!Array.isArray(anchors) || anchors.some((row) => !isoDate(row?.periodEnd) || row.periodEnd > evidence.filedAt ||
    !Number.isFinite(row.value) || !Number.isInteger(row.decimals) || row.decimals < 0 || row.decimals > 6) ||
    !anchors.some(({ value }) => value !== 0) || new Set(anchors.map(({ periodEnd }) => periodEnd.slice(0, 7))).size !== anchors.length) {
    return { status: 'invalid-fiscal-anchors' }
  }
  const annual = raw.financials?.annual ?? []
  const matches = anchors.map(({ periodEnd, value, decimals }) => {
    const rows = annual.filter((row) => row.date === periodEnd.slice(0, 7))
    const quoteEps = rows.length === 1 ? rows[0].eps_without_nri : null
    const expected = value * fx
    // Account for filing EPS precision and the four-decimal FX and EPS snapshot fields.
    const tolerance = fx * 0.5 * 10 ** -decimals + (Math.abs(value) + 1) * 0.00005
    return { periodEnd, filedDilutedEps: value, quoteEps: Number.isFinite(quoteEps) ? quoteEps : null,
      agrees: Number.isFinite(quoteEps) && Math.abs(quoteEps - expected) <= tolerance }
  })
  if (matches.some(({ agrees }) => !agrees)) return { status: 'filing-eps-mismatch', matches }
  return { status: 'reporting-currency-verified', matches, stock }
}

function candidateValue (result) {
  const p = result.inputs
  return continuationFairValue(result.value, { model: p.model, base: p.eps, growthPct: p.growth,
    discountRatePct: p.discountRate, terminalGrowthRatePct: p.terminalGrowthRate, years: p.years, yearsOfTerminalGrowth: p.yearsOfTerminalGrowth })
}

export function replayReportingCurrency (raw, evidence, { rates, generatedAt }) {
  const { stock, ...proof } = reconcileReportingCurrency(raw, evidence, generatedAt)
  if (!stock) return proof
  const published = policyValue(toStock(raw), { rates, generatedAt })
  const corrected = policyValue(stock, { rates, generatedAt })
  const summarize = (result) => ({ reportingCurrency: result.inputs.reportingCurrency, quoteCurrency: result.inputs.perShareCurrency,
    earningsBase: result.inputs.eps, discountRatePct: result.inputs.discountRate, v3Value: result.value,
    [CONTINUATION_CANDIDATE.id]: candidateValue(result) })
  return { ...proof, source: evidence.source, filedAt: evidence.filedAt,
    publishedInputReplay: summarize(published), verifiedCurrencyReplay: summarize(corrected) }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [path] = process.argv.slice(2)
  if (!path) throw Error('Supply a filing evidence JSON path')
  const evidence = JSON.parse(readFileSync(path, 'utf8'))
  if (!/^[A-Z]+:[A-Z0-9.]+$/.test(evidence.symbol ?? '')) throw Error('Invalid snapshot symbol')
  const raw = JSON.parse(readFileSync(`public/data/${evidence.symbol.replace(':', '-')}.json`, 'utf8'))
  const artifact = JSON.parse(readFileSync('public/data/intrinsic/v3.json', 'utf8'))
  const { rates } = readRates(process.cwd())
  console.log(JSON.stringify(replayReportingCurrency(raw, evidence, { rates, generatedAt: artifact.generatedAt }), null, 2))
}
