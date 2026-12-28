import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildAllyCashProvisional, ALLY_EVIDENCE_PATH, ALLY_PROVISIONAL_PATH } from '../../scripts/research/v4-residual-income-ally-cash-provisional.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

describe('provisional ALLY lease-capex cash series', () => {
  it('derives a ten-year series from first-filed SEC facts and records the FY2016 10-K recovery', () => {
    const data = buildAllyCashProvisional()
    expect(data.status).toBe('accepted-into-main-derived-evidence-after-protocol-amendment')
    expect(data.countedInMainDerivedEvidence).toBe(true)
    expect(data.acceptedAt).toBe('2026-12-26T05:32:41.000Z')
    expect(data.rows).toHaveLength(10)
    expect(data.rows[0]).toMatchObject({ date: '2016-12', operatingCashFlowPerShare: 15.2224, capexPerShare: 10.9127, freeCashFlowPerShare: 4.3097 })
    expect(data.rows.at(-1)).toMatchObject({ date: '2025-12', operatingCashFlowPerShare: 12.4293, capexPerShare: 14.2492, freeCashFlowPerShare: -1.8199 })
    expect(data.rows[0].capexSource).toBe('original-10-K-investing-line')
    expect(data.rows[0].capexFiling.accn).toBe('0000040729-17-000067')
    expect(data.rows.find((row) => row.date === '2017-12').capexFiling).toMatchObject({ filed: '2018-02-21', accn: '0000040729-18-000035' })
    expect(data.rows.find((row) => row.date === '2018-12').capexFiling).toMatchObject({ filed: '2019-02-20', accn: '0000040729-19-000010' })
    expect(data.rows.find((row) => row.date === '2017-12').capexSource).toBe('original-10-K-investing-line')
    expect(data.rows.find((row) => row.date === '2019-12').capexSource).toBe('companyfacts')
    expect(data.rows.at(-1).capexLineItem).toContain('PaymentsToAcquireLeaseReceivables')
    expect(data.summary).toMatchObject({ mainDerivedCountedSeries: 23, baseTwentyOneCount: 21, acceptedDefinitionExtensionCount: 2, candidateSignals: 30, requiredResolvedFor30SignalCohort: 23, shortfallAfterAcceptance: 0, outcomeResolved: 0 })
  })

  it('flags ALLY capex as an operating-lease definition extension and not generic capex', () => {
    const data = buildAllyCashProvisional()
    expect(data.definitionWarning).toContain('operating lease assets (vehicle fleet)')
    expect(data.definitionWarning).toContain('Accepted only by the 2026-12-26 protocol amendment2')
    expect(data.definitionWarning).toContain('not comparable to the base 21 series')
    expect(data.limitations.join(' ')).toContain('Definition extension')
    expect(data.limitations.join(' ')).toContain('counted derived series 23; arithmetic requirement met; outcomeResolved=0')
    expect(read(ALLY_EVIDENCE_PATH).entryShares.val).toBe(300017687)
    expect(read(ALLY_PROVISIONAL_PATH)).toEqual(data)
  })
})
