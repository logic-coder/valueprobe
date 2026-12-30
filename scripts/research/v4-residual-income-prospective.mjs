#!/usr/bin/env node
// Separate post-hoc submodel scope registration for the residual-income
// financial arm. It does not rewrite the failed 1010-row registration.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'
import { v4ResearchProtocolHash } from './v4-research-protocol.mjs'
import { buildLedger, buildProtocol, PROSPECTIVE_LEDGER_PATH, PROSPECTIVE_PROTOCOL_PATH } from './v4-current-candidate-prospective.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const SUBMODEL_LEDGER_PATH = 'scripts/research/v4-residual-income-prospective-ledger-2026-12-25.json'
export const SUBMODEL_PROTOCOL_PATH = 'scripts/research/v4-residual-income-prospective-protocol-2026-12-25.json'
export const SUBMODEL_REGISTRATION_ID = 'v4-residual-income-prospective-2026-12-25'
export const SUBMODEL_REGISTERED_AT = '2026-12-25T11:22:00.000Z'
export const SUBMODEL_AMENDED_AT = '2026-12-25T11:42:12.000Z'

const readText = (relative) => readFileSync(resolve(ROOT, relative), 'utf8')
const readJson = (relative) => JSON.parse(readText(relative))
const sha256Text = (text) => createHash('sha256').update(text).digest('hex')
const round4 = (value) => Math.round(value * 10000) / 10000

