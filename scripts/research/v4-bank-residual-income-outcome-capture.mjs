#!/usr/bin/env node
// Pre-read capture plan and outcome-packet integrity preflight for the frozen
// v4 bank residual-income validation. The plan contains no outcome amounts.
// The packet CLI refuses to read a file before 2028-05-01. Packet preflight
// strengthens provenance/evidence requirements; it does not alter the frozen
// scorer or registration.
import { readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import {
  BANK_VALIDATION_BASELINE_YEAR,
  BANK_VALIDATION_FISCAL_YEARS,
  BANK_VALIDATION_LEDGER_PATH,
  BANK_VALIDATION_MIN_PRIMARY_ISSUERS,
  BANK_VALIDATION_PROTOCOL_PATH,
  BANK_VALIDATION_READ_DATES,
  BANK_VALIDATION_REGISTRATION_ID,
  scoreBankValidation,
} from './v4-bank-residual-income-validation.mjs'
import { SOURCE_AUDIT_PATH, SOURCE_SNAPSHOT_PATH, readSourceSnapshot, sourceSnapshotContentSha256 } from './v4-bank-residual-income-source-audit.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const OUTCOME_PACKET_ROLE = 'v4-bank-residual-income-outcome-packet'
export const CAPTURE_PLAN_ROLE = 'v4-bank-residual-income-outcome-capture-plan'
export const CAPTURE_PLAN_PATH = 'scripts/research/v4-bank-residual-income-outcome-capture-plan-2026-12-28.json'
export const CAPTURE_PLAN_DATE = '2026-12-28'
export const BANK_VALIDATION_WITHDRAWAL_PATH = 'scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json'
export const OUTCOME_YEAR_FIELDS = Object.freeze(['netIncomeToCommon', 'tangibleCommonEquity', 'commonDividendsPaid', 'commonShareRepurchases', 'commonShareIssuance'])
export const BASELINE_FIELDS = Object.freeze(['tangibleCommonEquity'])

const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n'
const finite = (value) => {
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value === 'string') return value.trim() !== '' && Number.isFinite(Number(value))
  return false
}
const validDateString = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00.000Z')
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}
function parseDate (value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw Error('Invalid asOf Date')
    return value
  }
  if (typeof value === 'string') {
    const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00.000Z' : value)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  throw Error('Invalid asOf value ' + String(value))
}

export function assertOutcomeReadable (asOf) {
  const date = parseDate(asOf)
  const earliest = parseDate(BANK_VALIDATION_READ_DATES[1])
  if (date.getTime() < earliest.getTime()) throw Error('Bank validation outcomes cannot be read before ' + BANK_VALIDATION_READ_DATES[1])
  return date
}

