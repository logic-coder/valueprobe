import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (p) => JSON.parse(readFileSync(resolve(process.cwd(), p), 'utf8'))
const score = read('scripts/research/v4-option3-midcap-2013-v43-score.json')
const reg = read('scripts/research/v4-option3-midcap-2013-v43-preregistration.json')
const decision = read('scripts/research/v4-option3-midcap-2013-v43-decision.json')

describe('2013 MidCap V4.3 supplemental re-read', () => {
  it('reproduces the reported supplemental failure', () => {
    expect(score.decision).toBe('supplemental-fail')
    expect(score.primary.v43Signals).toBe(14)
    expect(score.primary.v3Positive).toBe(17)
    expect(score.primary.estimate).toBe(0)
    expect(score.primary.lower95).toBeCloseTo(-0.13333333333333341, 12)
    expect(score.primary.upper95).toBeCloseTo(0.13333333333333341, 12)
    expect(score.primary.validReplicates).toBe(2000)
    expect(score.primary.failedGates).toEqual(['maximumUnresolvedShare', 'economicMargin', 'maximumSubgroupOverturnRegression', 'minimumSectorSignals', 'minimumPaired'])
    expect(score.primary.allSafety.maximumUnresolvedShare.observed).toBeCloseTo(6 / 14, 12)
    expect(score.primary.bootstrapPass).toBe(false)
    expect(score.primary.allSafety.maximumMissedOpportunityRegression).toMatchObject({ supported: 2, candidateMissed: ['THG'], baselineMissed: ['THG'], observed: 0, passes: true })
  })

  it('records the repaired-overlay sensitivity without relabelling it primary', () => {
    expect(score.sensitivity.estimate).toBeCloseTo(0.02941176470588236, 12)
    expect(score.sensitivity.lower95).toBeCloseTo(-0.054621848739495826, 12)
    expect(score.sensitivity.validReplicates).toBe(2000)
    expect(score.sensitivity.clusters).toBe(17)
    expect(score.sensitivity.failedGates).toEqual(['minimumPaired'])
    expect(score.sensitivity.bootstrapPass).toBe(false)
    expect(score.primary.v43Signals).toBe(14)
    expect(score.sensitivity.v43Signals).toBe(14)
    expect(score.sensitivity.allSafety.maximumMissedOpportunityRegression).toMatchObject({ supported: 5, candidateMissed: ['THG'], baselineMissed: ['THG'], observed: 0, passes: true })
  })

  it('discloses the non-blind, overlapping-cohort status rather than claiming a fresh confirmation', () => {
    expect(reg.status).toContain('not-blind')
    expect(reg.registrationTiming.outcomeReadBeforeRegistration).toBe(true)
    expect(reg.cohort.independence).toContain('0/128')
    expect(reg.cohort.independence).toContain('117/128')
    expect(decision.decision).toBe('supplemental-fail')
    expect(decision.whatWouldNeedToPass).toContain('external human sign-off')
  })
})
