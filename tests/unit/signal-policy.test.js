import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach } from 'vitest'
import { describe, expect, it } from 'vitest'
import {
  CORRECTED_ROLLBACK_SNAPSHOT,
  LEGACY_SIGNAL_POLICY_VERSION,
  ROLLBACK_SNAPSHOT,
  SIGNAL_OUT,
  SIGNAL_POLICY_VERSION,
  buildSignalPolicy,
  computeComparableSignalPolicy,
  pauseSignalPolicy,
  verifySignalPolicy,
} from '../../scripts/signal-policy.mjs'
import { MANIFEST_PATH } from '../../scripts/lib/policy-artifact.mjs'
import { PUBLISH_PATH, isPublishReady } from '../../scripts/lib/publish-gate.mjs'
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
  it('reproduces the current valid-v4 set and accounts for every change from the legacy list', () => {
    const built = buildSignalPolicy(root)
    expect(built.policy.id).toBe(PRODUCTION_SIGNAL_RULE.id)
    expect(built.policy.version).toBe(SIGNAL_POLICY_VERSION)
    expect(built.policy.parent.version).toBe('v4.3-both-margin-10')
    const legacy = new Set(baselineSignals.rows.map((row) => row.symbol))
    const current = new Set(built.rows.map((row) => row.symbol))
    const added = built.rows.map((row) => row.symbol).filter((symbol) => !legacy.has(symbol)).sort()
    const removed = baselineSignals.rows.map((row) => row.symbol).filter((symbol) => !current.has(symbol)).sort()
    expect(built.summary).toMatchObject({
      signals: built.rows.length,
      pointEstimateAllowedSignals: built.rows.length,
      bothArmsComparableSignals: built.rows.length,
      legacyV43Signals: baselineSignals.summary.signals,
      legacyPointEstimateAllowedSignals: baselineSignals.summary.pointEstimateAllowedSignals,
      removedFromLegacyV43: removed.length,
      addedVsLegacyV43: added.length,
    })
    expect(built.summary.removedFromV3Positive).toBe(built.summary.v3Positive - built.rows.length)
    expect([...built.legacyAccounting.added].sort()).toEqual(added)
    expect(built.legacyAccounting.removed.map((row) => row.symbol).sort()).toEqual(removed)
  })

  it('keeps the full-universe exclusion accounting conserved and explainable', () => {
    const built = buildSignalPolicy(root)
    const { primary, all, primaryTotal, eligible } = built.policy.exclusions
    expect(eligible).toBe(built.rows.length)
    expect(primaryTotal).toBe(built.summary.universe - eligible)
    expect(Object.values(primary).reduce((sum, count) => sum + count, 0)).toBe(primaryTotal)
    for (const [reason, count] of Object.entries(primary)) {
      expect(count).toBeGreaterThanOrEqual(0)
      expect(all[reason]).toBeGreaterThanOrEqual(count)
    }
    for (const count of Object.values(all)) expect(count).toBeGreaterThanOrEqual(0)
    const current = new Set(built.rows.map((row) => row.symbol))
    const legacy = new Set(baselineSignals.rows.map((row) => row.symbol))
    const removed = baselineSignals.rows.filter((row) => !current.has(row.symbol)).map((row) => row.symbol).sort()
    const added = built.rows.filter((row) => !legacy.has(row.symbol)).map((row) => row.symbol).sort()
    expect(built.legacyAccounting.removed.map((row) => row.symbol).sort()).toEqual(removed)
    expect([...built.legacyAccounting.added].sort()).toEqual(added)
    for (const row of built.legacyAccounting.removed) {
      expect(row.primaryReason).toBeTruthy()
      expect(row.reasons.length).toBeGreaterThan(0)
    }
  })

  it('keeps every signal row v4-anchored, comparable and above both 10% thresholds', () => {
    const built = buildSignalPolicy(root)
    const v3 = read('public/data/intrinsic/v3-current.json').entries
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
    expect(checked).toBe(built.rows.length)
    expect(checked).toBe(built.summary.signals)
  })

  it('replays the frozen V4.3 138-row artifact and the corrected, parent-tagged V3 rollback snapshot', () => {
    const legacy = buildSignalPolicy(root, LEGACY_SIGNAL_POLICY_VERSION)
    expect(legacy).toEqual(baselineSignals)
    expect(legacy.policy.version).toBe('v4.3-both-margin-10')
    expect(legacy.summary).toMatchObject({ signals: 138, pointEstimateAllowedSignals: 88, removedFromV3Positive: 82 })
    expect(legacy.rows.filter((row) => row.anchorSource === 'v3')).toHaveLength(50)
    const stale = read(ROLLBACK_SNAPSHOT)
    const rollback = buildSignalPolicy(root, 'v3')
    expect(rollback).toEqual(read(CORRECTED_ROLLBACK_SNAPSHOT))
    expect(rollback.policy).toMatchObject({ id: 'V3-positive-corrected', version: 'v3-corrected-1', parentVersion: 'v3' })
    expect(rollback.summary).toMatchObject({ signals: 220, v3Positive: 220, removedFromV3Positive: 0 })
    expect(rollback.correction).toMatchObject({ originalFile: ROLLBACK_SNAPSHOT, originalRowsWithChangedMargin: 151 })
    const oldSha = createHash('sha256').update(readFileSync(resolve(root, ROLLBACK_SNAPSHOT))).digest('hex')
    expect(rollback.correction.originalSha256).toBe(oldSha)
    expect(rollback.rows).toHaveLength(220)
    expect(rollback.rows.every((row) => row.anchorValue === row.v3Value && row.anchorSource === 'v3' && row.anchoredMargin === row.v3Margin)).toBe(true)
    expect(rollback.rows.every((row) => Math.abs(row.anchoredMargin - (row.anchorValue - row.price) / row.anchorValue) < 5e-5)).toBe(true)
    const mismatched = stale.rows.filter((row) => Math.abs(row.anchoredMargin - (row.anchorValue - row.price) / row.anchorValue) >= 5e-5)
    expect(mismatched).toHaveLength(151)
    const changed = stale.rows.filter((row, index) => JSON.stringify(row) !== JSON.stringify(rollback.rows[index]))
    expect(changed).toHaveLength(151)
    for (let index = 0; index < stale.rows.length; index += 1) {
      const { anchoredMargin: oldMargin, ...oldRest } = stale.rows[index]
      const { anchoredMargin: newMargin, ...newRest } = rollback.rows[index]
      expect(newRest).toEqual(oldRest)
      if (oldMargin !== newMargin) expect(rollback.rows[index].anchoredMargin).toBe(rollback.rows[index].v3Margin)
    }
    expect(stale.rows.find((row) => row.symbol === 'HKSE:00001')).toMatchObject({
      price: 65.25, v3Value: 98.56, anchorValue: 98.56, anchorSource: 'v3', v3Margin: 0.338, anchoredMargin: 0.2071,
    })
    expect(rollback.rows.find((row) => row.symbol === 'HKSE:00001').anchoredMargin).toBe(0.338)
  })

  it('keeps the committed paused artifact bound to the deterministic active rebuild', () => {
    const committedText = readFileSync(resolve(root, SIGNAL_OUT), 'utf8')
    const committed = JSON.parse(committedText)
    const rebuilt = buildSignalPolicy(root)
    if (committed.state === 'paused') {
      const { sha256, ...last } = committed.lastQualified
      expect(last).toEqual(rebuilt)
      expect(sha256).toBe(createHash('sha256').update(JSON.stringify(rebuilt, null, 2) + '\n').digest('hex'))
    } else {
      expect(committedText).toBe(JSON.stringify(rebuilt, null, 2) + '\n')
    }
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

  it('pauses screening reversibly while keeping only the last qualified list as reference', () => {
    const active = buildSignalPolicy(root)
    const paused = pauseSignalPolicy(active, '2026-12-20T00:00:00.000Z')
    expect(paused.state).toBe('paused')
    expect(paused.rows).toEqual([])
    expect(paused.summary).toMatchObject({ signals: 0, pointEstimateAllowedSignals: 0, bothArmsComparableSignals: 0, retainedSignals: active.rows.length })
    expect(paused.lastQualified.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(paused.lastQualified.rows).toHaveLength(active.rows.length)
    expect(validateSignalArtifact(paused)).toBe(true)
    expect(pauseSignalPolicy(paused)).toEqual(paused)
    const badRow = structuredClone(paused)
    badRow.lastQualified.rows[0].v4Margin = 0.05
    expect(validateSignalArtifact(badRow)).toBe(false)
    const badRetained = structuredClone(paused)
    badRetained.summary.retainedSignals = paused.lastQualified.rows.length + 1
    expect(validateSignalArtifact(badRetained)).toBe(false)
    const extraRow = structuredClone(paused)
    extraRow.rows = [active.rows[0]]
    expect(validateSignalArtifact(extraRow)).toBe(false)
    expect(validateSignalArtifact({ ...active, state: 'unknown' })).toBe(false)
  })

  it('switches active and paused states with one shared CLI selector and is idempotent', () => {
    const dir = mkdtempSync(join(tmpdir(), 'v44-signal-state-'))
    tempRoots.push(dir)
    cpSync(resolve(root, 'public/data'), join(dir, 'public/data'), { recursive: true })
    cpSync(resolve(root, 'scripts/research/baseline-2026-12-20'), join(dir, 'scripts/research/baseline-2026-12-20'), { recursive: true })
    copyFileSync(resolve(root, 'scripts/watchlist.json'), join(dir, 'scripts/watchlist.json'))
    const select = (state) => JSON.parse(execFileSync(process.execPath, [resolve(root, 'scripts/signal-policy.mjs'), '--select', state], { cwd: dir, encoding: 'utf8' }))
    const releaseReady = (signalText) => {
      const artifact = JSON.parse(readFileSync(join(dir, 'public/data/intrinsic/v4.json'), 'utf8'))
      const manifest = JSON.parse(readFileSync(join(dir, MANIFEST_PATH), 'utf8'))
      const publish = JSON.parse(readFileSync(join(dir, PUBLISH_PATH), 'utf8'))
      expect(manifest.files.find((file) => file.name === 'signals.json')).toEqual({
        name: 'signals.json', bytes: Buffer.byteLength(signalText), sha256: createHash('sha256').update(signalText).digest('hex'),
      })
      expect(isPublishReady(publish, artifact, manifest)).toBe(true)
      return publish
    }
    const initial = JSON.parse(readFileSync(join(dir, SIGNAL_OUT), 'utf8'))
    const initialPublish = JSON.parse(readFileSync(join(dir, PUBLISH_PATH), 'utf8'))
    if (initial.state === 'paused') expect(select('active')).toMatchObject({ state: 'active', changed: true, metadataChanged: true })
    const activeText = readFileSync(join(dir, SIGNAL_OUT), 'utf8')
    const activeArtifact = JSON.parse(activeText)
    expect(activeArtifact.summary.signals).toBe(activeArtifact.rows.length)
    const activePublish = releaseReady(activeText)
    if (initial.state === 'paused') expect(activePublish.previousBatch).toBe(initialPublish.batch)
    expect(select('paused')).toMatchObject({ state: 'paused', changed: true, metadataChanged: true })
    const pausedText = readFileSync(join(dir, SIGNAL_OUT), 'utf8')
    expect(JSON.parse(pausedText)).toMatchObject({ state: 'paused', summary: { signals: 0, retainedSignals: activeArtifact.rows.length } })
    const pausedPublish = releaseReady(pausedText)
    expect(pausedPublish.previousBatch).toBe(activePublish.batch)
    expect(select('paused')).toMatchObject({ changed: false, metadataChanged: false })
    expect(readFileSync(join(dir, SIGNAL_OUT), 'utf8')).toBe(pausedText)
    expect(verifySignalPolicy(dir)).toMatchObject({ ok: true, state: 'paused' })
    expect(select('active')).toMatchObject({ state: 'active', changed: true })
    expect(readFileSync(join(dir, SIGNAL_OUT), 'utf8')).toBe(activeText)
    expect(select('active')).toMatchObject({ changed: false, metadataChanged: false })
    expect(verifySignalPolicy(dir)).toMatchObject({ ok: true, state: 'active' })
  })
})

const tempRoots = []
afterEach(() => { while (tempRoots.length) rmSync(tempRoots.pop(), { recursive: true, force: true }) })

function tamperedProductionRoot (mutateV4) {
  const dir = mkdtempSync(join(tmpdir(), 'v44-signal-policy-'))
  tempRoots.push(dir)
  mkdirSync(join(dir, 'public/data/intrinsic'), { recursive: true })
  copyFileSync(join(root, 'public/data/intrinsic/v3.json'), join(dir, 'public/data/intrinsic/v3.json'))
  copyFileSync(join(root, 'public/data/intrinsic/v3-current.json'), join(dir, 'public/data/intrinsic/v3-current.json'))
  const v4 = JSON.parse(readFileSync(join(root, 'public/data/intrinsic/v4.json'), 'utf8'))
  mutateV4(v4)
  writeFileSync(join(dir, 'public/data/intrinsic/v4.json'), JSON.stringify(v4))
  const baselineDir = join(dir, 'scripts/research/baseline-2026-12-20')
  mkdirSync(join(baselineDir, 'files/public/data'), { recursive: true })
  mkdirSync(join(baselineDir, 'files/public/data/intrinsic'), { recursive: true })
  copyFileSync(join(root, 'scripts/research/baseline-2026-12-20/files/public/data/signals.json'), join(baselineDir, 'files/public/data/signals.json'))
  copyFileSync(join(root, 'scripts/research/baseline-2026-12-20/files/public/data/intrinsic/v3.json'), join(baselineDir, 'files/public/data/intrinsic/v3.json'))
  const bytes = readFileSync(join(baselineDir, 'files/public/data/signals.json'))
  const v3Bytes = readFileSync(join(baselineDir, 'files/public/data/intrinsic/v3.json'))
  writeFileSync(join(baselineDir, 'manifest.json'), JSON.stringify({
    schemaVersion: 1, baselineCommit: 'test', files: [
      { path: 'public/data/signals.json', role: 'frozen-v43-production-signals', bytes: bytes.length, sha256: '816cb82d5dd2c6829020f60b8b87576e1d6eae0eb66a9c38797f4f823c05e67b' },
      { path: 'public/data/intrinsic/v3.json', role: 'frozen-v3', bytes: v3Bytes.length, sha256: createHash('sha256').update(v3Bytes).digest('hex') },
    ],
  }))
  return dir
}

it('computes from in-memory entries, an explicit rule and shared batch metadata without a repository root', () => {
  const built = buildSignalPolicy(root)
  const v3 = read('public/data/intrinsic/v3-current.json')
  const v4 = read('public/data/intrinsic/v4.json')
  const legacy = read('scripts/research/baseline-2026-12-20/files/public/data/signals.json')
  const batch = { generatedAt: v4.generatedAt, sources: built.sources }
  const computed = computeComparableSignalPolicy({ v3, v4, legacy, batch, rule: PRODUCTION_SIGNAL_RULE })
  expect(computed).toEqual(built)
  expect(computed.generatedAt).toBe(v4.generatedAt)

  const legacySymbols = new Set(legacy.rows.map((row) => row.symbol))
  const target = built.rows.find((row) => legacySymbols.has(row.symbol)).symbol
  const missing = structuredClone(v4)
  delete missing.entries[target].price
  const excluded = computeComparableSignalPolicy({ v3, v4: missing, legacy, batch, rule: PRODUCTION_SIGNAL_RULE })
  expect(excluded.summary.valued).toBe(built.summary.valued)
  expect(excluded.summary.signals).toBe(built.summary.signals - 1)
  expect(excluded.policy.exclusions.primary.V4_QUOTE_PRICE_MISSING).toBe((built.policy.exclusions.primary.V4_QUOTE_PRICE_MISSING ?? 0) + 1)
  expect(excluded.legacyAccounting.removed.find((row) => row.symbol === target)).toMatchObject({ primaryReason: 'V4_QUOTE_PRICE_MISSING' })

  const strictRule = { ...PRODUCTION_SIGNAL_RULE, id: 'test-strict-rule', version: 'test-strict-1', thresholds: { v3Margin: 0.5, v4Margin: 0.5 } }
  const strict = computeComparableSignalPolicy({ v3, v4, legacy, batch, rule: strictRule })
  expect(strict.policy).toMatchObject({ id: 'test-strict-rule', version: 'test-strict-1', thresholds: { v3Margin: 0.5, v4Margin: 0.5 } })
  expect(strict.rows.length).toBeLessThan(built.rows.length)
  expect(strict.rows.length).toBe(strict.summary.signals)
  expect(strict.policy.exclusions.all.V4_MARGIN_BELOW_THRESHOLD).toBeGreaterThan(built.policy.exclusions.all.V4_MARGIN_BELOW_THRESHOLD)
  expect(strict.policy.exclusions.eligible).toBe(strict.rows.length)
  expect(strict.legacyAccounting.removed.length + strict.rows.length).toBe(legacy.summary.signals)
})

it('changes the production list when one v4 quote is tampered while the historical V4.3 replay stays fixed', () => {
  const original = buildSignalPolicy(root)
  const legacySymbols = new Set(baselineSignals.rows.map((row) => row.symbol))
  const target = original.rows.find((row) => legacySymbols.has(row.symbol)).symbol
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
