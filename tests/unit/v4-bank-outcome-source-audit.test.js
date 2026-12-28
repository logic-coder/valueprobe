import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildSourceAudit, readSourceSnapshot, sourceFilesDigest, sourceSnapshotContentSha256 } from '../../scripts/research/v4-bank-residual-income-source-audit.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const audit = read('docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json')
const ledger = read('scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json')
const snapshot = readSourceSnapshot()
const fields = ['netIncomeToCommon', 'tangibleCommonEquity', 'commonDividends', 'commonRepurchases', 'commonIssuance']
const statuses = ['direct', 'derived', 'requires-note']

describe('FY2025 bank residual-income outcome source-field audit', () => {
  it('audits all 42 canonical issuers and is explicitly pre-entry, FY2025-only, and not an outcome run', () => {
    expect(audit.role).toBe('v4-bank-residual-income-outcome-source-audit')
    expect(audit.period).toBe('FY2025')
    expect(audit.outcomeRead).toBe(false)
    expect(audit.registrationId).toBe(ledger.registrationId)
    expect(audit.scope).toMatchObject({
      listings: 47,
      issuerClusters: 42,
      primaryIssuers: 42,
      modelCoveredIssuers: 41,
    })
    expect(audit.issuers).toHaveLength(42)
    expect(audit.issuers.map((row) => row.symbol).sort()).toEqual(ledger.issuers.map((row) => row.canonicalSymbol).sort())
    expect(audit.issuers.filter((row) => row.market === 'US')).toHaveLength(31)
    expect(audit.issuers.filter((row) => row.market === 'A-share')).toHaveLength(10)
    expect(audit.issuers.filter((row) => row.market === 'HK')).toHaveLength(1)
    expect(audit.issuers.find((row) => row.symbol === 'NASDAQ:FCNCA').modelCovered).toBe(false)
    expect(audit.issuers.filter((row) => row.modelCovered)).toHaveLength(41)
    expect(audit.summary).not.toHaveProperty('benchmarkImprovement')
    expect(audit.summary).not.toHaveProperty('worstDecile')
    expect(audit.issuers.every((row) => row.source.periodEnd === '2025-12-31')).toBe(true)
  })

  it('reports the frozen-field coverage counts and the 38 issuers needing annual-report notes', () => {
    const expected = {
      netIncomeToCommon: { direct: 30, derived: 1, 'requires-note': 11 },
      tangibleCommonEquity: { direct: 0, derived: 28, 'requires-note': 14 },
      commonDividends: { direct: 18, derived: 1, 'requires-note': 23 },
      commonRepurchases: { direct: 29, derived: 0, 'requires-note': 13 },
      commonIssuance: { direct: 10, derived: 5, 'requires-note': 27 },
    }
    for (const field of fields) {
      const counts = { direct: 0, derived: 0, 'requires-note': 0 }
      for (const issuer of audit.issuers) counts[issuer.fieldStatus[field]] += 1
      expect(counts).toEqual(expected[field])
      expect(audit.summary.totals[field]).toEqual(expected[field])
      for (const issuer of audit.issuers) {
        expect(statuses).toContain(issuer.fieldStatus[field])
        expect(typeof issuer.fields[field].method).toBe('string')
        expect(issuer.fields[field].method.trim().length).toBeGreaterThan(0)
      }
    }
    const allFive = audit.issuers.filter((issuer) => issuer.manualExtractionRequired.length === 0).map((issuer) => issuer.symbol).sort()
    expect(allFive).toEqual(['NYSE:BNY', 'NYSE:COF', 'NYSE:MTB', 'NYSE:USB'])
    expect(audit.summary.allFiveAvailable.slice().sort()).toEqual(allFive)
    expect(audit.summary.manualExtractionRequired).toBe(38)
    expect(audit.summary.byMarket.US).toMatchObject({ issuers: 31, allFiveAvailable: ['NYSE:BNY', 'NYSE:COF', 'NYSE:MTB', 'NYSE:USB'] })
    expect(audit.summary.byMarket['A-share'].allFiveAvailable).toEqual([])
    expect(audit.summary.byMarket.HK.allFiveAvailable).toEqual([])
  })

  it('records the known field-specific gaps without treating absence as zero', () => {
    const by = new Map(audit.issuers.map((row) => [row.symbol, row]))
    expect(by.get('NYSE:JPM').fieldStatus).toMatchObject({
      netIncomeToCommon: 'direct',
      tangibleCommonEquity: 'derived',
      commonDividends: 'requires-note',
      commonRepurchases: 'direct',
      commonIssuance: 'requires-note',
    })
    expect(by.get('NYSE:JPM').fields.tangibleCommonEquity.method).toContain('goodwill')
    expect(by.get('SHSE:600036').fieldStatus.tangibleCommonEquity).toBe('derived')
    expect(by.get('SHSE:600036').fieldStatus.commonDividends).toBe('requires-note')
    expect(by.get('SHSE:601398').fieldStatus.tangibleCommonEquity).toBe('requires-note')
    expect(by.get('HKSE:00005').fieldStatus).toMatchObject({
      netIncomeToCommon: 'direct',
      tangibleCommonEquity: 'requires-note',
      commonDividends: 'requires-note',
      commonRepurchases: 'direct',
      commonIssuance: 'direct',
    })
    expect(by.get('NASDAQ:FCNCA').manualExtractionRequired.length).toBeGreaterThan(0)
    for (const issuer of audit.issuers) {
      for (const field of fields) {
        if (issuer.fieldStatus[field] === 'requires-note') {
          expect(issuer.fields[field]).not.toHaveProperty('value')
        }
      }
    }
  })

  it('records source-specific regression facts for HSBC ordinary profit, MTB option proceeds, PNFP negative issuance and PB zero-preferred dividends', () => {
    const by = new Map(audit.issuers.map((row) => [row.symbol, row]))
    const hsbc = by.get('HKSE:00005').fields.netIncomeToCommon
    expect(hsbc).toMatchObject({
      status: 'direct',
      value: 148321737600,
    })
    expect(hsbc.evidence).toMatchObject({
      profitAttributable: 148321737600,
      perpetualCapitalProfit: 8315070400,
      nciProfit: 5946364800,
      profitForPeriod: 162583172800,
      identity: 'profitForPeriod = profitAttributable + perpetualCapitalProfit + nciProfit',
    })
    expect(hsbc.evidence.profitAttributable + hsbc.evidence.perpetualCapitalProfit + hsbc.evidence.nciProfit)
      .toBe(hsbc.evidence.profitForPeriod)
    const mtb = by.get('NYSE:MTB')
    expect(mtb.manualExtractionRequired).toEqual([])
    expect(mtb.fields.commonIssuance).toMatchObject({
      status: 'derived',
      value: 19000000,
      method: 'employee-plan common issuance proceeds: ProceedsFromStockOptionsExercised',
    })
    expect(mtb.fields.commonIssuance.evidence[0]).toMatchObject({ name: 'ProceedsFromStockOptionsExercised', val: 19000000, filed: '2026-02-18' })
    const pnfp = by.get('NYSE:PNFP').fields.commonIssuance
    expect(pnfp.status).toBe('requires-note')
    expect(pnfp).not.toHaveProperty('value')
    expect(pnfp.evidence.issuance.val).toBeLessThan(0)
    expect(pnfp.method).toContain('negative')
    const pb = by.get('NYSE:PB').fields.commonDividends
    expect(pb).toMatchObject({ status: 'derived', value: 221437000 })
    expect(pb.evidence.prefShares.val).toBe(0)
    expect(pb.evidence.divTotal.val).toBe(221437000)
    expect(pb.method).toContain('preferred shares outstanding reported zero')
  })

  it('pins every raw source file and rebuilds the committed audit from the compact snapshot', () => {
    expect(snapshot.role).toBe('v4-bank-residual-income-source-snapshot')
    expect(snapshot.period).toBe('FY2025')
    expect(snapshot.outcomeRead).toBe(false)
    expect(snapshot.auditDate).toBe('2026-12-28')
    expect(snapshot.registrationId).toBe(ledger.registrationId)
    expect(snapshot.scope).toEqual({ listingRows: 47, issuerClusters: 42 })
    expect(snapshot.sourceFiles).toHaveLength(64)
    expect(snapshot.sourceFiles.filter((row) => row.kind === 'sec-companyfacts')).toHaveLength(31)
    expect(snapshot.sourceFiles.filter((row) => row.kind === 'eastmoney-annual')).toHaveLength(33)
    expect(snapshot.sourceFiles.filter((row) => row.market === 'US')).toHaveLength(31)
    expect(snapshot.sourceFiles.filter((row) => row.market === 'A-share')).toHaveLength(30)
    expect(snapshot.sourceFiles.filter((row) => row.market === 'HK')).toHaveLength(3)
    for (const row of snapshot.sourceFiles) {
      expect(row.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(row.bytes).toBeGreaterThan(0)
    }
    expect(audit.sourceSnapshot).toMatchObject({
      file: 'scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz',
      rawFiles: snapshot.sourceFiles.length,
      period: 'FY2025',
      outcomeRead: false,
      contentSha256: sourceSnapshotContentSha256(snapshot),
      rawFilesDigestSha256: sourceFilesDigest(snapshot.sourceFiles),
    })
    expect(JSON.stringify(buildSourceAudit(snapshot), null, 2) + '\n').toBe(readFileSync('docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json', 'utf8'))
  })

  it('contains only FY2025 source rows, so no future outcome window can enter the audit', () => {
    const usSymbols = snapshot.sourceFiles.filter((row) => row.kind === 'sec-companyfacts').map((row) => row.symbol)
    expect(usSymbols.sort()).toEqual(ledger.issuers.filter((row) => /^(NYSE|NASDAQ):/.test(row.canonicalSymbol)).map((row) => row.canonicalSymbol).sort())
    for (const symbol of usSymbols) {
      const facts = snapshot.usFacts[symbol].facts
      for (const concepts of Object.values(facts)) {
        for (const concept of Object.values(concepts)) {
          for (const rows of Object.values(concept.units)) {
            expect(rows.length).toBeGreaterThan(0)
            for (const row of rows) {
              expect(row.form).toBe('10-K')
              expect(row.end).toBe('2025-12-31')
              expect(row.filed >= '2026-01-01').toBe(true)
            }
          }
        }
      }
    }
    for (const [symbol, statements] of Object.entries(snapshot.ahStatements)) {
      expect(['HKSE:00005', ...ledger.issuers.filter((row) => /^(SHSE|SZSE):/.test(row.canonicalSymbol)).map((row) => row.canonicalSymbol)]).toContain(symbol)
      for (const rows of Object.values(statements)) {
        for (const row of rows) expect(String(row.REPORT_DATE).startsWith('2025-12-31')).toBe(true)
      }
    }
    expect(audit.sourceSnapshot.period).toBe('FY2025')
  })
})
