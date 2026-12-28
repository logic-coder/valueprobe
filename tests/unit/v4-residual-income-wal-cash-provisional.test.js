import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildWalCashProvisional, WAL_EVIDENCE_PATH, WAL_PROVISIONAL_PATH } from '../../scripts/research/v4-residual-income-wal-cash-provisional.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

describe('provisional WAL SEC first-filed cash series', () => {
  it('keeps the net-of-proceeds WAL series as sensitivity only, rejected from the primary capex count', () => {
    const data = buildWalCashProvisional()
    expect(data.status).toBe('sensitivity-only-rejected-from-primary-capex-count')
    expect(data.countedInProtocolGradeCoverage).toBe(false)
    expect(data.countedInMainDerivedEvidence).toBe(false)
    expect(data.rows).toHaveLength(10)
    expect(data.rows.map((row) => row.date)).toEqual(Array.from({ length: 10 }, (_, i) => String(2016 + i) + '-12'))
    expect(data.rows.find((row) => row.date === '2018-12')).toMatchObject({ operatingCashFlowPerShare: 5.03, capexPerShare: 0.1052, freeCashFlowPerShare: 4.9248 })
    expect(data.rows.find((row) => row.date === '2018-12').capexFiling.filed).toBe('2019-03-01')
    expect(data.rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: -24.9084, capexPerShare: 1.0628, freeCashFlowPerShare: -25.9712 })
    expect(data.summary).toMatchObject({ mainDerivedCountedSeries: 23, candidateSignals: 30, requiredResolvedFor30SignalCohort: 23, shortfallAfterRejection: 0, countedInMainDerivedEvidence: false })
  })

  it('records the net-of-proceeds capex definition warning and does not install or score the series', () => {
    const data = buildWalCashProvisional()
    expect(data.definitionWarning).toContain('PaymentsForProceedsFromProductiveAssets')
    expect(data.definitionWarning).toContain('REJECTED from the primary CFO-minus-capex count')
    expect(data.definitionWarning).toContain('explicitly says Purchase of premises, equipment, and other assets, net')
    expect(data.filingCrossCheck).toMatchObject({ page: '84 (printed page)', lineItem: 'Purchase of premises, equipment, and other assets, net' })
    expect(data.filingCrossCheck.lineValuesMillionsUSD).toEqual({ 2025: -114.3, 2024: -83.8, 2023: -114.3 })
    expect(data.limitations.join(' ')).toContain('NOT included in the counted per-share evidence: sensitivity-only')
    expect(read(WAL_EVIDENCE_PATH).entryShares.val).toBe(107550076)
    expect(read(WAL_PROVISIONAL_PATH)).toEqual(data)
  })
})
