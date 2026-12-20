import { PRODUCTION_SIGNAL_RULE, meetsMarginThreshold } from '../lib/comparisonEligibility'

const URL = import.meta.env.BASE_URL + 'data/signals.json'
const CURRENCY = /^[A-Z]{3}$/

export function validateSignalArtifact (body) {
  if (!body || body.schemaVersion !== 1 || body.kind !== 'valueprobe-signal-policy') return false
  if (!body.policy || body.policy.id !== PRODUCTION_SIGNAL_RULE.id || body.policy.version !== PRODUCTION_SIGNAL_RULE.version) return false
  if (!body.summary || !Array.isArray(body.rows)) return false
  if (body.rows.length !== body.summary.signals) return false
  if (body.summary.pointEstimateAllowedSignals !== body.rows.length) return false
  const seen = new Set()
  return body.rows.every((row) => {
    if (!row || typeof row.symbol !== 'string' || seen.has(row.symbol)) return false
    seen.add(row.symbol)
    if (typeof row.priceDate !== 'string' || !row.priceDate || !CURRENCY.test(row.currency || '')) return false
    if (![row.price, row.v3Value, row.v4Value, row.anchorValue, row.v3Margin, row.v4Margin, row.anchoredMargin, row.marginOfSafetyPct].every(Number.isFinite)) return false
    if (row.anchorSource !== 'v4' || row.pointEstimateAllowed !== true || row.anchorValue !== row.v4Value || row.anchoredMargin !== row.v4Margin) return false
    if (!(row.price > 0 && row.v3Value > 0 && row.v4Value > 0)) return false
    if (row.v3Margin < PRODUCTION_SIGNAL_RULE.thresholds.v3Margin - 1e-9 || row.v4Margin < PRODUCTION_SIGNAL_RULE.thresholds.v4Margin - 1e-9) return false
    if (Math.abs(row.v3Margin - (row.v3Value - row.price) / row.v3Value) > 5e-5) return false
    if (Math.abs(row.v4Margin - (row.v4Value - row.price) / row.v4Value) > 5e-5) return false
    if (Math.abs(row.marginOfSafetyPct - ((row.v4Value - row.price) / row.v4Value) * 100) > 0.01) return false
    if (!meetsMarginThreshold(row.v3Value, row.price, PRODUCTION_SIGNAL_RULE.thresholds.v3Margin)) return false
    if (!meetsMarginThreshold(row.v4Value, row.price, PRODUCTION_SIGNAL_RULE.thresholds.v4Margin)) return false
    return true
  })
}

export async function getSignalArtifact () {
  const response = await fetch(URL, { cache: 'no-cache' })
  if (!response.ok) throw new Error('signal artifact HTTP ' + response.status)
  const body = await response.json()
  if (!validateSignalArtifact(body)) throw new Error('invalid signal artifact')
  return body
}

export const SIGNAL_DATA_URL = URL
