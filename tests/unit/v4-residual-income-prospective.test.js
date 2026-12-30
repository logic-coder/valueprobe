import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'
import { v4ResearchProtocolHash } from '../../scripts/research/v4-research-protocol.mjs'
import { buildSubmodelLedger, checkSubmodel, SUBMODEL_LEDGER_PATH, SUBMODEL_PROTOCOL_PATH } from '../../scripts/research/v4-residual-income-prospective.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const ledger = read(SUBMODEL_LEDGER_PATH)
const protocol = read(SUBMODEL_PROTOCOL_PATH)
const FROZEN_POLICY_SHA256 = 'dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d'

describe('residual-income submodel prospective preregistration', () => {
  it('freezes the 71-row residual-income model scope and passes all observable pre-read gates', () => {
    expect(ledger.scope.postHoc).toBe(true)
    expect(ledger.scope.isSubgroupOf).toBe('v4-current-candidate-prospective-2026-12-25')
    expect(ledger.rows).toHaveLength(71)
    expect(ledger.rows.every((row) => row.v4InputModel === 'residual')).toBe(true)
    const parent = read('scripts/research/v4-current-candidate-prospective-ledger-2026-12-25.json')
    const artifact = read('public/data/intrinsic/v4.json')
    const registered = new Set(ledger.rows.map((row) => row.symbol))
    const parentSubset = parent.rows.filter((row) => {
      const entry = artifact.entries[row.symbol]
      return entry?.withheld ? registered.has(row.symbol) : entry?.inputs?.model === 'residual'
    })
    expect(ledger.rows.filter((row) => artifact.entries[row.symbol]?.withheld).map((row) => row.symbol)).toEqual(['NASDAQ:IBKR'])
    const stripped = JSON.parse(JSON.stringify(buildSubmodelLedger().rows))
    for (const row of stripped) delete row.v4InputModel
    expect(stripped).toEqual(parentSubset)
    expect(stripped.map((row) => row.symbol)).toEqual(parentSubset.map((row) => row.symbol))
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
    expect(protocol.status).toBe('pre-registered-exploratory-awaiting-outcomes')
    expect(protocol.confirmatory).toBe(false)
    expect(protocol.inferenceClass).toBe('exploratory-post-hoc')
    expect(protocol.inferenceWarning).toContain('selection-conditional')
    expect(protocol.amendedAt).toBe('2026-12-25T11:42:12.000Z')
    expect(protocol.amendment.gatesUnchanged).toBe(true)
    expect(protocol.amendment.membershipUnchanged).toBe(true)
    expect(protocol.preReadGate.passed).toBe(true)
    expect(protocol.preReadGate.blockers).toEqual([])
    expect(protocol.candidate.policySha256).toBe(FROZEN_POLICY_SHA256)
    expect(protocol.candidate.policySha256).not.toBe(POLICY_V4_HASH)
    expect(protocol.protocol.baseProtocolHash).toBe(v4ResearchProtocolHash())
    expect(protocol.audit.script).toBe('scripts/research/v4-residual-income-prospective.mjs')
    expect(protocol.estimand.clusters).toContain('71 distinct CIK issuer clusters')
    expect(protocol.disclosure.selectionConditional).toBe(true)
    expect(protocol.estimand.claimUpgrade).toContain('None from this selection-conditional')
    expect(protocol.disclosure.claimUpgrade).toContain('not alpha-controlled confirmation')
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
    const check = checkSubmodel()
    expect(check).toMatchObject({ ok: true, status: 'pre-registered-exploratory-awaiting-outcomes', supersededByPolicyHash: POLICY_V4_HASH, recordedPolicySha256: FROZEN_POLICY_SHA256 })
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
