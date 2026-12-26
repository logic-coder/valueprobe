import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildShareCapitalCoverage, SHARE_CAPITAL_EVIDENCE_PATH, SHARE_CAPITAL_COVERAGE_PATH } from '../../scripts/research/v4-residual-income-share-capital-coverage.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

describe('residual-income share-capital coverage', () => {
  it('covers all 21 non-US candidate signals from 13 latest-pit A-share share-capital filings', () => {
    const audit = buildShareCapitalCoverage()
    expect(audit.summary).toEqual({
      shareCapitalSymbols: 13, nonUsCandidateSignals: 21, covered: 21, missing: 0,
      directAShare: 13, mappedHkPeer: 8, preferredSharesSeparateSymbols: 6,
      treasurySharesPresent: 0, usCandidatesOutOfScope: 9,
    })
    expect(audit.details.every((row) => row.reportDate === '2026-09-30' && row.noticeDate <= '2026-12-25' && row.shareCapital > 0)).toBe(true)
    expect(audit.details.find((row) => row.symbol === 'HKSE:00939')).toMatchObject({
      shareCapitalSourceSymbol: 'SHSE:601939', mapping: 'same-issuer-A/H-crossListing-peer', shareCapital: 261600000000,
    })
    expect(audit.details.find((row) => row.symbol === 'SHSE:600036')).toMatchObject({ mapping: 'same-A-share-listing', shareCapital: 25220000000 })
  })

  it('pins the fetched evidence hash and records the unresolved treasury/cross-check caveats', () => {
    const audit = buildShareCapitalCoverage()
    const text = readFileSync(SHARE_CAPITAL_EVIDENCE_PATH)
    expect(audit.source.evidenceSha256).toBe(createHash('sha256').update(text).digest('hex'))
    expect(JSON.parse(text).akshare).toBe('1.17.31')
    expect(audit.definition.shareCapital).toContain('TreasuryShares is null/absent')
    expect(audit.definition.hkMapping).toContain('needs source-level cross-validation')
    expect(read(SHARE_CAPITAL_COVERAGE_PATH)).toEqual(audit)
  })
})
