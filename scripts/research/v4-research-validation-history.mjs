import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// The committed research-validation report is bound to the frozen bfd058cf
// policy. Its holdout values must be replayed with the same frozen values, not
// with whatever policy the working tree currently holds. Current-policy results
// belong in a separate diagnostic so the two evidence sets are never mixed.
export const HISTORICAL_VALIDATION_POLICY_SHA256 = 'bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5'
export const FROZEN_POLICY_REPLAY_PATH = 'scripts/research/v4-evidence/v4-research-validation-frozen-policy-bfd058cf.json'
export const HISTORICAL_VALIDATION_REPORT_PATH = 'public/research/v4-research-validation.json'
export const CURRENT_POLICY_DIAGNOSTIC_PATH = 'docs/evidence/v4-research-validation-current-policy-diagnostic-2026-12-29.json'
export const HISTORICAL_VALIDATION_GENERATED_AT = '2026-12-29'

export function readFrozenPolicyReplay (root = process.cwd()) {
  const bytes = readFileSync(resolve(root, FROZEN_POLICY_REPLAY_PATH))
  const frozen = JSON.parse(bytes.toString('utf8'))
  assert.equal(frozen.role, 'v4-research-validation-frozen-policy-replay')
  assert.equal(frozen.policySha256, HISTORICAL_VALIDATION_POLICY_SHA256)
  assert.ok(frozen.values && typeof frozen.values === 'object' && Object.keys(frozen.values).length > 0)
  return { frozen, sha256: createHash('sha256').update(bytes).digest('hex') }
}

export function frozenPublishedValues (frozen) {
  const values = new Map()
  for (const [cik, value] of Object.entries(frozen.values)) {
    values.set(Number(cik), {
      status: value.status,
      value: value.value,
      marginOfSafety: value.marginOfSafety,
      inputs: value.inputs,
      warnings: value.warnings,
      reasons: value.reasons,
    })
  }
  return values
}

// Which holdout values would change if the sealed holdout were rescored by the
// current policy? Diagnostic only; the historical report is never rewritten.
export function holdoutValueChanges (historicalReport, currentReport) {
  const rows = (report) => new Map(((report?.finalHoldout?.tenYearSafetyMargin?.securities) ?? []).map((row) => [Number(row.cik), row]))
  const oldRows = rows(historicalReport)
  const newRows = rows(currentReport)
  const fields = ['outputStatus', 'fairValue', 'modelValue', 'quoteComparable', 'comparability', 'signal', 'signalMargin']
  const changes = []
  for (const [cik, oldRow] of oldRows) {
    const newRow = newRows.get(cik)
    if (!newRow) continue
    for (const field of fields) {
      const before = oldRow.symmetricBlend?.[field] ?? null
      const after = newRow.symmetricBlend?.[field] ?? null
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        changes.push({ cik, ticker: oldRow.ticker, field: 'symmetricBlend.' + field, historical: before, current: after })
      }
    }
  }
  return changes
}
