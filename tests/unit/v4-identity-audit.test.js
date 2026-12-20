import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  classifyQuote,
  descriptionFlags,
  issuerNameMatches,
} from '../../scripts/research/v4-security-identity.mjs'
import { buildIdentityAudit, verifyIdentityAudit } from '../../scripts/research/v4-identity-audit-2013q1.mjs'

const root = process.cwd()
const audit = buildIdentityAudit(root)

describe('general identity rules (no ticker blacklist)', () => {
  it('matches issuer names through legal suffixes and settlement abbreviations', () => {
    expect(issuerNameMatches('Comcast Corp. (Class A)', 'COMCAST HOLDINGS CORP 2.0% EX')).toBe(true)
    expect(issuerNameMatches('General Electric Co.', 'GEN ELEC CO;COM USD0.06')).toBe(true)
    expect(issuerNameMatches('3M Co.', '3M COMPANY;COM USD0.01')).toBe(true)
    expect(issuerNameMatches('DaVita, Inc.(a)', 'DAVITA HEALTHCARE PARTNERS INC')).toBe(true)
    expect(issuerNameMatches('Dollar General Corp.(a)', 'DOLLAR GEN CORP NEW COM STK')).toBe(true)
    expect(issuerNameMatches('Public Service Enterprise Group, Inc.', 'PUB SVC ENTERPRISE GROUP INC')).toBe(true)
    expect(issuerNameMatches('Aon PLC', 'AON PLC ORD SHS CL A NEW (UK)')).toBe(true)
  })

  it('rejects a different issuer even when the ticker is reused', () => {
    expect(issuerNameMatches('Baker Hughes, Inc.', 'BAKER MICHAEL CORP')).toBe(false)
    expect(issuerNameMatches('The Bank of New York Mellon Corp.', 'BLACKROCK NEW YORK MUNICIPAL I')).toBe(false)
    expect(issuerNameMatches('Prudential Financial, Inc.', 'CORP ASSET CABCO 7.62% 3/01/97')).toBe(false)
    // Same ticker BKR with the matching Baker Hughes description would verify: the rule is description/name based.
    expect(classifyQuote({ securityName: 'Baker Hughes, Inc.', quote: { ticker: 'BKR', description: 'BAKER HUGHES INC COM' } }).status).toBe('verified-common')
  })

  it('flags debt, preferred and fund descriptions', () => {
    expect(descriptionFlags('COMCAST HOLDINGS CORP 2.0% EX')).toEqual(expect.arrayContaining(['DESCRIPTION_DEBT_OR_EXCHANGEABLE', 'DESCRIPTION_COUPON_OR_RATE']))
    expect(descriptionFlags('SLM CORPORATION PFD SER B')).toContain('DESCRIPTION_PREFERRED')
    expect(descriptionFlags('BLACKROCK NEW YORK MUNICIPAL I')).toContain('DESCRIPTION_FUND_OR_TRUST')
    expect(descriptionFlags('CORP ASSET CABCO 7.62% 3/01/97')).toEqual(expect.arrayContaining(['DESCRIPTION_FUND_OR_TRUST', 'DESCRIPTION_COUPON_OR_RATE']))
    expect(descriptionFlags('3M COMPANY;COM USD0.01')).toEqual([])
    expect(descriptionFlags('VORNADO REALTY TRUST')).toEqual([])
  })

  it('separates wrong security from unresolved needs-review and applies dated corrections', () => {
    const mismatch = classifyQuote({ securityName: 'Avago Technologies Ltd', quote: { ticker: 'AVGO', description: 'BROADCOM INC COM' } })
    expect(mismatch.status).toBe('needs-review')
    expect(mismatch.reasons).toContain('ISSUER_NAME_MISMATCH')
    const debt = classifyQuote({ securityName: 'Prudential Financial, Inc.', quote: { ticker: 'PFH', description: 'CORP ASSET CABCO 7.62% 3/01/97' } })
    expect(debt.status).toBe('wrong-security')
    const corrected = classifyQuote({
      securityName: 'Baker Hughes, Inc.', quote: { ticker: 'BKR', description: 'BAKER MICHAEL CORP' },
      correction: { status: 'wrong-security', reasonCodes: ['ISSUER_NAME_MISMATCH'] },
    })
    expect(corrected.status).toBe('wrong-security')
  })
})