export function buildSubmodelLedger () {
  const base = readJson(PROSPECTIVE_LEDGER_PATH)
  if (base.candidate.policySha256 === POLICY_V4_HASH) {
    const rebuiltBase = buildLedger()
    assert.deepEqual(rebuiltBase, base, 'frozen parent ledger no longer matches the live artifact rebuild')
  }
  const artifact = readJson('public/data/intrinsic/v4.json')
  // Publication withholding removes inputs.model from a known-fact-issue entry.
  // The frozen registration still names those rows, so use its membership only
  // for withheld symbols; the historical 71-row scope must replay unchanged.
  let registeredSymbols = new Set()
  try { registeredSymbols = new Set(readJson(SUBMODEL_LEDGER_PATH).rows.map((row) => row.symbol)) } catch { /* first write */ }
  const parentMembers = base.rows.filter((row) => {
    const entry = artifact.entries[row.symbol]
    if (entry?.withheld) return registeredSymbols.has(row.symbol)
    return entry?.inputs?.model === 'residual'
  })
  const rows = parentMembers.map((row) => ({ ...row, v4InputModel: 'residual' }))
  const strippedRows = JSON.parse(JSON.stringify(rows))
  for (const row of strippedRows) delete row.v4InputModel
  assert.deepEqual(strippedRows, parentMembers, 'submodel rows must be exact parent rows with only provenance added')
  const candidateSignals = rows.filter((row) => row.candidateSignal)
  const baselineSignals = rows.filter((row) => row.baselineSignal)
  const unionSignals = rows.filter((row) => row.candidateSignal || row.baselineSignal)
  const count = (predicate) => rows.filter(predicate).length
  const candidateComparable = count((row) => row.candidateComparable)
  const baselineComparable = count((row) => row.baselineComparable)
  const allowedComparisonLoss = Math.max(5, Math.ceil(baselineComparable * 0.05))
  const summary = {
    universe: rows.length,
    issuerClusters: new Set(rows.map((row) => row.issuerKey)).size,
    v4StatusOk: count((row) => row.v4Status === 'ok'),
    v4Refused: count((row) => row.v4Status !== 'ok'),
    v3StatusOk: count((row) => row.v3Status === 'ok'),
    v3Refused: count((row) => row.v3Status !== 'ok'),
    v4PointEstimateAllowed: count((row) => row.v4PointEstimateAllowed),
    v4ComparabilityComparable: count((row) => row.v4Comparability === 'comparable'),
    candidateSignals: candidateSignals.length,
    candidateSignalIssuerClusters: new Set(candidateSignals.map((row) => row.issuerKey)).size,
    baselineSignals: baselineSignals.length,
    baselineSignalIssuerClusters: new Set(baselineSignals.map((row) => row.issuerKey)).size,
    baselineValueAbovePriceSignals: count((row) => row.baselineValueAbovePriceSignal),
    baselineSignalsNotAssessable: count((row) => row.baselineValueAbovePriceSignal && !row.baselineSignal),
    unionSignals: unionSignals.length,
    unionSignalIssuerClusters: new Set(unionSignals.map((row) => row.issuerKey)).size,
    candidateComparable,
    baselineComparable,
    allowedComparisonLoss,
    comparisonCoverageDifference: candidateComparable - baselineComparable,
    candidateOutputRate: round4(count((row) => row.v4Status === 'ok') / rows.length),
    baselineOutputRate: round4(count((row) => row.v3Status === 'ok') / rows.length),
    candidateRefusalRate: round4(count((row) => row.v4Status !== 'ok') / rows.length),
    baselineRefusalRate: round4(count((row) => row.v3Status !== 'ok') / rows.length),
    pendingOutcomeSignals: unionSignals.length,
    outcomesResolved: 0,
    latestFiscalPeriodInSnapshot: base.summary.latestFiscalPeriodInSnapshot,
  }
  const sectorCounts = {}
  for (const row of rows) sectorCounts[row.sector] = (sectorCounts[row.sector] ?? 0) + 1
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-submodel-prospective-ledger',
    registrationId: SUBMODEL_REGISTRATION_ID,
    status: 'frozen-before-outcomes',
    registeredAt: SUBMODEL_REGISTERED_AT,
    decisionAt: base.decisionAt,
    snapshotDate: base.snapshotDate,
    scope: {
      id: 'residual-income-financial-submodel',
      selectionRule: "Rows in the frozen 1010-row ledger whose current v4 artifact has inputs.model === 'residual' (the residual-income financial submodel). Includes its refused rows.",
      isSubgroupOf: 'v4-current-candidate-prospective-2026-12-25',
      parentLedger: { file: PROSPECTIVE_LEDGER_PATH, sha256: sha256Text(readText(PROSPECTIVE_LEDGER_PATH)) },
      parentProtocol: { file: PROSPECTIVE_PROTOCOL_PATH, sha256: sha256Text(readText(PROSPECTIVE_PROTOCOL_PATH)) },
      identifiedAfter: 'The 1010-row prospective sample failed comparisonCoverageNonInferiority at its pre-read (164 vs required 733). The residual-income scope was selected after seeing that pre-outcome result; no outcome was read.',
      postHoc: true,
      exploratorySubmodelClaimOnly: true,
      note: 'This is not a rescoring of the failed 1010-row protocol and not an all-candidate validation. It is a narrower, explicitly post-hoc submodel registration.',
    },
    candidate: base.candidate,
    baseline: base.baseline,
    sources: {
      ...base.sources,
      fullCohortLedger: { file: PROSPECTIVE_LEDGER_PATH, sha256: sha256Text(readText(PROSPECTIVE_LEDGER_PATH)) },
      fullCohortProtocol: { file: PROSPECTIVE_PROTOCOL_PATH, sha256: sha256Text(readText(PROSPECTIVE_PROTOCOL_PATH)) },
    },
    universe: {
      ...base.universe,
      source: PROSPECTIVE_LEDGER_PATH,
      selectionRule: "Restrict the frozen full ledger to v4.inputs.model === 'residual'. This condition is determined by the v4 model route and uses no outcome, margin sign or return field.",
      includes: 'All 71 residual-income model rows, including its 15 refusals. No replacement or addition.',
      excluded: { notResidualIncomeModel: base.rows.length - rows.length },
      size: rows.length,
      issuerClusters: new Set(rows.map((row) => row.issuerKey)).size,
      dualClassShareClasses: rows.reduce((groups, row) => { (groups[row.issuerKey] ??= []).push(row.symbol); return groups }, {}),
    },
    summary,
    sectorCounts,
    rows,
  }
}

