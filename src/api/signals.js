const URL = import.meta.env.BASE_URL + 'data/signals.json'

export function validateSignalArtifact (body) {
  if (!body || body.schemaVersion !== 1 || body.kind !== 'valueprobe-signal-policy') return false
  if (!body.policy || typeof body.policy.version !== 'string' || !body.summary || !Array.isArray(body.rows)) return false
  if (body.rows.length !== body.summary.signals) return false
  return body.rows.every((row) => typeof row.symbol === 'string' && Number.isFinite(row.price) && Number.isFinite(row.v3Value) &&
    Number.isFinite(row.anchorValue) && Number.isFinite(row.v3Margin) && Number.isFinite(row.anchoredMargin))
}

export async function getSignalArtifact () {
  const response = await fetch(URL, { cache: 'no-cache' })
  if (!response.ok) throw new Error('signal artifact HTTP ' + response.status)
  const body = await response.json()
  if (!validateSignalArtifact(body)) throw new Error('invalid signal artifact')
  return body
}

export const SIGNAL_DATA_URL = URL