export function buildCapturePlan () {
  const ledger = readJson(BANK_VALIDATION_LEDGER_PATH)
  const audit = readJson(SOURCE_AUDIT_PATH)
  const withdrawal = readJson(BANK_VALIDATION_WITHDRAWAL_PATH)
  if (ledger.registrationId !== BANK_VALIDATION_REGISTRATION_ID) throw Error('Ledger registration mismatch')
  if (audit.role !== 'v4-bank-residual-income-outcome-source-audit' || audit.outcomeRead !== false) throw Error('Capture plan requires the FY2025 pre-entry source audit')
  if (withdrawal.registrationId !== ledger.registrationId || withdrawal.doNotReadOrScore !== true) throw Error('Capture plan requires the matching withdrawal record')
  const snapshot = readSourceSnapshot()
  const auditBySymbol = new Map(audit.issuers.map((row) => [row.symbol, row]))
  const issuers = ledger.issuers.map((issuer) => {
    const reference = auditBySymbol.get(issuer.canonicalSymbol)
    if (!reference) throw Error('Source audit missing issuer ' + issuer.canonicalSymbol)
    return {
      issuer: issuer.canonicalSymbol,
      name: issuer.name,
      market: reference.market,
      listingSymbols: issuer.listingSymbols,
      modelCovered: issuer.modelCovered,
      fy2025Reference: {
        completeFromStandardSource: reference.manualExtractionRequired.length === 0,
        requiresNoteFields: reference.manualExtractionRequired,
        fieldStatus: reference.fieldStatus,
      },
    }
  })
  const summary = {
    listingRows: ledger.sample.listingRows,
    issuerClusters: ledger.sample.issuerClusters,
    modelCoveredIssuers: ledger.sample.modelCoveredIssuers,
    modelUncoveredIssuers: issuers.filter((row) => !row.modelCovered).map((row) => row.issuer),
    markets: Object.fromEntries(['US', 'A-share', 'HK'].map((market) => [market, issuers.filter((row) => row.market === market).length])),
    fy2025ReferenceAllFiveAvailable: audit.summary.allFiveAvailable.length,
    fy2025ReferenceRequiresNote: audit.summary.manualExtractionRequired,
    minimumPairedIssuers: BANK_VALIDATION_MIN_PRIMARY_ISSUERS,
    pairedIssuersAchieved: 0,
    outcomeRowsCaptured: 0,
    outcomeRead: false,
    status: 'withdrawn-before-outcome-read',
    withdrawnReason: 'The registered bank driver validation was withdrawn before any outcome read because of design defects; do not collect or score this registration.',
  }
  const inputHashes = {
    ledger: { file: BANK_VALIDATION_LEDGER_PATH, sha256: sha256(readText(BANK_VALIDATION_LEDGER_PATH)) },
    protocol: { file: BANK_VALIDATION_PROTOCOL_PATH, sha256: sha256(readText(BANK_VALIDATION_PROTOCOL_PATH)) },
    sourceAudit: { file: SOURCE_AUDIT_PATH, sha256: sha256(readText(SOURCE_AUDIT_PATH)) },
    sourceSnapshot: { file: SOURCE_SNAPSHOT_PATH, contentSha256: sourceSnapshotContentSha256(snapshot) },
    withdrawal: { file: BANK_VALIDATION_WITHDRAWAL_PATH, sha256: sha256(readText(BANK_VALIDATION_WITHDRAWAL_PATH)) },
  }
  return {
    schemaVersion: 1,
    role: CAPTURE_PLAN_ROLE,
    registrationId: ledger.registrationId,
    generatedAt: CAPTURE_PLAN_DATE,
    status: 'withdrawn-before-outcome-read',
    outcomeRead: false,
    publicClaimEffect: 'none',
    withdrawal: { file: BANK_VALIDATION_WITHDRAWAL_PATH, sha256: inputHashes.withdrawal.sha256, status: withdrawal.status, withdrawnAt: withdrawal.withdrawnAt, doNotReadOrScore: true },
    outcomeWindow: {
      baselineFiscalYear: BANK_VALIDATION_BASELINE_YEAR,
      fiscalYears: [...BANK_VALIDATION_FISCAL_YEARS],
      readDates: { ...BANK_VALIDATION_READ_DATES },
      earliestVerificationAt: BANK_VALIDATION_READ_DATES[1],
      primaryHorizonYears: 3,
    },
    captureRules: {
      baselineFields: [...BASELINE_FIELDS],
      yearFields: [...OUTCOME_YEAR_FIELDS],
      requiredSource: ['firstFiled: true', 'accession', 'form', 'filed YYYY-MM-DD', 'firstFiledEvidence: non-empty verification note'],
      requiredClaim: 'continuous or verified successor-resolved with ratio 1 and evidence',
      requiredEvidence: 'Every supplied amount needs evidence[field] with basis reported|derived, value equal to the amount, locator, and a formula plus numeric components when derived.',
      amountRule: 'JSON numbers or trimmed numeric strings; blanks, booleans, arrays, objects and missing fields are never treated as zero.',
      missingRule: 'Omit unresolved rows/issuers; never impute. Coverage is computed by the frozen scorer against the 42-issuer denominator.',
      readDateRule: 'No FY2027 row before 2028-05-01, no FY2028 row before 2029-05-01, no FY2029 row before 2030-05-01. A packet must carry evidence and first-filed verification before it is accepted.',
    },
    inputHashes,
    summary,
    issuers,
    guardrails: [
      'This plan contains no outcome amounts and does not read any outcome window.',
      'FY2025 field status is a pre-entry source-readiness reference only, not a validation outcome.',
      'The frozen bank protocol, ledger, scoring rules, public claim and ten-year protocol are unchanged.',
      'The minimum 30 paired issuers is a future coverage gate, not a promise or a selection filter.',
      'This registration is withdrawn before outcome read; do not use this plan to request, check or score outcomes.',
    ],
  }
}

export function writeCapturePlan () {
  const plan = buildCapturePlan()
  const target = resolve(ROOT, CAPTURE_PLAN_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, jsonText(plan))
  renameSync(temporary, target)
  return plan
}

