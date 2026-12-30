import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHADOW_BATCH, SHADOW_POLICY_HASH, US8_B1_EVIDENCE, US8_B1_SHADOW_OUT, buildUs8B1Shadow } from '../../scripts/research/v4-priority-us8-b1-shadow.mjs'
import { INDUSTRY_EVIDENCE } from '../../src/config/industry.js'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'

const ledger = buildUs8B1Shadow()
const evidence = JSON.parse(readFileSync(US8_B1_EVIDENCE, 'utf8'))
const scan = JSON.parse(readFileSync('docs/evidence/v4-semantic-risk-scan-1119-2026-12-30.json', 'utf8'))
const bySymbol = new Map(ledger.entries.map((entry) => [entry.symbol, entry]))
const recordBySymbol = new Map(evidence.records.map((record) => [record.symbol, record]))

describe('priority US8 B1 candidate shadow', () => {
  it('reproduces the committed B1 shadow ledger byte for byte', () => {
    expect(JSON.stringify(ledger, null, 2) + '\n').toBe(readFileSync(US8_B1_SHADOW_OUT, 'utf8'))
  })

  it('marks all eight records as candidate verified routes without changing publication', () => {
    expect(ledger.counts).toEqual({ records: 8, verifiedRoutes: 8, pendingModels: 0, unresolved: 0 })
    expect(ledger.candidateOnly).toBe(true)
    expect(ledger.writesPublicArtifact).toBe(false)
    expect(ledger.publicValuesChanged).toBe(false)
    expect(ledger.policyHashAtReview).toBe(SHADOW_POLICY_HASH)
    expect(SHADOW_POLICY_HASH).toBe(POLICY_V4_HASH)
    expect(POLICY_V4_HASH).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(SHADOW_BATCH).toBe('571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538')
    expect(JSON.parse(readFileSync('public/data/publish.json', 'utf8')).batch).toBe(SHADOW_BATCH)
    const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
    expect(artifact.coverage).toMatchObject({ valued: 929, refused: 190 })
    expect(artifact.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(8)
    expect(ledger.entries.map((entry) => entry.symbol)).toEqual(['NASDAQ:AGNC', 'NASDAQ:ARCC', 'NYSE:JXN', 'NYSE:LNC', 'NYSE:NLY', 'NYSE:RNR', 'NYSE:SYF', 'NYSE:WAL'])
  })

  it('verifies residual-income through original 10-K business evidence and existing industry classifications', () => {
    for (const entry of ledger.entries) {
      const record = recordBySymbol.get(entry.symbol)
      const existing = INDUSTRY_EVIDENCE[entry.symbol]
      expect(existing, entry.symbol).toBeTruthy()
      expect(entry.decision, entry.symbol).toBe('verified-route')
      expect(entry.route, entry.symbol).toBe('residual-income')
      expect(entry.financial, entry.symbol).toBe(true)
      expect(entry.modelApplicability, entry.symbol).toBe('verified')
      expect(entry.reasons, entry.symbol).toEqual([])
      expect(entry.conflicts, entry.symbol).toEqual([])
      expect(entry.usedForPublication, entry.symbol).toBe(false)
      expect(entry.priorIndustryEvidence, entry.symbol).toMatchObject({ industry: existing.industry, financial: existing.financial, life: existing.life === true, source: existing.source })
      expect(entry.business.financial, entry.symbol).toBe(true)
      expect(entry.business.category, entry.symbol).toBe(record.business.category)
      expect(entry.evidence.sources.filter((source) => source.type === 'sec-filing').length, entry.symbol).toBe(1)
    }
    expect(bySymbol.get('NASDAQ:AGNC').priorIndustryEvidence.industry).toBe('mortgage-reit')
    expect(bySymbol.get('NYSE:NLY').priorIndustryEvidence.industry).toBe('mortgage-reit')
    expect(bySymbol.get('NYSE:JXN').priorIndustryEvidence.life).toBe(true)
    expect(bySymbol.get('NYSE:LNC').priorIndustryEvidence.life).toBe(true)
    expect(bySymbol.get('NYSE:JXN').model.rationale).toContain('LIFE_BOOK_QUALITY')
    expect(bySymbol.get('NASDAQ:ARCC').priorIndustryEvidence.industry).toBe('financial')
    expect(bySymbol.get('NYSE:RNR').priorIndustryEvidence.industry).toBe('insurance')
    expect(bySymbol.get('NYSE:SYF').priorIndustryEvidence.industry).toBe('consumer-finance')
    expect(bySymbol.get('NYSE:WAL').priorIndustryEvidence.industry).toBe('bank')
  })

  it('uses original 10-K filings and verifies ARCC without an SIC while retaining identities', () => {
    const originalAccessions = {
      'NASDAQ:AGNC': '0001423689-26-000043', 'NASDAQ:ARCC': '0001287750-26-000006', 'NYSE:JXN': '0001822993-26-000022',
      'NYSE:LNC': '0000059558-26-000016', 'NYSE:NLY': '0001043219-26-000013', 'NYSE:RNR': '0000913144-26-000012',
      'NYSE:SYF': '0001601712-26-000006', 'NYSE:WAL': '0001628280-26-010336',
    }
    for (const record of evidence.records) {
      const filing = record.sources.find((source) => source.type === 'sec-filing')
      const row = scan.rows.find((item) => item.symbol === record.symbol)
      expect(filing, record.symbol).toMatchObject({ form: '10-K', accession: originalAccessions[record.symbol] })
      expect(filing.url, record.symbol).toMatch(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//)
      expect(filing.excerpt.length, record.symbol).toBeGreaterThan(100)
      expect(record.availableAt, record.symbol).toBe(filing.filedAt)
      expect(record.cik, record.symbol).toBe(row.sec.cik)
      expect(record.cik, record.symbol).toBe(row.sec.snapshotIssuerCik)
      const entry = bySymbol.get(record.symbol)
      expect(entry.identity.currentCik, record.symbol).toBe(record.cik)
      expect(entry.identity.snapshotCik, record.symbol).toBe(record.cik)
      expect(entry.identity.currentTicker, record.symbol).toBe(record.ticker)
    }
    const arcc = recordBySymbol.get('NASDAQ:ARCC')
    expect(bySymbol.get('NASDAQ:ARCC').screening.sic).toBeNull()
    expect(arcc.sources).toHaveLength(1)
    expect(arcc.sources[0].excerpt).toContain('business development company (“BDC”)')
    expect(arcc.filingSelectionNote).toContain('Original 10-K filed 2026-02-04')
    expect(recordBySymbol.get('NASDAQ:AGNC').sources[0].excerpt).toContain('Agency residential mortgage-backed securities')
    expect(recordBySymbol.get('NYSE:NLY').sources[0].excerpt).toContain('real estate investment trust')
    expect(recordBySymbol.get('NYSE:JXN').sources[0].excerpt).toContain('Retail Annuities')
    expect(recordBySymbol.get('NYSE:LNC').sources[0].excerpt).toContain('insurance and retirement businesses')
    expect(recordBySymbol.get('NYSE:RNR').sources[0].excerpt).toContain('global provider of reinsurance and insurance')
    expect(recordBySymbol.get('NYSE:SYF').sources[0].excerpt).toContain('premier consumer financial services company')
    expect(recordBySymbol.get('NYSE:SYF').sources[0].excerpt).toContain('savings and loan holding company and financial holding company')
    expect(recordBySymbol.get('NYSE:WAL').sources[0].excerpt).toContain('bank holding company')
  })

  it('keeps B1 verification separate from the unresolved B2 machine pass', () => {
    expect(ledger.relatedB2MachinePass).toMatchObject({ file: 'docs/evidence/v4-priority-us8-b2-shadow-2026-12-30.json', counts: { names: 8, pointEstimateReady: 0, complete: 0, bookCompleteTangiblePending: 6, incomplete: 2 } })
    const b2 = JSON.parse(readFileSync(ledger.relatedB2MachinePass.file, 'utf8'))
    expect(b2.counts).toEqual(ledger.relatedB2MachinePass.counts)
    expect(ledger.notes.join(' ')).toContain('does not resolve any B2 data gap')
  })
})
