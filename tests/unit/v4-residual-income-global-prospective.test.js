import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'
import { v4ResearchProtocolHash } from '../../scripts/research/v4-research-protocol.mjs'
import { checkGlobal, GLOBAL_LEDGER_PATH, GLOBAL_PROTOCOL_PATH } from '../../scripts/research/v4-residual-income-global-prospective.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const ledger = read(GLOBAL_LEDGER_PATH)
const protocol = read(GLOBAL_PROTOCOL_PATH)

describe('global residual-income post-reform prospective preregistration', () => {
  it('freezes all 95 global residual-income rows and now passes every observable pre-read gate', () => {
    expect(ledger.rows).toHaveLength(95)
    expect(ledger.rows.every((row) => row.v4InputModel === 'residual')).toBe(true)
    expect(ledger.rows.every((row) => row.modelDomain === 'residual-income-financial-model-domain')).toBe(true)
    expect(ledger.rows.find((row) => row.symbol === 'NASDAQ:IMVT')).toMatchObject({ sector: 'Manufacturing', sic: 2836, modelDomain: 'residual-income-financial-model-domain' })
    const counts = (field) => ledger.rows.reduce((out, row) => { const key = row[field] === null ? 'null' : String(row[field]); out[key] = (out[key] ?? 0) + 1; return out }, {})
    expect(counts('outcomeDiscountRatePct')).toEqual({ 10: 14, 11: 78, null: 3 })
    expect(counts('candidatePolicyDiscountRatePct')).toEqual({ 10: 14, 11: 12, 10.98: 66, null: 3 })
    expect(ledger.summary).toMatchObject({
      universe: 95, issuerClusters: 87, v4StatusOk: 80, v4Refused: 15, v3StatusOk: 80, v3Refused: 15,
      v4PointEstimateAllowed: 80, v4ComparabilityComparable: 80,
      candidateSignals: 30, candidateSignalIssuerClusters: 22,
      baselineSignals: 28, baselineSignalIssuerClusters: 21, unionSignals: 30,
      candidateComparable: 80, baselineComparable: 80, allowedComparisonLoss: 5,
      comparisonCoverageDifference: 0, candidateOutputRate: 0.8421, candidateRefusalRate: 0.1579,
      outcomesResolved: 0,
    })
    expect(ledger.rows.find((row) => row.symbol === 'SHSE:601398').issuerKey).toBe(ledger.rows.find((row) => row.symbol === 'HKSE:01398').issuerKey)
    expect(protocol.preReadGate).toMatchObject({ passed: true, blockers: [] })
    expect(protocol.preReadGate.checks.every((row) => row.passed)).toBe(true)
    expect(protocol.status).toBe('pre-registered-exploratory-awaiting-outcomes')
    expect(protocol.confirmatory).toBe(false)
    expect(protocol.inferenceClass).toBe('exploratory-post-hoc')
    expect(protocol.candidate.policySha256).toBe(POLICY_V4_HASH)
    expect(protocol.protocol.baseProtocolHash).toBe(v4ResearchProtocolHash())
    expect(protocol.ledger.sha256).toBe(sha(GLOBAL_LEDGER_PATH))
    expect(protocol.ledger.rows).toBe(95)
    expect(protocol.promoted).toBe(false)
    expect(protocol.publicClaim).toBe('research-preview')
    expect(protocol.outcome.outcomeRead).toBeNull()
    expect(protocol.outcome.discountRateDefinition).toContain('outcomeDiscountRatePct')
    expect(protocol.outcome.discountRateBinding).toMatchObject({ outcomeCounts: { 10: 14, 11: 78, null: 3 }, candidateCounts: { 10: 14, 11: 12, 10.98: 66, null: 3 } })
    expect(protocol.outcome.constructFitLimitation).toContain('not a residual-income bank/insurer earnings realization')
    expect(protocol.grouping).toMatchObject({ field: 'modelDomain', singleDomainOnly: true })
    expect(protocol.gates).not.toHaveProperty('minimumSubgroupSize')
    expect(protocol.gates).not.toHaveProperty('maximumSubgroupRegression')
    expect(protocol.gates.minimumSectorSignals).toBe(5)
    expect(protocol.independence).not.toHaveProperty('releaseSampleDecisionAt')
    expect(protocol.independence).not.toHaveProperty('decisionDateDifferentFromRelease')
    expect(protocol.amendedAt).toBe('2026-12-28T01:34:17.000Z')
    expect(protocol.amendment.outcomeReadAtAmendment).toBeNull()
    expect(protocol.amendment.substantiveGateThresholdsUnchanged).toBe(true)
    expect(protocol.amendment2).toMatchObject({ outcomeReadAtAmendment: null, derivedCountBefore: 21, derivedCountAfter: 22, requiredResolvedFor30SignalCohort: 23, stillShortDerivedSeries: 1, gatePassedByAmendment: false, thresholdsUnchanged: true, membershipUnchanged: true })
    expect(protocol.amendment2.rejectedFromPrimaryCount.symbol).toBe('NYSE:WAL')
    expect(protocol.amendment3).toMatchObject({ outcomeReadAtAmendment: null, derivedCountBefore: 22, derivedCountAfter: 23, requiredResolvedFor30SignalCohort: 23, derivedSeriesArithmeticMet: true, gatePassedByAmendment: false, outcomeResolved: 0, thresholdsUnchanged: true, membershipUnchanged: true })
    expect(protocol.outcome.capexMapping.included).toEqual(['NYSE:ALLY', 'NYSE:NLY'])
    expect(protocol.outcome.capexMapping.rejectedFromPrimary.symbol).toBe('NYSE:WAL')
    expect(protocol.outcome.capexMapping.ally).toMatchObject({ entryShares: 300017687, perShareCurrency: 'USD', perShareToQuoteFx: 1, notGenericPropertyPlantEquipment: true })
    expect(protocol.outcome.capexMapping.ally.specialCapexSources['2017']).toContain('0000040729-18-000035')
    expect(protocol.outcome.capexMapping.ally.specialCapexSources['2018']).toContain('0000040729-19-000010')
    expect(protocol.outcome.capexMapping.derivedSeriesCountAfterAmendment).toMatchObject({ counted: 23, requiredResolvedOutcomes: 23, shortfall: 0, gatePassed: false, outcomeResolved: 0 })
    expect(protocol.outcome.capexMapping.nly).toMatchObject({ symbol: 'NYSE:NLY', entryShares: 787862972, perShareCurrency: 'USD', perShareToQuoteFx: 1, notGenericPropertyPlantEquipment: true })
    expect(protocol.outcome.capexMapping.nly.ocfRestatementWarning).toContain('1,580.863')
    expect(protocol.outcome.capexMapping.nly.scopeExcluded.join(' ')).toContain('interests in MSR')
    expect(protocol.outcome.capexMapping.nly.scopeExcluded.join(' ')).toContain('Hatteras')
    expect(protocol.outcome.capexMapping.outcomeWindowNote).toContain('not the outcome window')
  })

  it('records that both old registrations are superseded and does not reuse their evidence as current', () => {
    expect(ledger.scope.prior.priorPolicyHash).not.toBe(POLICY_V4_HASH)
    expect(ledger.scope.prior.supersededByPolicyHash).toBe(POLICY_V4_HASH)
    expect(protocol.relationshipToPrior.bothSupersededByPolicyHash).toBe(POLICY_V4_HASH)
    expect(protocol.relationshipToPrior.noRescoringOfOldRegistrations).toBe(true)
    const old = read('scripts/research/v4-current-candidate-prospective-protocol-2026-12-25.json')
    const oldSub = read('scripts/research/v4-residual-income-prospective-protocol-2026-12-25.json')
    expect(old.status).toBe('pre-registered-pre-read-gate-failed')
    expect(oldSub.status).toBe('pre-registered-exploratory-awaiting-outcomes')
    expect(oldSub.candidate.policySha256).not.toBe(POLICY_V4_HASH)
    expect(ledger.scope.postHoc).toBe(true)
    expect(protocol.disclosure.selectionConditional).toBe(true)
    expect(protocol.disclosure.claimUpgrade).toContain('No immediate claim')
  })

  it('keeps the frozen registration when the live artifact refreshes and stays non-confirmatory', () => {
    const result = checkGlobal()
    expect(result).toMatchObject({ ok: true, status: 'pre-registered-exploratory-awaiting-outcomes', sourceArtifactChanged: true })
    expect(result.frozenV4Sha256).toBe(ledger.sources.v4.sha256)
    expect(result.frozenV4Sha256).not.toBe(sha('public/data/intrinsic/v4.json'))
    const artifact = read('public/data/intrinsic/v4.json')
    expect(artifact.policyHash).toBe(POLICY_V4_HASH)
    const entries = Object.values(artifact.entries)
    const valued = entries.filter((entry) => entry.status === 'ok').length
    expect(artifact.coverage.valued).toBe(valued)
    expect(artifact.coverage.refused).toBe(entries.length - valued)
  })
})
