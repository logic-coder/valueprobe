import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
const d=JSON.parse(readFileSync(resolve(process.cwd(),'scripts/research/v4-option3-v43-structural-diagnosis.json'),'utf8'))
describe('V4.3 structural diagnosis',()=>{
  it('attributes the +.0855 difference to selection on excluded high-overturn signals',()=>{
    expect(d.primaryDecomposition.baseline.signals).toBe(49)
    expect(d.primaryDecomposition.kept.signals).toBe(32)
    expect(d.primaryDecomposition.removed.signals).toBe(17)
    expect(d.primaryDecomposition.removed.classification).toMatchObject({overturned:13,'continuation-dependent':3,'insufficient-evidence':1})
    expect(d.primaryDecomposition.difference).toBeCloseTo(0.085507,6)
    expect(d.primaryDecomposition.selectedOutOverturnRate).toBeCloseTo(13/16,6)
    expect(d.primaryDecomposition.keptOverturnRate).toBeCloseTo(17/30,6)
  })
  it('does not turn post-gate mechanisms into new thresholds',()=>{
    expect(d.exclusionReasons.v3MarginBelow10).toMatchObject({n:10,classification:{overturned:7,'continuation-dependent':3}})
    expect(d.exclusionReasons.anchorMarginBelow10).toMatchObject({n:7,classification:{overturned:6,'insufficient-evidence':1}})
    expect(d.pointEstimateAllowed.removedPointAllowed).toBe(17)
    expect(d.pointEstimateAllowed.removedNotPointAllowed).toBe(0)
    expect(d.proposals.every(p=>p.status==='hypothesis-only-not-a-gate')).toBe(true)
  })
})
