import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildWalCashProvisional, WAL_EVIDENCE_PATH, WAL_PROVISIONAL_PATH } from '../../scripts/research/v4-residual-income-wal-cash-provisional.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

describe('provisional WAL SEC first-filed cash series', () => {
  it('derives a tenth-year source series but keeps it out of the protocol-grade 19', () => {
    const data = buildWalCashProvisional()
    expect(data.status).toBe('provisional-not-counted-not-installed')
    expect(data.countedInProtocolGradeCoverage).toBe(false)
    expect(data.rows).toHaveLength(10)
    expect(data.rows.map((row) => row.date)).toEqual(Array.from({ length: 10 }, (_, i) => String(2016 + i) + '-12'))
    expect(data.rows.find((row) => row.date === '2018-12')).toMatchObject({ operatingCashFlowPerShare: 5.03, capexPerShare: 0.1052, freeCashFlowPerShare: 4.9248 })
    expect(data.rows.find((row) => row.date === '2018-12').capexFiling.filed).toBe('2019-03-01')
    expect(data.rows.at(-1)).toMatchObject({ operatingCashFlowPerShare: -24.9084, capexPerShare: 1.0628, freeCashFlowPerShare: -25.9712 })
    expect(data.summary).toMatchObject({ countedInProtocolGrade: 21, candidateSignalsWithProvisionalSeries: 1, candidateSignalsAfterProvisionalIncluded: 22, minimumMoreResolvedIfCountedProvisional: 1 })
  })

  it('records the net-of-proceeds capex definition warning and does not install or score the series', () => {
    const data = buildWalCashProvisional()
    expect(data.definitionWarning).toContain('Payments for (Proceeds from) Productive Assets')
    expect(data.definitionWarning).toContain('possibly a net-of-proceeds amount')
    expect(data.filingCrossCheck).toMatchObject({ page: '84 (printed page)', lineItem: 'Purchase of premises, equipment, and other assets, net' })
    expect(data.filingCrossCheck.lineValuesMillionsUSD).toEqual({ 2025: -114.3, 2024: -83.8, 2023: -114.3 })
    expect(data.limitations.join(' ')).toContain('Not included in the protocol-grade per-share evidence')
    expect(read(WAL_EVIDENCE_PATH).entryShares.val).toBe(107550076)
    expect(read(WAL_PROVISIONAL_PATH)).toEqual(data)
  })
})