export function checkCapturePlan () {
  const issues = []
  let plan
  let expected
  try {
    plan = readJson(CAPTURE_PLAN_PATH)
    expected = buildCapturePlan()
  } catch (error) {
    return { ok: false, issues: ['capture plan read/build failed: ' + error.message] }
  }
  if (jsonText(expected) !== jsonText(plan)) issues.push('capture plan differs from deterministic rebuild')
  if (plan.outcomeRead !== false || plan.summary?.outcomeRowsCaptured !== 0 || plan.summary?.pairedIssuersAchieved !== 0) issues.push('capture plan is not outcome-blind')
  if (plan.status !== 'withdrawn-before-outcome-read' || plan.withdrawal?.doNotReadOrScore !== true) issues.push('capture plan is not marked withdrawn')
  if (plan.issuers?.length !== 42) issues.push('capture plan issuer count is not 42')
  return { ok: issues.length === 0, issues, plan }
}

function outcomeReadDateForYear (fiscalYear) {
  const index = BANK_VALIDATION_FISCAL_YEARS.indexOf(String(fiscalYear))
  if (index < 0) return null
  return BANK_VALIDATION_READ_DATES[index + 1]
}

function checkSource (row, label, issues, { baseline = false } = {}) {
  const source = row?.source
  if (!source || typeof source !== 'object' || Array.isArray(source)) { issues.push(label + ':missing-source'); return }
  if (source.firstFiled !== true) issues.push(label + ':not-first-filed')
  if (typeof source.accession !== 'string' || source.accession.trim() === '') issues.push(label + ':missing-accession')
  if (typeof source.form !== 'string' || source.form.trim() === '') issues.push(label + ':missing-form')
  if (typeof source.firstFiledEvidence !== 'string' || source.firstFiledEvidence.trim() === '') issues.push(label + ':missing-first-filed-evidence')
  if (!validDateString(source.filed)) issues.push(label + ':invalid-filing-date')
  else {
    const periodEnd = parseDate(String(row.fiscalYear) + '-12-31')
    const filed = parseDate(source.filed)
    const readDate = baseline ? BANK_VALIDATION_READ_DATES[1] : outcomeReadDateForYear(row.fiscalYear)
    if (filed.getTime() <= periodEnd.getTime()) issues.push(label + ':filed-before-period-end')
    if (readDate && filed.getTime() > parseDate(readDate).getTime()) issues.push(label + ':filed-after-read-date')
  }
}

function checkClaim (row, label, issues) {
  const claim = row?.claim
  if (!claim || typeof claim !== 'object' || Array.isArray(claim)) { issues.push(label + ':missing-claim-status'); return }
  if (claim.status === 'continuous') return
  if (claim.status === 'successor-resolved') {
    if (claim.verified !== true) issues.push(label + ':successor-not-verified')
    if (!finite(claim.attributionRatio) || Number(claim.attributionRatio) !== 1) issues.push(label + ':successor-attribution-not-1:1')
    if (typeof claim.evidence !== 'string' || claim.evidence.trim() === '') issues.push(label + ':successor-evidence-missing')
    return
  }
  issues.push(label + ':corporate-action-unresolved')
}

function checkEvidence (row, fields, label, issues) {
  if (!row.evidence || typeof row.evidence !== 'object' || Array.isArray(row.evidence)) {
    issues.push(label + ':missing-evidence-object')
    return
  }
  for (const field of fields) {
    const value = row[field]
    if (!finite(value)) continue
    const evidence = row.evidence[field]
    if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) { issues.push(label + ':' + field + ':missing-evidence'); continue }
    if (!['reported', 'derived'].includes(evidence.basis)) issues.push(label + ':' + field + ':invalid-evidence-basis')
    if (!finite(evidence.value)) issues.push(label + ':' + field + ':missing-evidence-value')
    else if (Number(evidence.value) !== Number(value)) issues.push(label + ':' + field + ':evidence-value-mismatch')
    if (typeof evidence.locator !== 'string' || evidence.locator.trim() === '') issues.push(label + ':' + field + ':missing-evidence-locator')
    if (evidence.basis === 'derived') {
      if (typeof evidence.formula !== 'string' || evidence.formula.trim() === '') issues.push(label + ':' + field + ':missing-evidence-formula')
      if (!Array.isArray(evidence.components) || evidence.components.length === 0) issues.push(label + ':' + field + ':missing-evidence-components')
      else for (const [index, component] of evidence.components.entries()) {
        if (!component || typeof component.label !== 'string' || component.label.trim() === '') issues.push(label + ':' + field + ':component-' + index + '-missing-label')
        if (!finite(component?.value)) issues.push(label + ':' + field + ':component-' + index + ':invalid-value')
      }
    }
  }
}

