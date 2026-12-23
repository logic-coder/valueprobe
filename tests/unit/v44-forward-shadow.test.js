import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const ledger = read('scripts/research/v4-option3-v44-forward-shadow-ledger-2026-12-23-v3.json')
const protocol = read('scripts/research/v4-option3-v44-forward-shadow-protocol-2026-12-23-v3.json')
const signals = read('public/data/signals.json')
const qualifiedRows = signals.state === 'paused' ? signals.lastQualified.rows : signals.rows
const v3 = read('public/data/intrinsic/v3-current.json')

describe('V4.4 prospective forward shadow registration', () => {
  it('freezes all 224 V3-positive signals and exactly the current 35 V4.4 candidates', () => {
    expect(ledger.policy.id).toBe('anchoredCoverageV4.4-comparableBothMargin10')
    expect(ledger.summary).toMatchObject({ baselineSignals: 224, baselineIssuerClusters: 216, candidateSignals: 35, candidateIssuerClusters: 35, v3OnlySignals: 189, awaitingOutcome: 224, resolvedOutcomes: 0 })
    expect(ledger.rows.filter((r) => r.baselineSignal)).toHaveLength(224)
    const candidates = ledger.rows.filter((r) => r.candidateSignal)
    expect(candidates.map((r) => r.symbol).sort()).toEqual(qualifiedRows.map((r) => r.symbol).sort())
    for (const row of candidates) expect(row.pointEstimateAllowed).toBe(true)
    expect(ledger.rows.every((r) => r.baselineSignal === (v3.entries[r.symbol].value > v3.entries[r.symbol].price))).toBe(true)
  })
  it('binds protocol to the ledger and has no outcome at registration', () => {
    expect(protocol.ledger.sha256).toBe(sha('scripts/research/v4-option3-v44-forward-shadow-ledger-2026-12-23-v3.json'))
    expect(protocol.candidateId).toBe(ledger.policy.id)
    expect(protocol.entryAt).toBe('2026-12-23')
    expect(protocol.noOutcomeYet).toMatchObject({ outcomesResolved: 0, awaitingOutcome: 224, latestPeriod: '2026-12-03' })
    expect(protocol.status).toBe('pre-registered-awaiting-outcomes')
    expect(protocol.preReadGateInputs.maximumRefusalRateObserved).toBeCloseTo((1119 - 921) / 1119, 12)
  })
})