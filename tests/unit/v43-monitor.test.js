import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
const read=(p)=>JSON.parse(readFileSync(resolve(process.cwd(),p),'utf8'))
const s=read('scripts/research/v4-option3-v43-monitor-status-2026-12-20.json')
const p=read('scripts/research/v4-option3-v43-monitor-policy.json')
describe('V4.3 active monitoring',()=>{
  it('is green on the cutover snapshot with no failed integrity checks',()=>{
    expect(s.status).toBe('green'); expect(s.failedChecks).toEqual([]); expect(s.checks.signalArtifactRebuilds).toBe(true)
    expect(s.checks.allCandidateRulesHold).toBe(true); expect(s.checks.candidateSubsetOfV3Positive).toBe(true); expect(s.checks.valuedNotBelow90PctBaseline).toBe(true)
    expect(s.snapshot).toMatchObject({universe:1119,valued:907,refused:212,v3Positive:220,signals:138,pointEstimateAllowedSignals:88,warningTotal:5246})
    expect(s.drift.delta).toEqual({valued:0,signals:0,v3Positive:0,pointEstimateAllowed:0})
  })
  it('keeps explicit pause/rollback triggers and does not change the frozen gate',()=>{
    expect(p.thresholds.valuedRelativeFloor).toBe(0.9); expect(p.thresholds.maximumRefusalRate).toBe(0.25)
    expect(p.escalation.hardRollbackTriggers.some(x=>x.includes('lower95 <= 0'))).toBe(true)
    expect(p.escalation.hardRollbackTriggers.some(x=>x.includes('both 10% margins'))).toBe(true)
    expect(p.notes.join(' ')).toContain('do not alter the frozen V4.3 candidate')
  })
})
