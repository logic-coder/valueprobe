import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const ledger = read('scripts/research/v4-option3-v44-forward-shadow-ledger-2026-12-23-v3.json')
const protocol = read('scripts/research/v4-option3-v44-forward-shadow-protocol-2026-12-23-v3.json')
const currentSignals = read('public/data/signals.json')

describe('V4.4 prospective forward shadow registration', () => {
  it('freezes all 224 V3-positive signals and the historical 39 V4.4 candidates', () => {
    expect(ledger.policy.id).toBe('anchoredCoverageV4.4-comparableBothMargin10')
    expect(ledger.summary).toMatchObject({ baselineSignals: 223, baselineIssuerClusters: 215, candidateSignals: 39, candidateIssuerClusters: 39, v3OnlySignals: 184, awaitingOutcome: 223, resolvedOutcomes: 0 })
    expect(ledger.rows.filter((r) => r.baselineSignal)).toHaveLength(223)
    const candidates = ledger.rows.filter((r) => r.candidateSignal)
    expect(candidates).toHaveLength(39)
    for (const row of candidates) expect(row.pointEstimateAllowed).toBe(true)
    // The ledger is a historical registration, not a projection of today's rebuilt signals.
    expect(ledger.sources.signals.sha256).not.toBe(sha('public/data/signals.json'))
    expect(currentSignals.state).toBe('paused')
    expect(currentSignals.summary.retainedSignals).toBe(currentSignals.lastQualified.rows.length)
    expect(currentSignals.lastQualified.summary.signals).toBe(currentSignals.lastQualified.rows.length)
    expect(ledger.rows.every((r) => r.baselineSignal === (r.v3Value > r.price))).toBe(true)
  })
  it('binds protocol to the ledger and has no outcome at registration', () => {
    expect(protocol.ledger.sha256).toBe(sha('scripts/research/v4-option3-v44-forward-shadow-ledger-2026-12-23-v3.json'))
    expect(protocol.candidateId).toBe(ledger.policy.id)
    expect(protocol.entryAt).toBe('2026-12-23')
    expect(protocol.noOutcomeYet).toMatchObject({ outcomesResolved: 0, awaitingOutcome: 223, latestPeriod: '2026-12-03' })
    expect(protocol.status).toBe('pre-registered-awaiting-outcomes')
    expect(protocol.preReadGateInputs.maximumRefusalRateObserved).toBeCloseTo((1119 - 919) / 1119, 12)
  })
})
