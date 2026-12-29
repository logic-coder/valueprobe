import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCurrentV3Artifact } from '../../scripts/lib/signal-batch.mjs'
import { CURRENT_V3_SHA256 } from '../../scripts/signal-policy.mjs'
import { POLICY_V1_HASH } from '../../src/lib/policy.js'

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')

describe('v3 historical control (governance G2)', () => {
  it('pins the current v3 comparator to its policy identity and release digest', () => {
    const bytes = readFileSync('public/data/intrinsic/v3-current.json')
    const artifact = JSON.parse(bytes.toString('utf8'))
    expect(artifact.policyVersion).toBe('v3')
    expect(artifact.policyHash).toBe(POLICY_V1_HASH)
    expect(sha(bytes)).toBe(CURRENT_V3_SHA256)
    expect(CURRENT_V3_SHA256).toMatch(/^[a-f0-9]{64}$/)
  })

  it('can still be rebuilt deterministically from the restored v3-facing snapshot fields', () => {
    const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
    const rebuilt = buildCurrentV3Artifact({ root: process.cwd(), generatedAt: artifact.generatedAt })
    expect(sha(Buffer.from(rebuilt.text))).toBe(CURRENT_V3_SHA256)
  })

  it('does not let repaired statement evidence rewrite the old v3 currency field', () => {
    for (const symbol of ['HKSE:00005', 'HKSE:00700', 'HKSE:00001']) {
      const snapshot = JSON.parse(readFileSync('public/data/' + symbol.replace(':', '-') + '.json', 'utf8'))
      expect(snapshot.reporting_currency).toBeNull()
      expect(snapshot.reporting_currency_source).toBeNull()
      expect(snapshot.statement_currency).toBeTruthy()
      expect(snapshot.statement_currency_evidence.sourceUrl).toMatch(/^https?:/)
    }
  })
})
