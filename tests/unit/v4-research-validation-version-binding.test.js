import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { POLICY_V4_HASH } from '../../src/lib/policy'
import {
  CURRENT_POLICY_DIAGNOSTIC_PATH, HISTORICAL_VALIDATION_POLICY_SHA256, HISTORICAL_VALIDATION_REPORT_PATH,
  frozenPublishedValues, readFrozenPolicyReplay,
} from '../../scripts/research/v4-research-validation-history.mjs'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const historicalBytes = readFileSync(HISTORICAL_VALIDATION_REPORT_PATH)
const historical = JSON.parse(historicalBytes.toString('utf8'))
const frozen = readFrozenPolicyReplay()
const diagnostic = JSON.parse(readFileSync(CURRENT_POLICY_DIAGNOSTIC_PATH, 'utf8'))
const holdoutRows = historical.finalHoldout.tenYearSafetyMargin.securities
const row = (ticker) => holdoutRows.find((entry) => entry.ticker === ticker)

describe('v4 research validation version binding', () => {
  it('binds the historical report to the frozen bfd058cf policy, not the current policy', () => {
    expect(HISTORICAL_VALIDATION_POLICY_SHA256).toBe('bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5')
    expect(historical.releaseCandidatePolicySha256).toBe(HISTORICAL_VALIDATION_POLICY_SHA256)
    expect(historical.releaseCandidatePolicySha256).not.toBe(POLICY_V4_HASH)
    expect(frozen.frozen.policySha256).toBe(HISTORICAL_VALIDATION_POLICY_SHA256)
    expect(Object.keys(frozen.frozen.values)).toHaveLength(36)
  })

  it('holds the old holdout values (YHOO 3.54, WDC 10.73) and freezes them for replay', () => {
    expect(frozen.frozen.values['1011006'].value).toBe(3.54)
    expect(frozen.frozen.values['106040'].value).toBe(10.73)
    expect(row('YHOO').symmetricBlend.fairValue).toBe(3.54)
    expect(row('WDC').symmetricBlend.fairValue).toBe(10.73)
    const values = frozenPublishedValues(frozen.frozen)
    expect(values.get(1011006)).toMatchObject({ status: 'ok', value: 3.54 })
    expect(values.get(106040)).toMatchObject({ status: 'ok', value: 10.73 })
  })

  it('stores the current-policy diagnostic separately with its own policy hash', () => {
    expect(diagnostic.role).toBe('v4-research-validation-current-policy-diagnostic')
    expect(diagnostic.evidenceUse).toBe('diagnostic-only')
    expect(diagnostic.confirmatory).toBe(false)
    expect(diagnostic.publicClaimEffect).toBe('none')
    expect(diagnostic.currentPolicySha256).toBe(POLICY_V4_HASH)
    expect(diagnostic.historicalReport.policySha256).toBe(HISTORICAL_VALIDATION_POLICY_SHA256)
    expect(diagnostic.historicalReport.sha256).toBe(sha256(historicalBytes))
    expect(diagnostic.frozenPolicyReplay.sha256).toBe(frozen.sha256)
    expect(diagnostic.currentPolicySha256).not.toBe(diagnostic.historicalReport.policySha256)
  })

  it('records only the holdout values the current policy would change', () => {
    const changes = diagnostic.changedHoldoutValues
    expect(changes).toHaveLength(4)
    expect(changes).toContainEqual({ cik: 1011006, ticker: 'YHOO', field: 'symmetricBlend.fairValue', historical: 3.54, current: 3.58 })
    expect(changes).toContainEqual({ cik: 106040, ticker: 'WDC', field: 'symmetricBlend.fairValue', historical: 10.73, current: 15.26 })
    expect(changes.filter((change) => change.ticker === 'YHOO')).toHaveLength(2)
    expect(changes.filter((change) => change.ticker === 'WDC')).toHaveLength(2)
    expect(diagnostic.changedHoldoutValueCount).toBe(4)
  })

  it('never lets the historical report carry the current-policy values', () => {
    expect(historical.finalHoldout.tenYearSafetyMargin.securities.some((entry) => entry.symmetricBlend.fairValue === 15.26)).toBe(false)
    expect(historical.finalHoldout.tenYearSafetyMargin.securities.some((entry) => entry.symmetricBlend.fairValue === 3.58)).toBe(false)
    expect(sha256(historicalBytes)).toBe(diagnostic.historicalReport.sha256)
  })
})
