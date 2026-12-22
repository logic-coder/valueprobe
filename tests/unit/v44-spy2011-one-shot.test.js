import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PRODUCTION_SIGNAL_RULE } from '../../src/lib/comparisonEligibility.js'
import { verifySignalPolicy } from '../../scripts/signal-policy.mjs'
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const prereg = read('scripts/research/v4-option3-spy-2011q3-preregistration.json')
const entry = read('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json')
const outcomes = read('scripts/research/v4-evidence/spy-500-v4-outcome-preview-2011q3.json')
const score = read('scripts/research/v4-option3-spy-2011q3-score.json')
describe('SPY 2011 untouched V4.4 one-shot pre-registration and result', () => {
  it('freezes the unchanged V4.4 10% rule and the outcome-unseen 26-candidate cohort', () => {
    expect(prereg.status).toBe('pre-registered-before-outcome-read')
    expect(prereg.outcomeReadBeforeRegistration).toBe(false)
    expect(prereg.candidate.id).toBe(PRODUCTION_SIGNAL_RULE.id)
    expect(prereg.candidate.thresholds).toEqual({ v3Margin: 0.1, v4Margin: 0.1 })
    expect(prereg.candidateSignalCount).toBe(26)
    expect(entry.counts).toMatchObject({ quoteMatchedRows: 233, v3Estimates: 192, v4PointEstimates: 128, v4ComparableBothMarginSignals: 26, v3PositiveSignalsWithPrice: 60 })
    expect(entry.rows.filter((r) => r.v44Signal).map((r) => r.ticker).sort()).toEqual(prereg.candidateSignalTickers)
    expect(entry.rows.filter((r) => r.v44Signal).every((r) => r.v4.pointEstimateAllowed === true && r.v4.comparability === 'comparable' && r.v4.comparisonStatus === null)).toBe(true)
  })
  it('binds the registration, entry, outcome and sector files to the one-shot score', () => {
    for (const [key, p] of Object.entries({ registrationFile: 'scripts/research/v4-option3-spy-2011q3-preregistration.json', entryReplayFile: 'scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json', outcomeClassificationFile: 'scripts/research/v4-evidence/spy-500-v4-outcome-preview-2011q3.json', sectorMapFile: 'scripts/research/v4-evidence/spy-500-sector-map-2011q3.json', outcomeFactsFile: 'scripts/research/v4-evidence/spy-500-outcomefacts-2011q3.json.gz' })) expect(score.hashes[key]).toBe(sha(p))
    expect(Date.parse(prereg.registeredAt)).toBeLessThanOrEqual(Date.parse(score.at))
    expect(prereg.entryEvidence.entryReplayFile.sha256).toBe(sha('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json'))
  })
  it('records 24 resolved candidates, primary estimate +3.92pp with lower95 below zero, and the missed-opportunity gate failure', () => {
    expect(outcomes).toMatchObject({ estimated: 192, resolved: 166, classification: { supported: 16, 'continuation-dependent': 73, overturned: 77 } })
    expect(score.sample.v44Classification).toEqual({ supported: 4, 'continuation-dependent': 12, overturned: 8, 'insufficient-evidence': 2 })
    expect(score.sample.v44Resolved).toBe(24)
    expect(score.primaryEstimand.estimate).toBeCloseTo(0.0392156862745, 9)
    expect(score.primaryEstimand.lower95).toBeCloseTo(-0.0847338935574, 9)
    expect(score.primaryEstimand.passes).toBe(false)
    expect(score.decision).toBe('retain-v3')
    expect(score.decisionBasis.primaryPass).toBe(false)
    expect(score.failedGates).toEqual(['maximumMissedOpportunityRegression'])
    expect(score.failedGatesAfterStage3Addendum).toEqual(['maximumMissedOpportunityRegression'])
    expect(score.safetyGates.maximumMissedOpportunityRegression).toMatchObject({ observed: 0.375, threshold: 0.05, passes: false, supported: 16, candidateMissedRate: 0.75, baselineMissedRate: 0.375 })
    expect(score.safetyGates.minimumResolvedSignals).toMatchObject({ observed: 24, threshold: 7, passes: true })
  })
})

describe('post-result governance action', () => {
  const signals = read('public/data/signals.json')
  const publish = read('public/data/publish.json')
  const action = read('scripts/research/v4-v44-spy2011-post-result-action-2026-12-22.json')
  const refresh = read('scripts/research/v4-v44-unit-refresh-sweep-2026-12-22.json')
  it('pauses the active 85-signal list without changing the snapshot or thresholds', () => {
    expect(signals.state).toBe('paused')
    expect(signals.policy.id).toBe('screeningPaused-noQualifiedRule')
    expect(signals.summary).toMatchObject({ signals: 0, retainedSignals: 85 })
    expect(signals.lastQualified.state).toBe('active')
    expect(signals.lastQualified.rows).toHaveLength(85)
    expect(signals.lastQualified.rows.some((row) => row.symbol === 'HKSE:00001')).toBe(true)
    expect(action.after.state).toBe('paused')
    expect(sha('public/data/signals.json')).toBe(refresh.after.signalsSha256)
    expect(publish).toMatchObject({ status: refresh.after.publishStatus, batch: refresh.after.batch, previousBatch: refresh.after.previousBatch })
    expect(publish.partial).toHaveLength(refresh.after.publishPartial)
    expect(verifySignalPolicy(process.cwd())).toMatchObject({ ok: true, state: 'paused' })
    expect(score.decision).toBe('retain-v3')
  })
})

describe('post-result unit-scale correction', () => {
  const corrected = read('scripts/research/v4-option3-spy-2011q3-score-unit-correction.json')
  const correctedEntry = read('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3-unit-correction.json')
  it('keeps the preregistered candidate set and conclusion after correcting only share scales', () => {
    expect([...correctedEntry.candidateTickers].sort()).toEqual([...prereg.candidateSignalTickers].sort())
    expect(correctedEntry.counts).toMatchObject({ v3Estimates: 193, v4Outputs: 193, v4PointEstimates: 128, v4ComparableBothMarginSignals: 26, v3PositiveSignalsWithPrice: 60 })
    expect(corrected.sample).toMatchObject({ v3Estimates: 193, v44Signals: 26, v44Resolved: 24 })
    expect(corrected.primaryEstimand.estimate).toBe(score.primaryEstimand.estimate)
    expect(corrected.primaryEstimand.lower95).toBe(score.primaryEstimand.lower95)
    expect(corrected.decision).toBe('retain-v3')
    expect(corrected.failedGates).toEqual(['maximumMissedOpportunityRegression'])
    expect(corrected.hashes.entryReplayFile).toBe(sha('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3-unit-correction.json'))
  })
})
