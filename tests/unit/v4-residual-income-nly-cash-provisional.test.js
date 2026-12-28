import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildNlyCashProvisional, NLY_EVIDENCE_PATH, NLY_PROVISIONAL_PATH } from '../../scripts/research/v4-residual-income-nly-cash-provisional.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

describe('accepted NLY MSR cash-purchase extension', () => {
  it('derives a ten-year series from first-filed MSR cash purchases and fixed shares', () => {
    const data = buildNlyCashProvisional()
    expect(data.status).toBe('accepted-into-main-derived-evidence-after-protocol-amendment3')
    expect(data.countedInMainDerivedEvidence).toBe(true)
    expect(data.acceptedAt).toBe('2026-12-28T01:34:17.000Z')
    expect(data.rows).toHaveLength(10)
    expect(data.rows[0]).toMatchObject({ date: '2016-12', operatingCashFlowPerShare: 8.7018, capexPerShare: 0.2211, freeCashFlowPerShare: 8.4808 })
    expect(data.rows[0].ocfFiling).toMatchObject({ filed: '2017-02-23', accn: '0001157523-17-000612', concept: 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations' })
    expect(data.rows[1]).toMatchObject({ date: '2017-12', operatingCashFlowPerShare: 8.7988, capexPerShare: 0.0146, freeCashFlowPerShare: 8.7842 })
    expect(data.rows.at(-1)).toMatchObject({ date: '2025-12', operatingCashFlowPerShare: 0.8795, capexPerShare: 1.1205, freeCashFlowPerShare: -0.2411 })
    expect(data.summary).toMatchObject({ fiscalYearRows: 10, mainDerivedCountedSeries: 23, baseTwentyOneCount: 21, acceptedDefinitionExtensionCount: 2, candidateSignals: 30, requiredResolvedFor30SignalCohort: 23, shortfallAfterAcceptance: 0, outcomeResolved: 0, gatePassed: false })
  })

  it('discloses the first-filed OCF restatement break and direct-MSR-only scope exclusions', () => {
    const data = buildNlyCashProvisional()
    expect(data.ocfRestatementWarning['2016']).toMatchObject({ firstFiled: 6855863000, restatedFiling2018: 1580863000 })
    expect(data.ocfRestatementWarning['2017']).toMatchObject({ firstFiled: 6932239000, restatedFiling2018: 1632239000 })
    expect(data.ocfRestatementWarning.explanation).toContain('ASU 2016-15')
    expect(data.scopeNotes.interestsInMSR2025).toBe(32240000)
    expect(data.scopeNotes.interestsInMSRJustification).toContain('direct-MSR-only')
    expect(data.scopeNotes.businessCombinations).toContain('Hatteras')
    expect(data.scopeNotes.businessCombinations).toContain('MTGE')
    expect(data.scopeNotes.nonCashTransfers2025).toBe(28072000)
    expect(data.definitionWarning).toContain('Direct-MSR-only')
    expect(data.limitations.join(' ')).toContain('outcomeResolved=0')
    expect(read(NLY_EVIDENCE_PATH).entryShares.val).toBe(787862972)
    expect(read(NLY_PROVISIONAL_PATH)).toEqual(data)
  })
})
