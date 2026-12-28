#!/usr/bin/env node
// Outcome-blind formal-read guard for the frozen global residual-income
// prospective registration. It reads only the frozen registration and a clock;
// it never fetches, reads, or scores any outcome.
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const GLOBAL_PREREG_PROTOCOL_PATH = 'scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json'
export const GLOBAL_PREREG_LEDGER_PATH = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
export const GLOBAL_FORMAL_READ_STATUS_PATH = 'docs/evidence/v4-residual-income-global-formal-read-status-2026-12-28.json'
export const GLOBAL_FORMAL_READ_STATUS_AS_OF = '2026-12-28'
export const GLOBAL_FORMAL_READ_REGISTRATION_ID = 'v4-residual-income-global-prospective-2026-12-26'
const DAY_MS = 86400000

const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha256 = (text) => createHash('sha256').update(text).digest('hex')

const parseUtcDay = (date) => {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Expected YYYY-MM-DD date, got ' + date)
  const at = new Date(date + 'T00:00:00.000Z')
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== date) throw Error('Invalid calendar date ' + date)
  return at
}

const parseClock = (asOf) => {
  if (asOf instanceof Date) {
    if (Number.isNaN(asOf.getTime())) throw Error('Invalid asOf Date')
    return asOf
  }
  if (typeof asOf === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return parseUtcDay(asOf)
    const at = new Date(asOf)
    if (!Number.isNaN(at.getTime())) return at
  }
  throw Error('Invalid asOf value ' + String(asOf))
}

const addCheck = (checks, name, passed, detail) => {
  checks.push({ name, passed: Boolean(passed), ...(detail === undefined ? {} : { detail }) })
}

