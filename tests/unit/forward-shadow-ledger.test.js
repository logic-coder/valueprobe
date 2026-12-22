import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildForwardShadowLedger, FORWARD_LEDGER_PATH, FORWARD_PROTOCOL_PATH, verifyForwardShadowLedger } from '../../scripts/research/v4-option3-v43-forward-shadow-ledger.mjs'
import { buildForwardShadowStatus, FORWARD_STATUS_PATH } from '../../scripts/research/v4-option3-v43-forward-shadow-status.mjs'
import { baselineSha256, verifyBaselineArchive } from '../../scripts/research/baseline-archive.mjs'

const root = process.cwd()
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const sha = (path) => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex')
const ledger = read(FORWARD_LEDGER_PATH)
const protocol = read(FORWARD_PROTOCOL_PATH)

describe('V4.3 forward-shadow ledger', () => {
  it('locks the full 220-baseline union and 138-candidate subset without outcome filtering', () => {
    expect(ledger.status).toBe('open-awaiting-outcomes')
    expect(ledger.summary).toMatchObject({ baselineSignals: 220, baselineIssuerClusters: 212, candidateSignals: 138, candidateIssuerClusters: 131, v3OnlySignals: 82, candidatePointEstimateAllowed: 88, duplicateCandidateIssuerGroups: 7, awaitingOutcome: 220, resolvedOutcomes: 0 })
    expect(ledger.rows).toHaveLength(220)
    expect(ledger.rows.every((row) => row.baselineSignal === true && row.v3Value > row.price && row.outcomeStatus === 'awaiting-maturity')).toBe(true)
    expect(ledger.rows.filter((row) => row.candidateSignal)).toHaveLength(138)
    expect(ledger.rows.filter((row) => row.candidateSignal).every((row) => row.issuerKey)).toBe(true)
    expect(ledger.rows.filter((row) => row.candidateSignal).every((row) => row.v3Margin >= 0.1 && row.anchoredMargin >= 0.1)).toBe(true)
  })

  it('keeps A/H linked issuers in one bootstrap cluster while preserving both signal rows', () => {
    const linked = ledger.rows.filter((row) => row.issuerKey === 'ISSUER:ICBC')
    expect(linked.map((row) => row.symbol).sort()).toEqual(['HKSE:01398', 'SHSE:601398'])
    expect(ledger.linkage.duplicateCandidateIssuerGroups).toHaveLength(7)
    expect(ledger.summary.duplicateCandidateIssuerGroups).toBe(7)
    expect(ledger.linkage.issuerKeyProvenance).toContain('not CIK-verified')
  })

  it('reproduces the committed ledger and pins its source hashes', () => {
    expect(verifyForwardShadowLedger(root)).toMatchObject({ ok: true })
    expect(buildForwardShadowLedger(root)).toEqual(ledger)
    // The historical ledger pins the frozen baseline signals; the live production
    // file currently carries a paused V4.4 rule, with its active list in lastQualified.
    expect(ledger.sources.signals.sha256).toBe(baselineSha256(root, 'public/data/signals.json'))
    expect(ledger.sources.signals.sha256).toBe('816cb82d5dd2c6829020f60b8b87576e1d6eae0eb66a9c38797f4f823c05e67b')
    const liveSignals = read('public/data/signals.json')
    const livePolicy = liveSignals.state === 'paused' ? liveSignals.lastQualified.policy : liveSignals.policy
    expect(livePolicy.version).toBe('v4.4-comparable-both-margin-10')
    if (liveSignals.state === 'paused') expect(liveSignals.lastQualified.state).toBe('active')
    expect(verifyBaselineArchive(root)).toMatchObject({ ok: true, files: 15 })
    expect(ledger.sources.spec.sha256).toBe('548c6af8b5f8990ca6161da379ba15beff59a8ecd2c83e1b6fb3a8cafcb921c4')
    expect(ledger.sources.shadow.sha256).toBe('0d4a5f55572cd29930d58e9c11dfeaf3251a935886d9e0eb9c69c61e95c89cc5')
    expect(protocol.ledger.sha256).toBe(sha(FORWARD_LEDGER_PATH))
  })

  it('freezes the 2013Q1 gate thresholds and declares the forward clock', () => {
    const gate = read('scripts/research/v4-option3-spy-2013q1-score.json')
    for (const key of ['minimumResolvedSignals', 'maximumUnresolvedShare', 'economicMargin', 'maximumRefusalRate', 'maximumMissedOpportunityRegression', 'maximumSubgroupOverturnRegression', 'minimumSectorSignals', 'minimumPaired']) {
      expect(protocol.safetyGates[key].threshold, key).toBe(gate.safetyGates[key].threshold)
    }
    expect(protocol.primaryEstimand.bootstrap).toMatchObject({ seed: gate.primaryEstimand.seed, replicates: gate.primaryEstimand.replicates, confidence: 0.95, sided: 'one-sided lower' })
    expect(protocol.entryAt).toBe('2026-12-15')
    expect(protocol.outcomeDefinition.horizon).toContain('2036-12-15')
    expect(protocol.status).toBe('pre-registered-awaiting-outcomes')
    expect(protocol.noOutcomeYet).toMatchObject({ outcomesResolved: 0, awaitingOutcome: 220 })
  })

  it('reports awaiting outcomes and hash links cleanly', () => {
    const status = buildForwardShadowStatus(root)
    expect(status.status).toBe('awaiting-outcomes')
    expect(status.ledger).toMatchObject({ rows: 220, resolvedOutcomes: 0, awaitingOutcomes: 220 })
    expect(status.protocol.ledgerSha256Matches).toBe(true)
    expect(status.protocol.sha256).toBe(sha(FORWARD_PROTOCOL_PATH))
    expect(read(FORWARD_STATUS_PATH)).toEqual(status)
  })
})