describe('2013Q1 identity audit artifact', () => {
  it('accounts for every quote row and every holding', () => {
    expect(audit.status).toBe('audit-complete-corrected-quote-pending')
    expect(audit.counts).toMatchObject({
      holdings: 500, identityLeadMatched: 255, identityLeadUnmatched: 245,
      quoteMatched: 149, quoteVerifiedCommon: 144, quoteWrongSecurity: 5, quoteNeedsReview: 0, quoteNotFoundAfterLead: 106,
    })
    expect(audit.counts.holdingDispositions).toEqual({ 'verified-common': 144, 'identity-unresolved': 245, 'quote-not-found': 106, 'wrong-security': 5 })
    const sum = Object.values(audit.counts.holdingDispositions).reduce((left, right) => left + right, 0)
    expect(sum).toBe(500)
    expect(audit.holdingsDisposition).toHaveLength(500)
    expect(new Set(audit.holdingsDisposition.map((row) => row.disposition))).toEqual(new Set(['verified-common', 'wrong-security', 'quote-not-found', 'identity-unresolved']))
    expect(audit.holdingsDisposition.every((row) => row.line >= 1 && row.line <= 500)).toBe(true)
  })

  it('pins the five mismatches and their ordinary successors without inventing a same-date price', () => {
    expect(audit.unmatchedQuotes.map((row) => row.settlementTicker).sort()).toEqual(['BKR', 'BNY', 'CCZ', 'PFH', 'SLMBP'])
    expect(audit.corrections).toHaveLength(5)
    const byTicker = Object.fromEntries(audit.corrections.map((row) => [row.settlementTicker, row]))
    expect(byTicker.CCZ.correctSecurity).toMatchObject({ cik: 1166691, ticker: 'CMCSA', cusip: '20030N101' })
    expect(byTicker.SLMBP.correctSecurity).toMatchObject({ cik: 1032033, ticker: 'SLM', cusip: '78442P106' })
    expect(byTicker.BKR.correctSecurity).toMatchObject({ cik: 808362, ticker: 'BHI', cusip: '057224107' })
    expect(byTicker.BKR.correctSecurity.cik).not.toBe(byTicker.BKR.leadCik)
    expect(byTicker.BNY.correctSecurity).toMatchObject({ cik: 1390777, ticker: 'BK' })
    expect(byTicker.PFH.correctSecurity).toMatchObject({ cik: 1137774, ticker: 'PRU' })
    for (const row of audit.corrections) {
      expect(row.quoteStatus).toMatch(/^pending-/)
      expect(row.correctSecurity.ticker).not.toBe(row.settlementTicker)
      expect(row.evidence.length).toBeGreaterThan(0)
      expect(row.invalidation).toBeTruthy()
    }
    expect(audit.sourceArchive.archivePresentLocally).toBe(false)
    expect(audit.sourceArchive.downloadAttempts[0]).toMatchObject({ httpStatus: 403 })
    expect(audit.sourceChecks.every((check) => check.matches)).toBe(true)
  })

  it('reproduces the original score and the CCZ-removal sensitivity but does not claim a corrected score', () => {
    const rows = Object.fromEntries(audit.impactDiagnostic.rows.map((row) => [row.label, row]))
    expect(rows['original-as-frozen']).toMatchObject({ n: 46, selected: 30 })
    expect(rows['original-as-frozen'].diff).toBeCloseTo(0.08550724637681162, 12)
    expect(rows['original-as-frozen'].lower95).toBeCloseTo(0.0059970014992503096, 12)
    expect(rows['remove-CCZ']).toMatchObject({ n: 45, selected: 29 })
    expect(rows['remove-CCZ'].diff).toBeCloseTo(0.08045977011494254, 12)
    expect(rows['remove-CCZ'].lower95).toBe(0)
    expect({ ...rows['remove-all-five-wrong-security-rows'], label: 'remove-CCZ' }).toEqual(rows['remove-CCZ'])
    expect(audit.impactDiagnostic.note).toContain('Provisional sensitivity only')
    expect(audit.nextSteps.join(' ')).toContain('cnsfails201306a.zip')
  })

  it('scans the other frozen settlement cohorts and separates wrong security from needs-review', () => {
    expect(audit.cohortScan.cohorts.length).toBe(10)
    const byName = Object.fromEntries(audit.cohortScan.cohorts.map((cohort) => [cohort.cohort, cohort]))
    expect(byName['spy-500-2013q1'].counts).toMatchObject({ 'verified-common': 144, 'wrong-security': 5, 'needs-review': 0 })
    expect(byName['spy-500-2014'].flagged.map((row) => row.ticker)).toEqual(expect.arrayContaining(['AVGO', 'FIS', 'PFH']))
    expect(byName['spy-500-2014'].flagged.find((row) => row.ticker === 'AVGO').classification).toBe('needs-review')
    expect(byName['spy-500-2014'].flagged.find((row) => row.ticker === 'PFH').classification).toBe('wrong-security')
    expect(byName['midcap-400-2014'].counts['needs-review']).toBe(7)
    expect(byName['spy-500-2012q3'].flagged.every((row) => row.ticker !== 'CCZ')).toBe(true)
    expect(audit.cohortScan.unclassifiedPipelines).toContain('midcap-400-quote-evidence-2013.json')
  })

  it('verifies byte-for-byte and leaves the original score/decision untouched', () => {
    expect(verifyIdentityAudit(root)).toMatchObject({ ok: true })
    const committed = JSON.parse(readFileSync(resolve(root, 'scripts/research/v4-evidence/spy-500-2013q1-identity-audit-2026-12-20.json'), 'utf8'))
    expect(committed.originalArtifactsSha256.score).toMatch(/^[0-9a-f]{64}$/)
    expect(committed.originalArtifactsSha256.decision).toMatch(/^[0-9a-f]{64}$/)
    expect(committed.originalArtifactsSha256.score).toBe(audit.originalArtifactsSha256.score)
    expect(audit.originalArtifactsSha256).toMatchObject({
      preregistration: 'f7261457a2375c6b250ac87b289e03afee6f47dffcc5359351b28cf1d2cbc3cd',
      holdings: '799e3c337b5fe797b673dd407404291ae5b8ecc7dab8f4698ecd45ea7e70a7bf',
      quoteEvidence: '4530186112f18db4f036b4326a958c381a8612c57975ad06ca8958a277a03f13',
      identityLeads: 'd907cb3f96e6ff55e47fa6e93bf8e1bca44bfb3b9b386c07bf2d93cfb920764b',
    })
  })
})