function checkAmountsAndCompleteness (row, fields, label, issues) {
  for (const field of fields) {
    if (!(field in row)) issues.push(label + ':' + field + ':missing-field')
    else if (!finite(row[field])) issues.push(label + ':' + field + ':invalid-or-blank-amount')
  }
  if (finite(row.tangibleCommonEquity) && !(Number(row.tangibleCommonEquity) > 0)) issues.push(label + ':nonpositive-tangible-common-equity')
}

export function validateOutcomePacket (packet, { asOf, ledger = readJson(BANK_VALIDATION_LEDGER_PATH) } = {}) {
  assertOutcomeReadable(asOf)
  const now = parseDate(asOf)
  const issues = []
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) {
    throw Error('Outcome packet must be a JSON object')
  }
  const withdrawal = readJson(BANK_VALIDATION_WITHDRAWAL_PATH)
  if (ledger.registrationId === withdrawal.registrationId && withdrawal.doNotReadOrScore === true) {
    return {
      ok: false,
      role: OUTCOME_PACKET_ROLE,
      registrationId: ledger.registrationId,
      asOf: now.toISOString().slice(0, 10),
      issues: ['withdrawn-registration-do-not-read-or-score'],
      rowCounts: { baseline: 0, years: 0 },
      coverage: null,
      score: null,
    }
  }
  if (packet.schemaVersion !== 1) issues.push('packet:schemaVersion-must-be-1')
  if (packet.role !== OUTCOME_PACKET_ROLE) issues.push('packet:role-mismatch')
  if (packet.registrationId !== ledger.registrationId) issues.push('packet:registrationId-mismatch')
  if (packet.baselineYear !== undefined && String(packet.baselineYear) !== BANK_VALIDATION_BASELINE_YEAR) issues.push('packet:wrong-baseline-year')
  if (packet.fiscalYears !== undefined && JSON.stringify(packet.fiscalYears) !== JSON.stringify(BANK_VALIDATION_FISCAL_YEARS)) issues.push('packet:wrong-fiscal-years')
  const baseline = Array.isArray(packet.baseline) ? packet.baseline : []
  const years = Array.isArray(packet.years) ? packet.years : []
  if (!Array.isArray(packet.baseline)) issues.push('packet:baseline-must-be-an-array')
  if (!Array.isArray(packet.years)) issues.push('packet:years-must-be-an-array')
  const knownIssuers = new Set(ledger.issuers.map((row) => row.canonicalSymbol))
  const baselineSeen = new Set()
  const yearSeen = new Set()
  for (const [index, row] of baseline.entries()) {
    const label = 'baseline[' + index + ']' + (row?.issuer ? ':' + row.issuer : '')
    if (!row || typeof row !== 'object' || Array.isArray(row)) { issues.push(label + ':not-an-object'); continue }
    if (!knownIssuers.has(row.issuer)) issues.push(label + ':unknown-or-noncanonical-issuer')
    if (String(row.fiscalYear) !== BANK_VALIDATION_BASELINE_YEAR) issues.push(label + ':wrong-fiscal-year')
    if (baselineSeen.has(row.issuer)) issues.push(label + ':duplicate-baseline-issuer')
    baselineSeen.add(row.issuer)
    checkAmountsAndCompleteness(row, BASELINE_FIELDS, label, issues)
    checkSource(row, label, issues, { baseline: true })
    checkEvidence(row, BASELINE_FIELDS, label, issues)
  }
  for (const [index, row] of years.entries()) {
    const label = 'year[' + index + ']' + (row?.issuer ? ':' + row.issuer + ':' + String(row.fiscalYear) : '')
    if (!row || typeof row !== 'object' || Array.isArray(row)) { issues.push(label + ':not-an-object'); continue }
    if (!knownIssuers.has(row.issuer)) issues.push(label + ':unknown-or-noncanonical-issuer')
    if (!BANK_VALIDATION_FISCAL_YEARS.includes(String(row.fiscalYear))) issues.push(label + ':wrong-fiscal-year')
    const key = String(row.issuer) + ':' + String(row.fiscalYear)
    if (yearSeen.has(key)) issues.push(label + ':duplicate-issuer-year')
    yearSeen.add(key)
    const readDate = outcomeReadDateForYear(row.fiscalYear)
    if (readDate && now.getTime() < parseDate(readDate).getTime()) issues.push(label + ':future-outcome-row-before-read-date-' + readDate)
    checkAmountsAndCompleteness(row, OUTCOME_YEAR_FIELDS, label, issues)
    checkSource(row, label, issues)
    checkClaim(row, label, issues)
    checkEvidence(row, OUTCOME_YEAR_FIELDS, label, issues)
  }
  const outcomes = { baseline, years }
  let score = null
  try {
    score = scoreBankValidation(ledger, outcomes, { asOf })
  } catch (error) {
    issues.push('scorer-rejected-packet: ' + error.message)
  }
  const coverage = score
    ? Object.fromEntries(['1', '2', '3'].map((h) => {
      const row = score.byHorizon[h]
      return [h, row.locked ? { locked: true, readDate: row.readDate } : {
        readDate: row.readDate,
        outcomeCompleteIssuers: row.coverage.outcomeCompleteIssuers,
        pairedCompleteIssuers: row.coverage.pairedCompleteIssuers,
        adequateForComparison: row.coverage.adequateForComparison,
        unusableIssuerCount: row.coverage.unusableIssuers.length,
      }]
    }))
    : null
  return {
    ok: issues.length === 0,
    role: OUTCOME_PACKET_ROLE,
    registrationId: ledger.registrationId,
    asOf: now.toISOString().slice(0, 10),
    issues: [...new Set(issues)],
    rowCounts: { baseline: baseline.length, years: years.length },
    coverage,
    score,
  }
}

