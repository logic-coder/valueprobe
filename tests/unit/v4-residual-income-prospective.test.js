import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'
import { v4ResearchProtocolHash } from '../../scripts/research/v4-research-protocol.mjs'
import { checkSubmodel, SUBMODEL_LEDGER_PATH, SUBMODEL_PROTOCOL_PATH } from '../../scripts/research/v4-residual-income-prospective.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const ledger = read(SUBMODEL_LEDGER_PATH)
const protocol = read(SUBMODEL_PROTOCOL_PATH)

describe('residual-income submodel prospective preregistration', () => {
  it('freezes the 71-row residual-income model scope and passes all observable pre-read gates', () => {
    expect(ledger.scope.postHoc).toBe(true)
    expect(ledger.scope.isSubgroupOf).toBe('v4-current-candidate-prospective-2026-12-25')
    expect(ledger.rows).toHaveLength(71)
    expect(ledger.rows.every((row) => row.v4InputModel === 'residual')).toBe(true)
    expect(ledger.summary).toMatchObject({
      universe: 71, issuerClusters: 71, v4StatusOk: 56, v3StatusOk: 56, v4Refused: 15,
      candidateSignals: 9, baselineSignals: 8, unionSignals: 9,
      candidateComparable: 56, baselineComparable: 56, allowedComparisonLoss: 5,
      comparisonCoverageDifference: 0, candidateRefusalRate: 0.2113, candidateOutputRate: 0.7887,
      outcomesResolved: 0,
    })
    expect(ledger.rows.filter((row) => row.candidateSignal).map((row) => row.symbol)).toEqual([
      'NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:ALLY', 'NYSE:JXN', 'NYSE:LNC',
      'NYSE:NLY', 'NYSE:RNR', 'NYSE:SYF', 'NYSE:WAL',
    ])
  })

  it('records post-hoc scope honestly and does not resurrect the failed full-cohort claim', () => {
    expect(protocol.registrationId).toBe('v4-residual-income-prospective-2026-12-25')
    expect(protocol.status).toBe('pre-registered-awaiting-outcomes')
    expect(protocol.preReadGate.passed).toBe(true)
    expect(protocol.preReadGate.blockers).toEqual([])
    expect(protocol.candidate.policySha256).toBe(POLICY_V4_HASH)
    expect(protocol.protocol.baseProtocolHash).toBe(v4ResearchProtocolHash())
    expect(protocol.ledger.sha256).toBe(sha(SUBMODEL_LEDGER_PATH))
    expect(protocol.ledger.rows).toBe(71)
    expect(protocol.claimEffect).toContain('No claim upgrade')
    expect(protocol.promoted).toBe(false)
    expect(protocol.publicClaim).toBe('research-preview')
    expect(protocol.relationshipToOriginal.originalStatus).toBe('pre-registered-pre-read-gate-failed')
    expect(protocol.relationshipToOriginal.originalRemainsFailed).toBe(true)
    expect(protocol.relationshipToOriginal.noRescoringOfOriginal).toBe(true)
    expect(protocol.disclosure.postHocScope).toBe(true)
    expect(protocol.disclosure.outcomeBlindAtRegistration).toBe(true)
    expect(protocol.outcome.outcomeRead).toBeNull()
    expect(protocol.noOutcomeYet.awaitingOutcome).toBe(9)
  })

  it('rebuilds byte-for-byte and keeps the original failed registration unchanged', () => {
    expect(checkSubmodel()).toMatchObject({ ok: true, status: 'pre-registered-awaiting-outcomes' })
    const original = read('scripts/research/v4-current-candidate-prospective-protocol-2026-12-25.json')
    expect(original.status).toBe('pre-registered-pre-read-gate-failed')
    expect(original.preReadGate.passed).toBe(false)
    expect(original.ledger.rows).toBe(1010)
    const originalLedger = read('scripts/research/v4-current-candidate-prospective-ledger-2026-12-25.json')
    expect(originalLedger.rows).toHaveLength(1010)
    expect(ledger.scope.parentLedger.sha256).toBe(sha('scripts/research/v4-current-candidate-prospective-ledger-2026-12-25.json'))
    expect(ledger.sources.fullCohortProtocol.sha256).toBe(sha('scripts/research/v4-current-candidate-prospective-protocol-2026-12-25.json'))
  })
})
