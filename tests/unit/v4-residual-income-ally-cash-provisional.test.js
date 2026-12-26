import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildAllyCashProvisional, ALLY_EVIDENCE_PATH, ALLY_PROVISIONAL_PATH } from '../../scripts/research/v4-residual-income-ally-cash-provisional.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

describe('provisional ALLY lease-capex cash series', () => {
  it('derives a ten-year series from first-filed SEC facts and records the FY2016 10-K recovery', () => {
    const data = buildAllyCashProvisional()
    expect(data.status).toBe('provisional-not-counted-not-installed')
    expect(data.countedInProtocolGradeCoverage).toBe(false)
    expect(data.rows).toHaveLength(10)
    expect(data.rows[0]).toMatchObject({ date: '2016-12', operatingCashFlowPerShare: 15.2224, capexPerShare: 10.9127, freeCashFlowPerShare: 4.3097 })
    expect(data.rows.at(-1)).toMatchObject({ date: '2025-12', operatingCashFlowPerShare: 12.4293, capexPerShare: 14.2492, freeCashFlowPerShare: -1.8199 })
    expect(data.rows[0].capexSource).toBe('original-10-K-investing-line')
    expect(data.rows[0].capexFiling.accn).toBe('0000040729-17-000067')
    expect(data.rows.at(-1).capexLineItem).toContain('PaymentsToAcquireLeaseReceivables')
    expect(data.summary).toMatchObject({ countedInProtocolGrade: 21, candidateSignalsWithProvisionalSeries: 1, candidateSignalsAfterProvisionalIncluded: 22, minimumMoreResolvedIfCountedProvisional: 1 })
  })

  it('flags ALLY capex as an operating-lease definition extension and not generic capex', () => {
    const data = buildAllyCashProvisional()
    expect(data.definitionWarning).toContain('operating lease assets (vehicle fleet)')
    expect(data.definitionWarning).toContain('not counted before independent review')
    expect(data.limitations.join(' ')).toContain('Definition extension')
    expect(read(ALLY_EVIDENCE_PATH).entryShares.val).toBe(300017687)
    expect(read(ALLY_PROVISIONAL_PATH)).toEqual(data)
  })
})
