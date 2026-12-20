import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach } from 'vitest'
import { describe, expect, it } from 'vitest'
import {
  LEGACY_SIGNAL_POLICY_VERSION,
  SIGNAL_OUT,
  SIGNAL_POLICY_VERSION,
  buildSignalPolicy,
  verifySignalPolicy,
} from '../../scripts/signal-policy.mjs'
import {
  evaluateSignalEligibility,
  meetsMarginThreshold,
  PRODUCTION_SIGNAL_RULE,
} from '../../src/lib/comparisonEligibility'
import { validateSignalArtifact } from '../../src/api/signals.js'

const root = process.cwd()
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const baselineSignals = read('scripts/research/baseline-2026-12-20/files/public/data/signals.json')

describe('production V4.4 comparable signal policy artifact', () => {
  it('reproduces the 52-row intersection of the legacy 138 candidates and valid v4 comparability', () => {
    const built = buildSignalPolicy(root)
    expect(built.policy.id).toBe(PRODUCTION_SIGNAL_RULE.id)
    expect(built.policy.version).toBe(SIGNAL_POLICY_VERSION)
    expect(built.policy.parent.version).toBe('v4.3-both-margin-10')
    expect(built.summary).toMatchObject({
      universe: 1119, valued: 907, v3Positive: 220,
      signals: 52, pointEstimateAllowedSignals: 52, bothArmsComparableSignals: 52,
      legacyV43Signals: 138, legacyPointEstimateAllowedSignals: 88,
      removedFromLegacyV43: 86, addedVsLegacyV43: 0,
    })
    const legacy = new Set(baselineSignals.rows.map((row) => row.symbol))
    expect(built.rows.every((row) => legacy.has(row.symbol))).toBe(true)
    expect(built.rows).toHaveLength(52)
  })

  it('keeps the full-universe exclusion accounting conserved and explainable', () => {
    const built = buildSignalPolicy(root)
    const { primary, all, primaryTotal, eligible } = built.policy.exclusions
    expect(eligible).toBe(52)
    expect(primaryTotal).toBe(1119 - 52)
    expect(Object.values(primary).reduce((sum, count) => sum + count, 0)).toBe(primaryTotal)
    expect(primary).toMatchObject({
      V4_MODEL_STATUS_NOT_OK: 212,
      V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED: 297,
      V4_QUOTE_UNIT_UNVERIFIED: 256,
      V4_QUOTE_HISTORICAL: 10,
      V4_MARGIN_BELOW_THRESHOLD: 284,
      V3_MARGIN_BELOW_THRESHOLD: 8,
    })
    expect(all.V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED).toBeGreaterThanOrEqual(primary.V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED)
    expect(all.V4_QUOTE_UNIT_UNVERIFIED).toBeGreaterThanOrEqual(primary.V4_QUOTE_UNIT_UNVERIFIED)
    expect(built.legacyAccounting.removed).toHaveLength(86)
    expect(built.legacyAccounting.added).toEqual([])
    for (const row of built.legacyAccounting.removed) {
      expect(row.primaryReason).toBeTruthy()
      expect(row.reasons.length).toBeGreaterThan(0)
    }
    expect(built.legacyAccounting.removed.filter((row) => row.primaryReason === 'V4_QUOTE_UNIT_UNVERIFIED')).toHaveLength(36)
    expect(built.legacyAccounting.removed.filter((row) => row.primaryReason === 'V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED')).toHaveLength(50)
    expect(built.legacyAccounting.removed.filter((row) => row.reasons.includes('V4_QUOTE_HISTORICAL'))).toHaveLength(3)
  })

  it('keeps every signal row v4-anchored, comparable and above both 10% thresholds', () => {
    const built = buildSignalPolicy(root)
    const v3 = read('public/data/intrinsic/v3.json').entries
    const v4 = read('public/data/intrinsic/v4.json').entries
    let checked = 0
    for (const row of built.rows) {
      expect(row.anchorSource).toBe('v4')
      expect(row.anchorValue).toBe(row.v4Value)
      expect(row.anchoredMargin).toBe(row.v4Margin)
      expect(row.pointEstimateAllowed).toBe(true)
      expect(row.comparability).toBe('comparable')
      expect(row.priceDate).toBe(v4[row.symbol].priceDate)
      expect(row.price).toBe(v4[row.symbol].price)
      expect(row.currency).toBe(v4[row.symbol].inputs.currency)
      expect(meetsMarginThreshold(row.v3Value, row.price, 0.1)).toBe(true)
      expect(meetsMarginThreshold(row.v4Value, row.price, 0.1)).toBe(true)
      expect(row.v4Margin).toBeGreaterThanOrEqual(0.1)
      expect(row.v3Margin).toBeGreaterThanOrEqual(0.1)
      expect(row.marginOfSafetyPct).toBeCloseTo(v4[row.symbol].marginOfSafety, 6)
      expect(row.priceDate).toBe(v3[row.symbol].priceDate)
      expect(evaluateSignalEligibility({ v3Entry: v3[row.symbol], v4Entry: v4[row.symbol], symbol: row.symbol }).eligible).toBe(true)
      checked += 1
    }
    expect(checked).toBe(52)
  })

  it('replays the frozen V4.3 138-row artifact and V3 rollback snapshot byte-for-byte', () => {
    const legacy = buildSignalPolicy(root, LEGACY_SIGNAL_POLICY_VERSION)
    expect(legacy).toEqual(baselineSignals)
    expect(legacy.policy.version).toBe('v4.3-both-margin-10')
    expect(legacy.summary).toMatchObject({ signals: 138, pointEstimateAllowedSignals: 88, removedFromV3Positive: 82 })
    expect(legacy.rows.filter((row) => row.anchorSource === 'v3')).toHaveLength(50)
    const rollback = buildSignalPolicy(root, 'v3')
    expect(rollback).toEqual(read('scripts/research/v4-option3-v43-rollback-snapshot.json'))
    expect(rollback.summary).toMatchObject({ signals: 220, v3Positive: 220, removedFromV3Positive: 0 })
  })

  it('keeps the committed artifact byte-identical to a deterministic rebuild', () => {
    const committed = readFileSync(resolve(root, SIGNAL_OUT), 'utf8')
    expect(committed).toBe(JSON.stringify(buildSignalPolicy(root), null, 2) + '\n')
    expect(verifySignalPolicy(root)).toMatchObject({ ok: true })
  })

  it('runtime validator accepts the new artifact and rejects broken rows', () => {
    const built = buildSignalPolicy(root)
    expect(validateSignalArtifact(built)).toBe(true)
    expect(validateSignalArtifact({ ...built, summary: { ...built.summary, signals: built.summary.signals + 1 } })).toBe(false)
    expect(validateSignalArtifact({ ...built, policy: { ...built.policy, version: 'v4.3-both-margin-10' } })).toBe(false)
    const badAnchor = structuredClone(built)
    badAnchor.rows[0].anchorSource = 'v3'
    expect(validateSignalArtifact(badAnchor)).toBe(false)
    const badMargin = structuredClone(built)
    badMargin.rows[0].anchoredMargin = 0.05
    badMargin.rows[0].v4Margin = 0.05
    expect(validateSignalArtifact(badMargin)).toBe(false)
    const dup = structuredClone(built)
    dup.rows[1].symbol = dup.rows[0].symbol
    expect(validateSignalArtifact(dup)).toBe(false)
  })
})

