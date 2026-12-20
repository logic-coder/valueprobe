import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
const read=(p)=>JSON.parse(readFileSync(resolve(process.cwd(),p),'utf8'))
const r=read('scripts/research/v4-option3-v43-power-robustness.json')
describe('V4.3 power and robustness report',()=>{
  it('keeps the marginal pass and overlap caveat',()=>{
    expect(r.findings).toMatchObject({positivePointSamples:9,totalSamples:9,samplesWithLower95Positive:2})
    expect(r.findings.naiveInverseVariance.z).toBe(3.15)
    expect(r.findings.naiveCaveat).toContain('overlap')
  })
  it('reports planning power without changing the registered gate',()=>{
    expect(r.approximateNormalPower.powerIfGateEffectTrue).toBeCloseTo(0.5113606439907914,12)
    expect(r.approximateNormalPower.clustersFor80PctPower).toBe(102)
    expect(r.approximateNormalPower.clustersFor90PctPower).toBe(141)
    expect(r.scenarioPowerAt46Clusters.find(x=>x.name==='midcap_repaired_sensitivity').power).toBeCloseTo(0.14247217663267853,12)
    expect(r.leaveOneSampleOutNaive.minZ).toBeGreaterThan(2)
    expect(r.leaveOneSampleOutNaive.maxZ).toBeLessThan(4)
  })
})
