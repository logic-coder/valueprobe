import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const FROZEN_POLICY_SHA256 = 'bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5'
const samplePath = 'scripts/research/v4-evidence/spdr-russell-1000-release-sample-2015.json'
const panelPath = 'scripts/research/v4-release-outcome-panel-2015.json'
const scorePath = 'public/research/v4-release-sample-outcome-score.json'
const frozenPath = 'scripts/research/v4-evidence/v4-release-sample-2015-frozen-published-values-bfd058cf.json'
const sample = read(samplePath)
const panel = read(panelPath)
const score = read(scorePath)
const frozen = read(frozenPath)

describe('frozen 2015 release sample policy binding', () => {
  it('keeps the sealed sample and its outcome panel on the policy that selected it', () => {
    expect(sample.candidate).toEqual({ policyVersion: 'v4-shadow-12', policySha256: FROZEN_POLICY_SHA256 })
    expect(panel.candidate).toEqual(sample.candidate)
    expect(frozen.policyVersion).toBe('v4-shadow-12')
    expect(frozen.policySha256).toBe(FROZEN_POLICY_SHA256)
    expect(frozen.sourceScore.policySha256).toBe(FROZEN_POLICY_SHA256)
  })

  it('matches the frozen sample, panel and score hashes', () => {
    expect(frozen.sample.sha256).toBe(sha(samplePath))
    expect(frozen.sourcePanel.sha256).toBe(sha(panelPath))
    expect(frozen.sourceScore.sha256).toBe(sha(scorePath))
  })

  it('freezes one old-policy published value per scored security', () => {
    expect(Object.keys(frozen.values)).toHaveLength(score.securities.length)
    expect(frozen.counts).toEqual({ securities: 194, valued: 134, refused: 60, quoteComparable: 0 })
    for (const row of score.securities) {
      const value = frozen.values[String(row.cik)]
      expect(value, row.ticker).toBeTruthy()
      expect(value.ticker).toBe(row.ticker)
      expect(value.status).toBe(row.symmetricBlend.outputStatus)
      expect(value.value).toBe(row.symmetricBlend.outputStatus === 'ok' ? row.symmetricBlend.fairValue : null)
      expect(value.inputs.comparability).toBe(row.symmetricBlend.comparability ?? null)
      expect(value.inputs.pointEstimateAllowed).toBe(row.symmetricBlend.quoteComparable === true)
    }
  })
})
