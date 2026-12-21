import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const s = read('scripts/research/v4-option3-v43-identity-corrected-synthesis-2026-12-21.json')
const by = new Map(s.samples.map((x) => [x.sample, x]))

describe('identity-corrected V4.3 sensitivity (same-CIK rows only)', () => {
  it('is explicitly partial and leaves the original synthesis intact', () => {
    expect(s.status).toBe('sensitivity-only-identity-corrected-including-missing-cik-replay')
    expect(s.missingCikApplied).toHaveLength(7)
    expect(s.appliedCorrections).toHaveLength(11)
    expect(s.appliedCorrections.every((x) => x.unchangedCik > 0)).toBe(true)
    const original = read('scripts/research/v4-option3-v43-evidence-synthesis.json')
    expect(original.samples.find((x) => x.sample === 'spy-2013q1').candidateSignals).toBe(32)
    expect(by.get('spy-2013q1').candidateSignals).toBe(31)
  })
  it('records the changed sample sensitivities without upgrading them to a new gate', () => {
    expect(by.get('2015-mdy-v2')).toMatchObject({ candidateSignals: 64, candidateResolved: 47, difference: 0.0288, lower95: -0.0406 })
    expect(by.get('spy-2015')).toMatchObject({ candidateSignals: 46, baselineResolved: 65, difference: 0.0158 })
    expect(by.get('spy-2014')).toMatchObject({ candidateSignals: 44, candidateResolved: 39, difference: 0.096 })
    expect(by.get('spy-2013')).toMatchObject({ candidateSignals: 26, candidateResolved: 24 })
    expect(by.get('spy-2016q1')).toMatchObject({ candidateSignals: 37, candidateResolved: 34 })
    expect(by.get('spy-2012q3')).toMatchObject({ candidateSignals: 43, candidateResolved: 37, baselineResolved: 54, baselineOverturned: 26, difference: 0.022, lower95: -0.0556 })
  })
})