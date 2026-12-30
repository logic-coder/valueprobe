import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildScan, QUEUE_OUT, SCAN_OUT, SEC_INDEX } from '../../scripts/research/v4-semantic-risk-scan.mjs'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'

const { priorityQueue, semanticScan } = buildScan()
const bySymbol = new Map(semanticScan.rows.map((row) => [row.symbol, row]))
const queueBySymbol = new Map(priorityQueue.rows.map((row) => [row.symbol, row]))

describe('priority review queue and semantic risk scan', () => {
  it('reproduces the 60-name queue and the reference provenance', () => {
    expect(priorityQueue.counts.total).toBe(60)
    expect(priorityQueue.counts.positive).toBe(58)
    expect(priorityQueue.counts.added).toBe(2)
    expect(priorityQueue.counts.referenceMembers).toBe(42)
    expect(queueBySymbol.get('NASDAQ:UBSI').queueSource).toBe('added-negative-margin')
    expect(queueBySymbol.get('NASDAQ:IBKR').queueSource).toBe('added-negative-margin')
    expect(queueBySymbol.get('NASDAQ:CMCSA').referenceMember).toBe(true)
    for (const row of priorityQueue.rows) {
      expect(row.baselinePressure, row.symbol).toBeTruthy()
      expect(row.perShareBasis, row.symbol).toBeTruthy()
      expect(row.reviewLevel, row.symbol).toMatch(/^(primary-source-registered|primary-source-open|machine-screened)$/)
    }
  })

  it('registers the new primary-source findings and keeps their old values withdrawn', () => {
    expect(Object.keys(KNOWN_FACT_ISSUES)).toEqual(['NASDAQ:BPOP', 'NASDAQ:WTFC', 'NYSE:RJF', 'NASDAQ:UBSI', 'NASDAQ:IBKR', 'NYSE:ELV', 'NYSE:VICI', 'NYSE:ELS'])
    for (const symbol of Object.keys(KNOWN_FACT_ISSUES)) {
      const row = bySymbol.get(symbol)
      expect(row.knownIssueId).toBe(KNOWN_FACT_ISSUES[symbol].id)
      expect(row.flags).toContain('KNOWN_FACT_ISSUE')
      expect(row.current.withheldIssueId).toBe(KNOWN_FACT_ISSUES[symbol].id)
      expect(row.baseline.status).toBe('ok')
    }
    expect(queueBySymbol.get('NYSE:ELV').reviewLevel).toBe('primary-source-registered')
    expect(queueBySymbol.get('NYSE:VICI').reviewLevel).toBe('primary-source-registered')
    expect(queueBySymbol.get('NYSE:ELS')).toBeUndefined()
    expect(bySymbol.get('NYSE:ELS').reviewLevel).toBeUndefined()
    expect(priorityQueue.rows.filter((row) => row.knownIssueId)).toHaveLength(7)
    expect(semanticScan.summary.knownIssues).toBe(8)
  })

  it('flags issuer changes and delistings without treating them as cleared', () => {
    for (const symbol of ['NYSE:BEP', 'NYSE:SYY']) expect(bySymbol.get(symbol).flags, symbol).toContain('SEC_ISSUER_CIK_CHANGED')
    for (const symbol of ['NASDAQ:TECH', 'NYSE:AES']) {
      expect(bySymbol.get(symbol).flags, symbol).toContain('SEC_CURRENT_ISSUER_UNMAPPED')
      expect(bySymbol.get(symbol).sec.snapshotIssuerCik, symbol).toMatch(/^\d{10}$/)
    }
    expect(bySymbol.get('NYSE:BEP').sec.latestAnnual).toBeNull()
    expect(bySymbol.get('NYSE:SYY').sec.latestAnnual).toBeNull()
    expect(bySymbol.get('NYSE:MOD').flags).toContain('SEC_NAME_UNMATCHED')
    expect(bySymbol.get('NYSE:VFC').flags).not.toContain('SEC_NAME_UNMATCHED')
    expect(semanticScan.summary.secIdentityUnmapped).toBe(2)
  })

  it('keeps the financial-SIC review bounded and leaves non-financial operating businesses unflagged as confirmed errors', () => {
    for (const symbol of ['NASDAQ:CME', 'NASDAQ:TW', 'NYSE:TPL']) {
      const row = bySymbol.get(symbol)
      expect(row.knownIssueId, symbol).toBeNull()
      expect(row.routeReviewClass, symbol).toBe('route-review')
      expect(row.flags.some((flag) => /^SIC_.*_OWNER_ROUTE$/.test(flag)), symbol).toBe(true)
    }
    for (const symbol of ['NYSE:ELS', 'NYSE:ELV', 'NYSE:VICI']) expect(bySymbol.get(symbol).knownIssueId, symbol).toBeTruthy()
    expect(semanticScan.rows).toHaveLength(1119)
    expect(semanticScan.rows.every((row) => Array.isArray(row.flags) && Array.isArray(row.dataGaps))).toBe(true)
    expect(semanticScan.rows.filter((row) => row.flags.includes('CURRENT_WITHHELD_NO_REGISTERED_ISSUE'))).toHaveLength(0)
    expect(semanticScan.rows.filter((row) => row.flags.includes('EQUITY_BRIDGE_NOT_VERIFIED'))).toHaveLength(95)
    expect(semanticScan.summary.universe).toBe(1119)
    expect(semanticScan.summary.financialSicRows).toBeGreaterThan(0)
    expect(semanticScan.summary.highPriorityPositiveMargin).toBe(5)
  })

  it('matches the committed review ledgers and SEC index counts', () => {
    expect(readFileSync(QUEUE_OUT, 'utf8')).toBe(JSON.stringify(priorityQueue, null, 2) + '\n')
    expect(readFileSync(SCAN_OUT, 'utf8')).toBe(JSON.stringify(semanticScan, null, 2) + '\n')
    const index = JSON.parse(readFileSync(SEC_INDEX, 'utf8'))
    expect(index.counts.usEntries).toBe(1018)
    expect(index.counts.mapped).toBe(1016)
    expect(index.counts.uniqueCiks).toBe(1015)
    expect(index.rows).toHaveLength(1018)
  })
})
