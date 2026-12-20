import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SIGNAL_OUT, SIGNAL_POLICY_VERSION, buildSignalPolicy, verifySignalPolicy } from '../../scripts/signal-policy.mjs'
import { validateSignalArtifact } from '../../src/api/signals.js'

const root = process.cwd()
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))

describe('production signal policy artifact', () => {
  it('reproduces the sealed 138-signal snapshot exactly by symbol and counts', () => {
    const built = buildSignalPolicy(root)
    const sealed = read('scripts/research/v4-option3-v43-shadow-snapshot-2026-12-13.json')
    expect(built.policy.version).toBe(SIGNAL_POLICY_VERSION)
    expect(built.summary).toMatchObject({ universe: 1119, valued: 907, v3Positive: 220, signals: 138, pointEstimateAllowedSignals: 88 })
    expect(built.rows.map((row) => row.symbol)).toEqual(sealed.rows.map((row) => row.symbol).sort((a, b) => a.localeCompare(b)))
    expect(new Set(built.rows.map((row) => row.symbol))).toEqual(new Set(sealed.rows.map((row) => row.symbol)))
    for (const row of built.rows) expect(row.pointEstimateAllowed).toBe(sealed.rows.find((s) => s.symbol === row.symbol).pointEstimateAllowed)
  })

  it('enforces both 10% margins on every signal', () => {
    const built = buildSignalPolicy(root)
    expect(built.rows.length).toBeGreaterThan(0)
    for (const row of built.rows) {
      expect((row.v3Value - row.price) / row.v3Value).toBeGreaterThanOrEqual(0.1 - 1e-12)
      const anchor = row.pointEstimateAllowed ? row.v4Value : row.v3Value
      expect(anchor).toBe(row.anchorValue)
      expect((anchor - row.price) / anchor).toBeGreaterThanOrEqual(0.1 - 1e-12)
    }
  })

  it('can build the V3 rollback set with all 220 baseline signals', () => {
    const rollback = buildSignalPolicy(root, 'v3')
    expect(rollback.policy.id).toBe('V3-positive')
    expect(rollback.summary).toMatchObject({ signals: 220, v3Positive: 220, removedFromV3Positive: 0 })
    expect(rollback.rows.every((row) => row.v3Value > row.price)).toBe(true)
  })

  it('keeps the committed artifact byte-identical to a deterministic rebuild', () => {
    const committed = readFileSync(resolve(root, SIGNAL_OUT), 'utf8')
    expect(committed).toBe(JSON.stringify(buildSignalPolicy(root), null, 2) + '\n')
    expect(verifySignalPolicy(root)).toMatchObject({ ok: true })
  })

  it('runtime validator accepts the generated artifact and rejects a mismatched row count', () => {
    const built = buildSignalPolicy(root)
    expect(validateSignalArtifact(built)).toBe(true)
    expect(validateSignalArtifact({ ...built, summary: { ...built.summary, signals: built.summary.signals + 1 } })).toBe(false)
  })
})
