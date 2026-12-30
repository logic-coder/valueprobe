import { PRODUCTION_SIGNAL_RULE, meetsMarginThreshold } from './comparisonEligibility'
import { PAUSED_SIGNAL_POLICY_ID, PAUSED_SIGNAL_POLICY_VERSION, SIGNAL_ARTIFACT_STATE } from './signalPolicyState'

const CURRENCY = /^[A-Z]{3}$/

export function validateActiveSignalArtifact (body) {
  if (!body || body.schemaVersion !== 1 || body.kind !== 'valueprobe-signal-policy' || body.state !== SIGNAL_ARTIFACT_STATE.ACTIVE) return false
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

export function validatePausedSignalArtifact (body) {
  if (!body || body.schemaVersion !== 1 || body.kind !== 'valueprobe-signal-policy' || body.state !== SIGNAL_ARTIFACT_STATE.PAUSED) return false
  if (body.policy?.id !== PAUSED_SIGNAL_POLICY_ID || body.policy?.version !== PAUSED_SIGNAL_POLICY_VERSION) return false
  if (!Array.isArray(body.rows) || body.rows.length !== 0 || !body.summary) return false
  if (body.summary.signals !== 0 || body.summary.pointEstimateAllowedSignals !== 0 || body.summary.bothArmsComparableSignals !== 0) return false
  const last = body.lastQualified
  if (!last || typeof last.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(last.sha256)) return false
  if (!validateActiveSignalArtifact(last)) return false
  if (body.reference?.kind !== 'recomputed-reference' || body.reference?.notApprovalRecord !== true) return false
  if (body.reference?.generatedAt !== last.generatedAt) return false
  if (body.summary.retainedSignals !== last.rows.length) return false
  for (const [key, value] of Object.entries(last.summary)) {
    const retained = ['signals', 'pointEstimateAllowedSignals', 'bothArmsComparableSignals'].includes(key) ? 0 : value
    if (body.summary[key] !== retained) return false
  }
  if (typeof body.pausedAt !== 'string' || Number.isNaN(Date.parse(body.pausedAt))) return false
  return true
}

export function validateSignalArtifact (body) {
  return validateActiveSignalArtifact(body) || validatePausedSignalArtifact(body)
}