export function assessGlobalFormalReadGuard ({
  asOf = new Date(),
  protocol = readJson(GLOBAL_PREREG_PROTOCOL_PATH),
  ledger = readJson(GLOBAL_PREREG_LEDGER_PATH),
} = {}) {
  const now = parseClock(asOf)
  const outcome = protocol.outcome ?? {}
  const gates = protocol.gates ?? {}
  const signals = ledger.summary?.candidateSignals ?? 0
  const outcomesResolved = outcome.outcomesResolved ?? ledger.summary?.outcomesResolved ?? 0
  const outcomeRead = outcome.outcomeRead ?? null
  const earliestFormalReadAt = outcome.earliestFormalReadAt
  const earliest = parseUtcDay(earliestFormalReadAt)
  const interimCheckpoints = (outcome.interimCheckpoints ?? []).map((date) => {
    const at = parseUtcDay(date)
    return { date, passed: now.getTime() >= at.getTime(), descriptiveOnly: true }
  })
  const passedInterim = interimCheckpoints.filter((row) => row.passed)
  const nextInterim = interimCheckpoints.find((row) => !row.passed) ?? null
  const dateGateReached = now.getTime() >= earliest.getTime()
  const outcomeAlreadyRead = outcomeRead !== null
  const formalReadOpen = dateGateReached && !outcomeAlreadyRead
  const maxUnresolvedAllowed = Math.floor(signals * (gates.maximumUnresolvedShare ?? 0))
  const requiredResolvedSignals = signals - maxUnresolvedAllowed
  let mode = 'pre-interim-awaiting-outcomes'
  if (outcomeAlreadyRead) mode = 'formal-read-recorded'
  else if (dateGateReached) mode = 'formal-read-open'
  else if (passedInterim.length > 0) mode = 'interim-descriptive-only'
  let nextMilestone = null
  if (!dateGateReached) {
    nextMilestone = nextInterim
      ? { kind: 'interim-descriptive', date: nextInterim.date }
      : { kind: 'formal-read', date: earliestFormalReadAt }
  } else if (!outcomeAlreadyRead) {
    nextMilestone = { kind: 'formal-read-open', date: earliestFormalReadAt }
  }

  const checks = []
  addCheck(checks, 'registrationId matches the frozen global residual-income preregistration', protocol.registrationId === GLOBAL_FORMAL_READ_REGISTRATION_ID)
  addCheck(checks, 'status remains awaiting outcomes', protocol.status === 'pre-registered-exploratory-awaiting-outcomes')
  addCheck(checks, 'registration stays non-confirmatory exploratory-post-hoc', protocol.confirmatory === false && protocol.inferenceClass === 'exploratory-post-hoc')
  addCheck(checks, 'public claim stays research-preview', protocol.publicClaim === 'research-preview')
  addCheck(checks, 'outcome was unseen at registration', protocol.independence?.outcomeUnseen === true && protocol.independence?.prospectiveOnly === true)
  addCheck(checks, 'no outcome has been read', outcomeRead === null && outcomesResolved === 0)
  addCheck(checks, 'ten-year minimum and first-ten-fiscal-years rule are frozen', outcome.minimumElapsedYears === 10 && /first ten consecutive fiscal years ending after/.test(outcome.firstAnnualYearRule ?? ''))
  addCheck(checks, 'earliest formal read date', earliestFormalReadAt === '2036-12-25')
  addCheck(checks, 'interim checkpoints are descriptive only', JSON.stringify(outcome.interimCheckpoints) === JSON.stringify(['2027-12-25', '2029-12-25', '2031-12-25']) && /descriptive only/.test(outcome.interimRule ?? '') && /cannot pass/.test(outcome.interimRule ?? ''))
  addCheck(checks, 'unresolved-share and minimum-resolved gates', gates.maximumUnresolvedShare === 0.25 && gates.minimumResolvedSignals === 7)
  addCheck(checks, 'ledger still has 95 rows and 30 candidate signals', ledger.rows?.length === 95 && signals === 30)
  addCheck(checks, '23 of 30 outcomes must resolve and at most 7 may remain unresolved', requiredResolvedSignals === 23 && maxUnresolvedAllowed === 7)
  addCheck(checks, 'ledger records no resolved outcomes', (ledger.summary?.outcomesResolved ?? 0) === 0)
  addCheck(checks, 'no outcome recorded before the formal date', !(outcomeAlreadyRead && !dateGateReached))
  const guardChecksPassed = checks.every((row) => row.passed)

  return {
    registrationId: protocol.registrationId,
    decisionAt: protocol.decisionAt,
    asOf: now.toISOString(),
    mode,
    publicClaim: protocol.publicClaim,
    confirmatory: protocol.confirmatory,
    inferenceClass: protocol.inferenceClass,
    outcomeUnseen: protocol.independence?.outcomeUnseen === true,
    outcomeRead,
    outcomesResolved,
    gatePassed: false,
    gateEvaluated: false,
    sourceDepthAudit: '2016-2025',
    minimumElapsedYears: outcome.minimumElapsedYears,
    outcomeWindowRule: outcome.firstAnnualYearRule,
    earliestFormalReadAt,
    dateGateReached,
    formalReadOpen,
    outcomeReadAllowedNow: formalReadOpen,
    mayPassFail: formalReadOpen,
    mayChangeFormalRead: formalReadOpen,
    interimDescriptiveReadAvailable: !dateGateReached && !outcomeAlreadyRead && passedInterim.length > 0,
    interimCheckpoints,
    nextMilestone,
    daysUntilFormalRead: Math.max(0, Math.ceil((earliest.getTime() - now.getTime()) / DAY_MS)),
    candidateSignals: signals,
    pendingOutcomeSignals: ledger.summary?.pendingOutcomeSignals ?? null,
    requiredResolvedSignals,
    maxUnresolvedAllowed,
    gateRules: { minimumResolvedSignals: gates.minimumResolvedSignals, maximumUnresolvedShare: gates.maximumUnresolvedShare },
    protocolChecks: checks,
    guardChecksPassed,
    statusHelperOnly: true,
  }
}

export function assertGlobalFormalReadOpen (options = {}) {
  const assessment = assessGlobalFormalReadGuard(options)
  if (!assessment.guardChecksPassed) {
    throw Error('Formal-read guard protocol checks failed: ' + assessment.protocolChecks.filter((row) => !row.passed).map((row) => row.name).join('; '))
  }
  if (!assessment.formalReadOpen) {
    throw Error('Formal outcome read is not open as of ' + assessment.asOf + '; earliestFormalReadAt=' + assessment.earliestFormalReadAt)
  }
  return assessment
}

