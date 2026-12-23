import { describe, expect, it } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { buildArtifacts } from '../../scripts/lib/policy-artifact.mjs'
import { buildCurrentV3Artifact, buildSignalArtifactForBatch } from '../../scripts/lib/signal-batch.mjs'
import { buildSignalPolicy, CURRENT_V3_OUT, SIGNAL_MANIFEST_EXTRAS, SIGNAL_OUT, pauseSignalPolicy, selectSignalArtifact, signalArtifactSha256, signalArtifactText, verifySignalPolicy } from '../../scripts/signal-policy.mjs'

const readJson = (root, path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const writeJson = (root, path, value) => writeFileSync(resolve(root, path), JSON.stringify(value, null, 2) + '\n')
const fixture = () => {
  const root = mkdtempSync(resolve(tmpdir(), 'valueprobe-signal-batch-'))
  cpSync('public/data', resolve(root, 'public/data'), { recursive: true })
  cpSync('scripts/research/baseline-2026-12-20', resolve(root, 'scripts/research/baseline-2026-12-20'), { recursive: true })
  cpSync('scripts/watchlist.json', resolve(root, 'scripts/watchlist.json'))
  return root
}
const changePrice = (root) => {
  const path = 'public/data/NYSE-ANF.json'
  const snapshot = readJson(root, path)
  snapshot.price = '$100.00'
  writeJson(root, path, snapshot)
}
const buildBatch = (root, generatedAt, previous) => {
  const v4 = buildArtifacts({ root, generatedAt })
  if (v4.problems.length) throw new Error(v4.problems.join('\n'))
  const v3 = buildCurrentV3Artifact({ root, generatedAt })
  const selected = buildSignalArtifactForBatch({ root, v3: v3.artifact, v4: v4.artifact, previous })
  return { v4: v4.artifact, v3, ...selected }
}

describe('staged snapshot signal batch', () => {
  it('derives both arms, margins and the selected download from one changed quote batch', () => {
    const root = fixture()
    try {
      const committedSignals = readJson(root, SIGNAL_OUT)
      const oldSignals = committedSignals.state === 'paused' ? buildSignalPolicy(root) : committedSignals
      if (committedSignals.state === 'paused') writeFileSync(resolve(root, SIGNAL_OUT), signalArtifactText(oldSignals))
      const prior = readJson(root, 'public/data/intrinsic/v4.json')
      changePrice(root)
      const batch = buildBatch(root, prior.generatedAt, oldSignals)
      const oldRow = oldSignals.rows.find(row => row.symbol === 'NYSE:ANF')
      const row = batch.active.rows.find(item => item.symbol === 'NYSE:ANF')
      expect(row.price).toBe(100)
      expect(row.price).not.toBe(oldRow.price)
      expect(row.v3Margin).toBeCloseTo(0.559, 4)
      expect(row.v4Margin).toBeCloseTo(0.5633, 4)
      expect(row.anchoredMargin).toBe(row.v4Margin)
      expect(row.anchorValue).toBe(row.v4Value)
      expect(batch.active.generatedAt).toBe(prior.generatedAt)
      expect(batch.v3.artifact.generatedAt).toBe(batch.v4.generatedAt)
      expect(batch.v3.artifact.rates).toEqual(batch.v4.rates)
      expect(batch.active.sources.batch).toEqual({ sameGeneratedAt: true, sameRates: true, currentV3Comparator: true })
      expect(batch.active.sources.v3.sha256).toBe(signalArtifactSha256(batch.v3.artifact))
      expect(batch.active.sources.v4.sha256).toBe(signalArtifactSha256(batch.v4))
      expect(batch.active.sources.baseline.inputsMatchBaseline).toBe(false)
      expect(batch.selected.state).toBe('active')
      expect(batch.sha256).toBe(signalArtifactSha256(batch.active))

      // New artifacts with the old released list is the current snapshot + old signals fault.
      writeJson(root, 'public/data/intrinsic/v4.json', batch.v4)
      writeFileSync(resolve(root, CURRENT_V3_OUT), batch.v3.text)
      expect(verifySignalPolicy(root)).toMatchObject({ ok: false, reason: 'committed signal artifact differs from deterministic rebuild' })
      writeFileSync(resolve(root, SIGNAL_OUT), batch.text)
      expect(verifySignalPolicy(root)).toMatchObject({ ok: true, state: 'active', summary: { signals: batch.active.rows.length } })

      const complete = buildArtifacts({ root, generatedAt: prior.generatedAt, extraManifestFiles: SIGNAL_MANIFEST_EXTRAS })
      expect(complete.problems).toEqual([])
      expect(complete.manifest.files.find(file => file.name === 'signals.json').sha256).toBe(batch.sha256)
      expect(complete.manifest.files.find(file => file.name === 'intrinsic/v3-current.json').sha256).toBe(signalArtifactSha256(batch.v3.artifact))
      writeJson(root, 'public/data/manifest.json', complete.manifest)
      expect(verifySignalPolicy(root).ok).toBe(true)
    } finally { rmSync(root, { recursive: true, force: true }) }
  })

  it('keeps the pause through a refresh, replaces its retained list, and restores byte-exactly', () => {
    const root = fixture()
    try {
      const committedSignals = readJson(root, SIGNAL_OUT)
      const previous = committedSignals.state === 'paused' ? buildSignalPolicy(root) : committedSignals
      const pausedAt = '2026-12-20T08:00:00.000Z'
      const paused = pauseSignalPolicy(previous, pausedAt)
      const prior = readJson(root, 'public/data/intrinsic/v4.json')
      changePrice(root)
      const batch = buildBatch(root, prior.generatedAt, paused)
      expect(batch.selected.state).toBe('paused')
      expect(batch.selected.pausedAt).toBe(pausedAt)
      expect(batch.selected.rows).toEqual([])
      expect(batch.selected.summary.signals).toBe(0)
      expect(batch.selected.summary.retainedSignals).toBe(batch.active.rows.length)
      expect(batch.selected.lastQualified.sha256).toBe(signalArtifactSha256(batch.active))
      expect(batch.selected.lastQualified.rows.find(row => row.symbol === 'NYSE:ANF').price).toBe(100)
      expect(signalArtifactText(selectSignalArtifact(batch.active, paused))).toBe(batch.text)

      writeJson(root, 'public/data/intrinsic/v4.json', batch.v4)
      writeFileSync(resolve(root, CURRENT_V3_OUT), batch.v3.text)
      writeFileSync(resolve(root, SIGNAL_OUT), batch.text)
      expect(verifySignalPolicy(root)).toMatchObject({ ok: true, state: 'paused', summary: { signals: 0, retainedSignals: batch.active.rows.length } })
      expect(verifySignalPolicy(root).ok).toBe(true)
      const repeated = selectSignalArtifact(batch.active, batch.selected)
      expect(signalArtifactText(repeated)).toBe(batch.text)

      // Restoring screening is explicit and does not reuse the paused reference as a live list.
      const restored = selectSignalArtifact(batch.active, null)
      expect(restored.state).toBe('active')
      writeFileSync(resolve(root, SIGNAL_OUT), signalArtifactText(restored))
      expect(verifySignalPolicy(root)).toMatchObject({ ok: true, state: 'active' })
      writeFileSync(resolve(root, SIGNAL_OUT), batch.text)
      writeFileSync(resolve(root, SIGNAL_OUT), signalArtifactText(restored))
      expect(verifySignalPolicy(root).ok).toBe(true)
    } finally { rmSync(root, { recursive: true, force: true }) }
  })
})