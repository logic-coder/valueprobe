import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCashSourceCoverage, CASH_SOURCE_EVIDENCE_PATH, CASH_SOURCE_COVERAGE_PATH } from '../../scripts/research/v4-residual-income-cash-source-coverage.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

describe('akshare residual-income financial cash-flow source coverage', () => {
  it('records a 24-row fetch with zero errors and complete 2016-2025 OCF+capex for 19 of 21 non-US candidate signals', () => {
    const audit = buildCashSourceCoverage()
    expect(audit.summary).toEqual({
      nonUsRowsFetched: 24, fetchErrors: 0, complete2016to2025: 20, incomplete2016to2025: 4,
      candidateSignals: 21, candidateSignalsComplete2016to2025: 19, candidateSignalsIncomplete2016to2025: 2,
    })
    expect(audit.byExchange).toMatchObject({
      HKSE: { rows: 10, complete: 6, candidateSignals: 8, candidateSignalsComplete: 6 },
      SHSE: { rows: 13, complete: 13, candidateSignals: 12, candidateSignalsComplete: 12 },
      SZSE: { rows: 1, complete: 1, candidateSignals: 1, candidateSignalsComplete: 1 },
    })
    expect(audit.details.filter((row) => row.candidateSignal && !row.complete2016to2025).map((row) => row.symbol)).toEqual(['HKSE:02318', 'HKSE:02628'])
    expect(audit.details.find((row) => row.symbol === 'HKSE:02318').missingYears).toEqual(['2016', '2017', '2018', '2019', '2020'])
    expect(audit.details.find((row) => row.symbol === 'HKSE:02628').missingYears).toEqual(['2017', '2018', '2020', '2023', '2024', '2025'])
  })

  it('pins raw evidence provenance and does not claim snapshot/outcome use', () => {
    const audit = buildCashSourceCoverage()
    const evidenceText = readFileSync(CASH_SOURCE_EVIDENCE_PATH)
    const evidence = JSON.parse(evidenceText)
    expect(audit.source.evidenceSha256).toBe(createHash('sha256').update(evidenceText).digest('hex'))
    expect(audit.source.akshare).toBe('1.17.31')
    expect(evidence.akshare).toBe('1.17.31')
    expect(audit.window).toMatchObject({ from: '2016', to: '2025' })
    expect(audit.source.caveat).toContain('No snapshot write yet')
    expect(read(CASH_SOURCE_COVERAGE_PATH)).toEqual(audit)
  })
})