export function buildSubmodelProtocol (ledgerText) {
  const ledger = JSON.parse(ledgerText)
  const baseProtocol = buildProtocol(ledgerText)
  return {
    ...baseProtocol,
    schemaVersion: 1,
    role: 'v4-residual-income-submodel-prospective-preregistration',
    registrationId: SUBMODEL_REGISTRATION_ID,
    registeredAt: SUBMODEL_REGISTERED_AT,
    amendedAt: SUBMODEL_AMENDED_AT,
    status: 'pre-registered-exploratory-awaiting-outcomes',
    confirmatory: false,
    inferenceClass: 'exploratory-post-hoc',
    inferenceWarning: 'The 71-row scope was selected after seeing the same cohort pre-read results and because it is a passing slice. The registered one-sided confidence gates are selection-conditional, not a fresh confirmatory alpha. This plan is not independent confirmation and cannot by itself produce a validated claim.',
    amendment: {
      at: SUBMODEL_AMENDED_AT,
      reason: 'Independent read-only prereg-reviewer review before outcome read: clarify non-confirmatory post-hoc framing and remove stale parent-route text.',
      outcomeReadAtAmendment: null,
      priorProtocolSha256: '1a24225a9f86172a2d7df2ce5a943f93b283ac827c998f49637c268908698986',
      priorLedgerSha256: 'd6a1ccbb2900451e6f1825fcb9381430625bcbf3d8315082333438ee4db47e42',
      changed: ['status and explicit confirmatory:false / inferenceClass fields', 'fixed copied audit.script and issuer-cluster wording', 'clarified selection-conditional claim limits'],
      gatesUnchanged: true,
      membershipUnchanged: true,
    },
    candidate: {
      ...baseProtocol.candidate,
      submodel: 'residual-income-financial',
    },
    ledger: { file: SUBMODEL_LEDGER_PATH, sha256: sha256Text(ledgerText), rows: ledger.rows.length },
    scope: ledger.scope,
    claimEffect: 'No claim upgrade. This post-hoc exploratory submodel plan is outcome-unseen, selection-conditional and non-confirmatory; the original full-cohort registration remains pre-read-gate-failed and the public claim stays research-preview. No validated claim can follow absent a new untouched sample or selection-aware confirmatory design.',
    outcome: {
      ...baseProtocol.outcome,
      priceRule: 'the frozen unadjusted entry quote in the submodel ledger: v4.price and v4.priceDate (identical to v3.price and v3.priceDate for all 71 rows)',
    },
    noOutcomeYet: {
      ...baseProtocol.noOutcomeYet,
      note: 'All 71 residual-income model rows were selected from the frozen 1010-row ledger and all model inputs frozen from the 2026-12-24 artifacts before any 2026-12-25 decision-date outcome. No outcome has been read.',
    },
    relationshipToOriginal: {
      originalRegistrationId: 'v4-current-candidate-prospective-2026-12-25',
      originalStatus: 'pre-registered-pre-read-gate-failed',
      originalRemainsFailed: true,
      noRescoringOfOriginal: true,
      note: 'This is a separately frozen, post-hoc residual-income submodel registration; it cannot turn the original 1010-row registration green or imply a full-candidate validation.',
    },
    independence: {
      ...baseProtocol.independence,
      rule: 'New outcome window begins after 2026-12-25 and no outcome has been read. This is a narrower post-hoc model-route subset of the already frozen 1010-row cohort, not a newly sampled issuer cohort; the original protocol remains failed and was not modified.',
    },
    estimand: {
      ...baseProtocol.estimand,
      primary: 'Within the residual-income financial submodel only: baseline v3 primaryRate minus candidate symmetricBlend primaryRate among outcome-resolved signals at the one mature read.',
      scope: 'Residual-income model route only; do not generalize to the full 1010-row or 1119-row candidate.',
      clusters: 'issuer CIK; 71 rows are 71 distinct CIK issuer clusters; no dual-class duplicate in this scoped slice.',
      claimUpgrade: 'None from this selection-conditional exploratory plan. Even if all gates pass, this supports only a post-hoc submodel analysis; a validated claim requires a new untouched sample or selection-aware confirmatory design and independent review.',
    },
    disclosure: {
      postHocScope: true,
      identifiedAfterFullCohortPreReadFailure: true,
      outcomeBlindAtRegistration: true,
      claimScope: 'residual-income-financial-submodel-only',
      claimUpgrade: 'Even if all gates later pass, this only supports a separately scoped exploratory result after fresh independent review; it is not a validated claim for the full candidate, is not alpha-controlled confirmation, and does not alter publicClaim.',
      selectionConditional: true,
    },
    excludedClaims: ['full candidate validated', 'all 1119 securities validated', 'original 1010-row protocol passed'],
    audit: { ...baseProtocol.audit, script: 'scripts/research/v4-residual-income-prospective.mjs', writeCommand: 'node scripts/research/v4-residual-income-prospective.mjs --write', checkCommand: 'node scripts/research/v4-residual-income-prospective.mjs --check' },
  }
}

