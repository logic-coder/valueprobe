import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { POLICY_V4_HASH } from '../../src/lib/policy.js'
import { v4ResearchProtocolHash } from '../../scripts/research/v4-research-protocol.mjs'
import { checkProspective, PROSPECTIVE_LEDGER_PATH, PROSPECTIVE_PROTOCOL_PATH } from '../../scripts/research/v4-current-candidate-prospective.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const ledger = read(PROSPECTIVE_LEDGER_PATH)
const protocol = read(PROSPECTIVE_PROTOCOL_PATH)
const FROZEN_POLICY_SHA256 = 'dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d'
const FROZEN_V4_SHA256 = 'b60cffabd277da66b97531d1b18713e73f6e6904d7fe66ae046e17ded4cb858a'
const FROZEN_V3_SHA256 = 'bea6d5d8f9215714184afae082922527767a989895fcb36610d0a6b1375169f7'

describe('current candidate prospective preregistration', () => {
  it('freezes all SEC-CIK-linked US rows and the current candidate policy', () => {
    expect(ledger.candidate.policySha256).toBe(FROZEN_POLICY_SHA256)
    expect(ledger.candidate.policySha256).not.toBe(POLICY_V4_HASH)
    expect(ledger.candidate.id).toBe('symmetricBlend')
    expect(ledger.sources.v4.sha256).toBe(FROZEN_V4_SHA256)
    expect(ledger.sources.v4.sha256).not.toBe(sha('public/data/intrinsic/v4.json'))
    expect(ledger.sources.v3.sha256).toBe(FROZEN_V3_SHA256)
    expect(ledger.sources.v3.sha256).not.toBe(sha('public/data/intrinsic/v3-current.json'))
    expect(ledger.summary).toMatchObject({
      universe: 1010,
      issuerClusters: 1009,
      v4StatusOk: 835,
      v4Refused: 175,
      v3StatusOk: 796,
      v4PointEstimateAllowed: 167,
      v4ComparabilityComparable: 167,
      candidateSignals: 36,
      baselineSignals: 156,
      baselineValueAbovePriceSignals: 164,
      baselineSignalsNotAssessable: 8,
      unionSignals: 157,
      candidateComparable: 164,
      baselineComparable: 772,
      allowedComparisonLoss: 39,
      comparisonCoverageDifference: -608,
      outcomesResolved: 0,
    })
    expect(ledger.rows).toHaveLength(1010)
    expect(new Set(ledger.rows.map((row) => row.issuerKey)).size).toBe(1009)
    const duplicates = [...new Set(ledger.rows.map((row) => row.issuerKey))].filter((key) => ledger.rows.filter((row) => row.issuerKey === key).length > 1)
    expect(duplicates.sort()).toEqual(['CIK0001652044'])
    expect(ledger.rows.filter((row) => row.issuerKey === 'CIK0001652044').map((row) => row.symbol).sort()).toEqual(['NASDAQ:GOOG', 'NASDAQ:GOOGL'])
    expect(ledger.rows.every((row) => row.price === row.v3Price && row.priceDate === row.v3PriceDate)).toBe(true)
    expect(ledger.rows.every((row) => row.candidateSignal === (row.v4Status === 'ok' && row.v4PointEstimateAllowed === true && Number.isFinite(row.v4MarginOfSafety) && row.v4MarginOfSafety > 0))).toBe(true)
    expect(ledger.rows.every((row) => row.baselineSignal === (row.v3Status === 'ok' && Number.isFinite(row.v3MarginOfSafety) && row.v3MarginOfSafety > 0))).toBe(true)
    expect(ledger.rows.filter((row) => row.baselineValueAbovePriceSignal && !row.baselineSignal).map((row) => row.symbol).sort()).toEqual(['NYSE:KB', 'NYSE:PBR', 'NYSE:RDY', 'NYSE:SQM', 'NYSE:UHAL', 'NYSE:UMC', 'NYSE:VIPS', 'NYSE:ZTO'])
  })

  it('binds the frozen ledger to the current protocol and announces the pre-read blocker', () => {
    expect(protocol.candidate.policySha256).toBe(FROZEN_POLICY_SHA256)
    expect(protocol.protocol.baseProtocolHash).toBe(v4ResearchProtocolHash())
    expect(protocol.protocol.stage3Addendum.minimumSubgroupSize).toBe(5)
    expect(protocol.gates.minimumSectorSignals).toBe(5)
    expect(protocol.ledger.sha256).toBe(sha(PROSPECTIVE_LEDGER_PATH))
    expect(protocol.sectorMap.sha256).toBe(ledger.sources.sectorMap.sha256)
    expect(protocol.promoted).toBe(false)
    expect(protocol.publicClaim).toBe('research-preview')
    expect(protocol.independence.decisionDateDifferentFromRelease).toBe(true)
    expect(protocol.independence.outcomeUnseen).toBe(true)
    expect(protocol.outcome.outcomeRead).toBeNull()
    expect(protocol.outcome.outcomesResolved).toBe(0)
    expect(protocol.status).toBe('pre-registered-pre-read-gate-failed')
    expect(protocol.preReadGate.passed).toBe(false)
    expect(protocol.preReadGate.blockers).toEqual(['comparisonCoverageNonInferiority'])
    const blocked = protocol.preReadGate.checks.find((row) => row.gate === 'comparisonCoverageNonInferiority')
    expect(blocked.observed).toBe(-608)
    expect(blocked.minimum).toBe(-39)
    expect(protocol.preReadGate.checks.find((row) => row.gate === 'maximumRefusalRate').passed).toBe(true)
  })

  it('returns the superseded registration without rebuilding it from current artifacts', () => {
    const result = checkProspective()
    expect(result.ok).toBe(true)
    expect(result.registrationId).toBe('v4-current-candidate-prospective-2026-12-25')
    expect(result.status).toBe('pre-registered-pre-read-gate-failed')
    expect(result.supersededByPolicyHash).toBe(POLICY_V4_HASH)
    expect(result.recordedPolicySha256).toBe(FROZEN_POLICY_SHA256)
    const validation = read('public/research/v4-research-validation.json')
    expect(validation.releaseCandidatePolicySha256).not.toBe(POLICY_V4_HASH)
    expect(validation.status).toBe('blocked')
    expect(validation.promoted).toBe(false)
  })
})