function runPacketCli (packetPath, scoreMode) {
  const today = new Date().toISOString().slice(0, 10)
  assertOutcomeReadable(today)
  const withdrawal = readJson(BANK_VALIDATION_WITHDRAWAL_PATH)
  if (withdrawal.doNotReadOrScore === true) throw Error('The bank driver validation registration was withdrawn before any outcome read; packet check/score is refused.')
  const packet = JSON.parse(readFileSync(resolve(ROOT, packetPath), 'utf8'))
  const result = validateOutcomePacket(packet, { asOf: today })
  if (!result.ok) {
    process.stdout.write(JSON.stringify({ ok: false, asOf: result.asOf, issues: result.issues, coverage: result.coverage }, null, 2) + '\n')
    process.exitCode = 1
    return
  }
  if (scoreMode) {
    process.stdout.write(JSON.stringify(result.score, null, 2) + '\n')
    return
  }
  process.stdout.write(JSON.stringify({ ok: true, asOf: result.asOf, rowCounts: result.rowCounts, coverage: result.coverage }, null, 2) + '\n')
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-residual-income-outcome-capture.mjs')) {
  const args = process.argv.slice(2)
  try {
    if (args.includes('--write-plan')) {
      const plan = writeCapturePlan()
      process.stdout.write(JSON.stringify({ written: true, file: CAPTURE_PLAN_PATH, summary: plan.summary, inputHashes: plan.inputHashes }, null, 2) + '\n')
    } else if (args.includes('--check-plan')) {
      const result = checkCapturePlan()
      process.stdout.write(JSON.stringify({ ok: result.ok, issues: result.issues, file: CAPTURE_PLAN_PATH, summary: result.plan?.summary, inputHashes: result.plan?.inputHashes }, null, 2) + '\n')
      if (!result.ok) process.exitCode = 1
    } else if (args.includes('--check-packet') || args.includes('--score-packet')) {
      const index = args.includes('--check-packet') ? args.indexOf('--check-packet') : args.indexOf('--score-packet')
      const packetPath = args[index + 1]
      if (!packetPath) throw Error('Missing packet path')
      runPacketCli(packetPath, args.includes('--score-packet'))
    } else {
      process.stderr.write('Usage: v4-bank-residual-income-outcome-capture.mjs [--write-plan|--check-plan|--check-packet <file>|--score-packet <file>]\n')
      process.exitCode = 1
    }
  } catch (error) {
    process.stderr.write(error.message + '\n')
    process.exitCode = 1
  }
}