export function buildGlobalFormalReadStatus (asOf = GLOBAL_FORMAL_READ_STATUS_AS_OF) {
  const protocolText = readText(GLOBAL_PREREG_PROTOCOL_PATH)
  const ledgerText = readText(GLOBAL_PREREG_LEDGER_PATH)
  const protocol = JSON.parse(protocolText)
  const ledger = JSON.parse(ledgerText)
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-global-formal-read-status',
    asOf,
    registrationId: protocol.registrationId,
    source: {
      protocol: { file: GLOBAL_PREREG_PROTOCOL_PATH, sha256: sha256(protocolText) },
      ledger: { file: GLOBAL_PREREG_LEDGER_PATH, sha256: sha256(ledgerText) },
    },
    assessment: assessGlobalFormalReadGuard({ asOf, protocol, ledger }),
    notes: [
      'This is a status helper, not a scorer: it reads only the frozen protocol and ledger plus the clock, and it does not fetch, read, or score outcomes. No outcome scorer exists for this registration yet; future readers must call assertGlobalFormalReadOpen (or use --require-open) before reading outcomes.',
      'Earliest formal read is date-gated at 2036-12-25. All 30 candidate signal rows (22 issuer clusters) use Dec-31 fiscal years, so the first ten consecutive fiscal years ending after the frozen priceDate are FY2026-FY2035; the first, incomplete FY2026 stub is prorated under the inherited base-protocol first-incomplete-fiscal-year rule. The final FY2035 annual reports are filed in 2036.',
      'Interim checkpoints (2027-12-25, 2029-12-25, 2031-12-25) are descriptive only and cannot pass, fail, or change the formal read.',
      'The 2016-2025 derived cash series are a source-depth audit, not outcome observations; 23 derived series is not 23 resolved outcomes. The zero-slack statement is conditional on no new compliant derived-capex evidence for the other 7 candidate signals and all 23 counted series eventually resolving.',
      'The public claim remains research-preview and confirmatory=false; this status cannot upgrade either.',
    ],
  }
}

export function writeGlobalFormalReadStatus () {
  const status = buildGlobalFormalReadStatus()
  writeFileSync(resolve(ROOT, GLOBAL_FORMAL_READ_STATUS_PATH) + '.tmp', JSON.stringify(status, null, 2) + '\n')
  renameSync(resolve(ROOT, GLOBAL_FORMAL_READ_STATUS_PATH) + '.tmp', resolve(ROOT, GLOBAL_FORMAL_READ_STATUS_PATH))
  return status
}

export function checkGlobalFormalReadStatus () {
  const rebuilt = buildGlobalFormalReadStatus()
  const committed = readText(GLOBAL_FORMAL_READ_STATUS_PATH)
  const matches = committed === JSON.stringify(rebuilt, null, 2) + '\n'
  return { guardChecksPassed: matches && rebuilt.assessment.guardChecksPassed, matches, assessment: rebuilt.assessment }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-residual-income-global-formal-read-status.mjs')) {
  const args = process.argv.slice(2)
  if (args.includes('--write')) {
    const status = writeGlobalFormalReadStatus()
    process.stdout.write(JSON.stringify({ guardChecksPassed: status.assessment.guardChecksPassed, asOf: status.asOf, mode: status.assessment.mode, earliestFormalReadAt: status.assessment.earliestFormalReadAt, outcomeRead: status.assessment.outcomeRead, outcomesResolved: status.assessment.outcomesResolved, formalReadOpen: status.assessment.formalReadOpen, publicClaim: status.assessment.publicClaim }) + '\n')
    if (!status.assessment.guardChecksPassed) process.exitCode = 1
  } else if (args.includes('--check')) {
    const result = checkGlobalFormalReadStatus()
    process.stdout.write(JSON.stringify({ guardChecksPassed: result.guardChecksPassed, matches: result.matches, asOf: result.assessment.asOf, mode: result.assessment.mode, formalReadOpen: result.assessment.formalReadOpen, outcomeRead: result.assessment.outcomeRead, outcomesResolved: result.assessment.outcomesResolved }) + '\n')
    if (!result.guardChecksPassed) process.exitCode = 1
  } else if (args.includes('--require-open')) {
    const assessment = assertGlobalFormalReadOpen()
    process.stdout.write(JSON.stringify({ guardChecksPassed: assessment.guardChecksPassed, formalReadOpen: assessment.formalReadOpen, asOf: assessment.asOf, earliestFormalReadAt: assessment.earliestFormalReadAt, outcomeRead: assessment.outcomeRead }) + '\n')
  } else {
    const assessment = assessGlobalFormalReadGuard()
    process.stdout.write(JSON.stringify(assessment, null, 2) + '\n')
    if (!assessment.guardChecksPassed) process.exitCode = 1
  }
}