export function writeSubmodel () {
  const ledger = buildSubmodelLedger()
  const ledgerText = JSON.stringify(ledger, null, 2) + '\n'
  const protocol = buildSubmodelProtocol(ledgerText)
  const protocolText = JSON.stringify(protocol, null, 2) + '\n'
  writeFileSync(resolve(ROOT, SUBMODEL_LEDGER_PATH) + '.tmp', ledgerText)
  renameSync(resolve(ROOT, SUBMODEL_LEDGER_PATH) + '.tmp', resolve(ROOT, SUBMODEL_LEDGER_PATH))
  writeFileSync(resolve(ROOT, SUBMODEL_PROTOCOL_PATH) + '.tmp', protocolText)
  renameSync(resolve(ROOT, SUBMODEL_PROTOCOL_PATH) + '.tmp', resolve(ROOT, SUBMODEL_PROTOCOL_PATH))
  return { ledger, protocol }
}

export function checkSubmodel () {
  const ledgerText = readText(SUBMODEL_LEDGER_PATH)
  const protocolText = readText(SUBMODEL_PROTOCOL_PATH)
  const expectedLedger = JSON.stringify(buildSubmodelLedger(), null, 2) + '\n'
  if (ledgerText !== expectedLedger) throw Error('Residual-income submodel ledger differs from deterministic rebuild')
  const expectedProtocol = JSON.stringify(buildSubmodelProtocol(expectedLedger), null, 2) + '\n'
  if (protocolText !== expectedProtocol) throw Error('Residual-income submodel protocol differs from deterministic rebuild')
  const protocol = JSON.parse(protocolText)
  if (protocol.protocol.baseProtocolHash !== v4ResearchProtocolHash()) throw Error('Submodel protocol base hash is stale')
  if (protocol.ledger.sha256 !== sha256Text(ledgerText)) throw Error('Submodel protocol ledger hash mismatch')
  if (protocol.status !== 'pre-registered-exploratory-awaiting-outcomes') throw Error('Submodel preregistration is not in its exploratory pre-read-passing state')
  if (protocol.confirmatory !== false || protocol.inferenceClass !== 'exploratory-post-hoc') throw Error('Submodel preregistration must stay explicitly non-confirmatory')
  if (protocol.audit.script !== 'scripts/research/v4-residual-income-prospective.mjs') throw Error('Submodel audit script pointer is stale')
  if (protocol.candidate.policySha256 !== POLICY_V4_HASH) {
    return { ok: true, registrationId: SUBMODEL_REGISTRATION_ID, status: protocol.status, supersededByPolicyHash: POLICY_V4_HASH, recordedPolicySha256: protocol.candidate.policySha256, summary: JSON.parse(ledgerText).summary, preReadGate: protocol.preReadGate }
  }
  return { ok: true, registrationId: SUBMODEL_REGISTRATION_ID, status: protocol.status, summary: JSON.parse(ledgerText).summary, preReadGate: protocol.preReadGate }
}

if (process.argv[1] && process.argv[1].endsWith('v4-residual-income-prospective.mjs')) {
  if (process.argv.includes('--write')) {
    const { ledger, protocol } = writeSubmodel()
    console.log(JSON.stringify({ wrote: SUBMODEL_LEDGER_PATH, protocol: SUBMODEL_PROTOCOL_PATH, status: protocol.status, summary: ledger.summary, preReadGate: protocol.preReadGate }, null, 2))
  } else if (process.argv.includes('--check')) {
    console.log(JSON.stringify(checkSubmodel(), null, 2))
  } else {
    console.error('Use --write or --check')
    process.exitCode = 2
  }
}
