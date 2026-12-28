import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  assessGlobalFormalReadGuard,
  assertGlobalFormalReadOpen,
  buildGlobalFormalReadStatus,
  checkGlobalFormalReadStatus,
  GLOBAL_FORMAL_READ_STATUS_AS_OF,
  GLOBAL_FORMAL_READ_STATUS_PATH,
  GLOBAL_PREREG_LEDGER_PATH,
  GLOBAL_PREREG_PROTOCOL_PATH,
} from '../../scripts/research/v4-residual-income-global-formal-read-status.mjs'

const read = (path) => readFileSync(path, 'utf8')
const sha = (path) => createHash('sha256').update(read(path)).digest('hex')

describe('global residual-income formal-read guard', () => {
  it('stays closed before the formal date and permits only descriptive interim checkpoints', () => {
    const pre = assessGlobalFormalReadGuard({ asOf: '2026-12-28' })
    expect(pre.guardChecksPassed).toBe(true)
    expect(pre.mode).toBe('pre-interim-awaiting-outcomes')
    expect(pre.formalReadOpen).toBe(false)
    expect(pre.outcomeReadAllowedNow).toBe(false)
    expect(pre.mayPassFail).toBe(false)
    expect(pre.mayChangeFormalRead).toBe(false)
    expect(pre.earliestFormalReadAt).toBe('2036-12-25')
    expect(pre.daysUntilFormalRead).toBe(3650)
    expect(pre.outcomeRead).toBeNull()
    expect(pre.outcomesResolved).toBe(0)
    expect(pre.gatePassed).toBe(false)
    expect(pre.gateEvaluated).toBe(false)
    expect(pre.publicClaim).toBe('research-preview')
    expect(pre.confirmatory).toBe(false)

    const interim = assessGlobalFormalReadGuard({ asOf: '2027-12-25' })
    expect(interim.mode).toBe('interim-descriptive-only')
    expect(interim.interimDescriptiveReadAvailable).toBe(true)
    expect(interim.formalReadOpen).toBe(false)
    expect(interim.mayPassFail).toBe(false)
    expect(interim.mayChangeFormalRead).toBe(false)
    expect(interim.interimCheckpoints.filter((row) => row.passed).map((row) => row.date)).toEqual(['2027-12-25'])
    expect(interim.nextMilestone).toEqual({ kind: 'interim-descriptive', date: '2029-12-25' })

    const lastDay = assessGlobalFormalReadGuard({ asOf: '2036-12-24' })
    expect(lastDay.formalReadOpen).toBe(false)
    expect(lastDay.mayPassFail).toBe(false)

    expect(() => assertGlobalFormalReadOpen({ asOf: '2026-12-28' })).toThrow(/not open/)
    expect(() => assertGlobalFormalReadOpen({ asOf: '2036-12-24' })).toThrow(/not open/)

    const formal = assessGlobalFormalReadGuard({ asOf: '2036-12-25' })
    expect(formal.guardChecksPassed).toBe(true)
    expect(assertGlobalFormalReadOpen({ asOf: '2036-12-25' }).formalReadOpen).toBe(true)
    expect(formal.mode).toBe('formal-read-open')
    expect(formal.formalReadOpen).toBe(true)
    expect(formal.outcomeReadAllowedNow).toBe(true)
    expect(formal.mayPassFail).toBe(true)
    expect(formal.daysUntilFormalRead).toBe(0)
  })

  it('keeps the 30-signal resolution arithmetic and frozen gates without claiming outcomes', () => {
    const data = assessGlobalFormalReadGuard({ asOf: '2026-12-28' })
    expect(data.candidateSignals).toBe(30)
    expect(data.requiredResolvedSignals).toBe(23)
    expect(data.maxUnresolvedAllowed).toBe(7)
    expect(data.gateRules).toEqual({ minimumResolvedSignals: 7, maximumUnresolvedShare: 0.25 })
    expect(data.interimCheckpoints.map((row) => row.date)).toEqual(['2027-12-25', '2029-12-25', '2031-12-25'])
    expect(data.interimCheckpoints.every((row) => row.descriptiveOnly)).toBe(true)
    expect(data.protocolChecks.every((check) => check.passed)).toBe(true)
    expect(data.protocolChecks.map((check) => check.name).join(' ')).toContain('no outcome has been read')
  })

  it('rebuilds the committed outcome-blind status artifact and source hashes', () => {
    const rebuilt = buildGlobalFormalReadStatus(GLOBAL_FORMAL_READ_STATUS_AS_OF)
    expect(read(GLOBAL_FORMAL_READ_STATUS_PATH)).toBe(JSON.stringify(rebuilt, null, 2) + '\n')
    expect(checkGlobalFormalReadStatus()).toMatchObject({ guardChecksPassed: true, matches: true })
    expect(rebuilt.source.protocol.sha256).toBe(sha(GLOBAL_PREREG_PROTOCOL_PATH))
    expect(rebuilt.source.ledger.sha256).toBe(sha(GLOBAL_PREREG_LEDGER_PATH))
    expect(rebuilt.assessment.outcomeRead).toBeNull()
    expect(rebuilt.assessment.outcomesResolved).toBe(0)
    expect(rebuilt.assessment.formalReadOpen).toBe(false)
    expect(rebuilt.assessment.publicClaim).toBe('research-preview')
    expect(rebuilt.assessment.gatePassed).toBe(false)
    expect(rebuilt.assessment.statusHelperOnly).toBe(true)
    expect(rebuilt.notes.join(' ')).toContain('FY2026-FY2035')
    expect(rebuilt.notes.join(' ')).toContain('first, incomplete FY2026 stub is prorated')
    expect(rebuilt.notes.join(' ')).toContain('30 candidate signal rows (22 issuer clusters)')
    expect(rebuilt.notes.join(' ')).toContain('not 23 resolved outcomes')
    expect(rebuilt.notes.join(' ')).toContain('conditional on no new compliant derived-capex evidence')
  })
})