const tempRoots = []
afterEach(() => { while (tempRoots.length) rmSync(tempRoots.pop(), { recursive: true, force: true }) })

function tamperedProductionRoot (mutateV4) {
  const dir = mkdtempSync(join(tmpdir(), 'v44-signal-policy-'))
  tempRoots.push(dir)
  mkdirSync(join(dir, 'public/data/intrinsic'), { recursive: true })
  copyFileSync(join(root, 'public/data/intrinsic/v3.json'), join(dir, 'public/data/intrinsic/v3.json'))
  const v4 = JSON.parse(readFileSync(join(root, 'public/data/intrinsic/v4.json'), 'utf8'))
  mutateV4(v4)
  writeFileSync(join(dir, 'public/data/intrinsic/v4.json'), JSON.stringify(v4))
  const baselineDir = join(dir, 'scripts/research/baseline-2026-12-20')
  mkdirSync(join(baselineDir, 'files/public/data'), { recursive: true })
  copyFileSync(join(root, 'scripts/research/baseline-2026-12-20/files/public/data/signals.json'), join(baselineDir, 'files/public/data/signals.json'))
  const bytes = readFileSync(join(baselineDir, 'files/public/data/signals.json'))
  writeFileSync(join(baselineDir, 'manifest.json'), JSON.stringify({
    schemaVersion: 1, baselineCommit: 'test', files: [{ path: 'public/data/signals.json', role: 'frozen-v43-production-signals', bytes: bytes.length, sha256: '816cb82d5dd2c6829020f60b8b87576e1d6eae0eb66a9c38797f4f823c05e67b' }],
  }))
  return dir
}

it('changes the production list when one v4 quote is tampered while the historical V4.3 replay stays fixed', () => {
  const original = buildSignalPolicy(root)
  const target = 'HKSE:00001'
  expect(original.rows.some((row) => row.symbol === target)).toBe(true)
  const dir = tamperedProductionRoot((v4) => {
    const entry = v4.entries[target]
    entry.price = Math.round((entry.value * 0.95) * 10000) / 10000
  })
  const changed = buildSignalPolicy(dir)
  expect(changed.summary.signals).toBe(original.summary.signals - 1)
  expect(changed.rows.some((row) => row.symbol === target)).toBe(false)
  expect(changed.legacyAccounting.removed.some((row) => row.symbol === target)).toBe(true)
  expect(changed.sources.baseline.inputsMatchBaseline).toBe(false)
  const legacy = buildSignalPolicy(root, LEGACY_SIGNAL_POLICY_VERSION)
  expect(legacy).toEqual(baselineSignals)
})

it('rejects a tampered frozen baseline archive', () => {
  const dir = tamperedProductionRoot(() => {})
  const file = join(dir, 'scripts/research/baseline-2026-12-20/files/public/data/signals.json')
  writeFileSync(file, readFileSync(file, 'utf8').replace('"signals": 138', '"signals": 139'))
  expect(() => buildSignalPolicy(dir)).toThrow(/Baseline archive bytes do not match manifest/)
})
