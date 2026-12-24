import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCurrentV3Artifact } from '../../scripts/lib/signal-batch.mjs'
import { CURRENT_V3_SHA256 } from '../../scripts/signal-policy.mjs'

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')

describe('v3 historical control (governance G2)', () => {
  it('is byte-identical to the pre-repair d499203 artifact', () => {
    const bytes = readFileSync('public/data/intrinsic/v3-current.json')
    expect(sha(bytes)).toBe(CURRENT_V3_SHA256)
    expect(CURRENT_V3_SHA256).toBe('bea6d5d8f9215714184afae082922527767a989895fcb36610d0a6b1375169f7')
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
