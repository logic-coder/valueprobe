import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'
import { V4_RESEARCH_PROTOCOL, v4ResearchProtocolHash } from './v4-research-protocol.mjs'
import { STAGE3_SUBGROUP_PROTOCOL } from './v4-stage3-subgroup.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const PROSPECTIVE_LEDGER_PATH = 'scripts/research/v4-current-candidate-prospective-ledger-2026-12-25.json'
export const PROSPECTIVE_PROTOCOL_PATH = 'scripts/research/v4-current-candidate-prospective-protocol-2026-12-25.json'
export const PROSPECTIVE_SECTOR_MAP_PATH = 'scripts/research/v4-evidence/v4-current-candidate-prospective-sector-map-2026-12-25.json'
export const PROSPECTIVE_REGISTRATION_ID = 'v4-current-candidate-prospective-2026-12-25'
export const PROSPECTIVE_REGISTERED_AT = '2026-12-25T10:18:24.000Z'
export const PROSPECTIVE_DECISION_AT = '2026-12-25'
const V4_PATH = 'public/data/intrinsic/v4.json'
const V3_PATH = 'public/data/intrinsic/v3-current.json'
const MANIFEST_PATH = 'public/data/manifest.json'
const SIGNALS_PATH = 'public/data/signals.json'
const CATALOG_PATH = 'public/data/catalog.json'
const SECTOR_BANDS = '<1000 Agriculture; <1500 Mining; <1800 Construction; <4000 Manufacturing; <4900 Utilities; <5200 Wholesale; <6000 Retail; <6800 Financials; <9000 Services; else Public administration'

const pathOf = (relative) => resolve(ROOT, relative)
const readText = (relative) => readFileSync(pathOf(relative), 'utf8')
const readJson = (relative) => JSON.parse(readText(relative))
const sha256Text = (text) => createHash('sha256').update(text).digest('hex')
export const sha256File = (relative) => sha256Text(readFileSync(pathOf(relative)))
const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null

export function buildLedger () {
  const v4Text = readText(V4_PATH)
  const v3Text = readText(V3_PATH)
  const v4 = JSON.parse(v4Text)
  const v3 = JSON.parse(v3Text)
  const sectorMapText = readText(PROSPECTIVE_SECTOR_MAP_PATH)
  const sectorMap = JSON.parse(sectorMapText)
  assert.equal(v4.policyHash, POLICY_V4_HASH, 'v4 artifact policy hash is not the current candidate')
  assert.equal(v4.policyVersion, 'v4')
  assert.equal(v3.policyVersion, 'v3')
  assert.equal(sectorMap.role, 'v4-current-candidate-prospective-entry-issuer-sec-sic-sector-map')
  assert.equal(sectorMap.status, 'current-sec-submissions-sic-snapshot-not-point-in-time')
  const sectorByCik = new Map(sectorMap.entries.map((entry) => [entry.cik, entry]))
  const allEntries = Object.values(v4.entries)
  const excluded = { nonUsExchange: 0, usWithoutSecCompanyfactsCik: 0 }
  const rows = []
  let latestFiscalPeriod = null
  for (const entry of allEntries) {
    if (!/^(NASDAQ|NYSE):/.test(entry.symbol)) { excluded.nonUsExchange += 1; continue }
    const snapshot = readJson('public/data/' + entry.symbol.replace(':', '-') + '.json')
    const match = String(snapshot.eps_source || '').match(/CIK(\d{10})/i)
    if (!match) { excluded.usWithoutSecCompanyfactsCik += 1; continue }
    const cik = match[1]
    const sector = sectorByCik.get(cik)
    if (!sector) throw Error('Missing SEC SIC metadata for ' + entry.symbol + ' / ' + cik)
    const baseline = v3.entries[entry.symbol]
    if (!baseline) throw Error('Missing v3 comparator for ' + entry.symbol)
    const candidatePoint = entry.inputs?.pointEstimateAllowed === true
    const candidateMargin = Number.isFinite(entry.marginOfSafety) ? entry.marginOfSafety : null
    const baselineMargin = Number.isFinite(baseline.marginOfSafety) ? baseline.marginOfSafety : null
    const candidateSignal = entry.status === 'ok' && candidatePoint && candidateMargin !== null && candidateMargin > 0
    const baselineSignal = baseline.status === 'ok' && baselineMargin !== null && baselineMargin > 0
    const baselineValueAbovePriceSignal = baseline.status === 'ok' && Number.isFinite(baseline.value) && Number.isFinite(baseline.price) && baseline.value > baseline.price
    const latestAnnualDate = (snapshot.financials?.annual ?? []).map((annual) => annual.date).filter(Boolean).sort().at(-1) ?? null
    if (latestAnnualDate && (!latestFiscalPeriod || latestAnnualDate > latestFiscalPeriod)) latestFiscalPeriod = latestAnnualDate
    rows.push({
      symbol: entry.symbol,
      name: entry.name ?? snapshot.company ?? null,
      cik,
      issuerKey: 'CIK' + cik,
      sector: sector.secDivision,
      sic: sector.sic,
      price: entry.price,
      priceDate: entry.priceDate,
      v4Status: entry.status,
      v4Value: Number.isFinite(entry.value) ? entry.value : null,
      v4MarginOfSafety: candidateMargin,
      v4PointEstimateAllowed: candidatePoint,
      v4Comparability: entry.inputs?.comparability ?? null,
      v3Status: baseline.status,
      v3Value: Number.isFinite(baseline.value) ? baseline.value : null,
      v3MarginOfSafety: baselineMargin,
      v3Price: baseline.price,
      v3PriceDate: baseline.priceDate,
      candidateSignal,
      candidateComparable: entry.status === 'ok' && candidatePoint && candidateMargin !== null,
      baselineSignal,
      baselineValueAbovePriceSignal,
      baselineComparable: baseline.status === 'ok' && baselineMargin !== null,
    })
  }
  rows.sort((left, right) => left.symbol.localeCompare(right.symbol))
  const count = (predicate) => rows.filter(predicate).length
  const candidateSignals = rows.filter((row) => row.candidateSignal)
  const baselineSignals = rows.filter((row) => row.baselineSignal)
  const unionSignals = rows.filter((row) => row.candidateSignal || row.baselineSignal)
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
    latestFiscalPeriodInSnapshot: latestFiscalPeriod,
  }
  const sectors = {}
  for (const row of rows) sectors[row.sector] = (sectors[row.sector] ?? 0) + 1
  return {
    schemaVersion: 1,
    role: 'v4-current-candidate-prospective-ledger',
    registrationId: PROSPECTIVE_REGISTRATION_ID,
    status: 'frozen-before-outcomes',
    registeredAt: PROSPECTIVE_REGISTERED_AT,
    decisionAt: PROSPECTIVE_DECISION_AT,
    snapshotDate: String(v4.generatedAt).slice(0, 10),
    candidate: {
      id: V4_RESEARCH_PROTOCOL.evaluationCandidate,
      policyVersion: v4.policyVersion,
      policySha256: v4.policyHash,
      signalRule: 'v4.status=ok && inputs.pointEstimateAllowed=true && marginOfSafety > 0',
    },
    baseline: {
      id: 'v3',
      policyVersion: v3.policyVersion,
      policyHash: v3.policyHash,
      signalRule: 'v3.status=ok && finite marginOfSafety && marginOfSafety > 0 (strictly-positive assessable margin; raw value>price but unassessable is not a signal)',
    },
    sources: {
      v4: { file: V4_PATH, sha256: sha256Text(v4Text), generatedAt: v4.generatedAt, policyHash: v4.policyHash },
      v3: { file: V3_PATH, sha256: sha256Text(v3Text), generatedAt: v3.generatedAt, policyHash: v3.policyHash },
      manifest: { file: MANIFEST_PATH, sha256: sha256File(MANIFEST_PATH) },
      signals: { file: SIGNALS_PATH, sha256: sha256File(SIGNALS_PATH) },
      catalog: { file: CATALOG_PATH, sha256: sha256File(CATALOG_PATH) },
      sectorMap: { file: PROSPECTIVE_SECTOR_MAP_PATH, sha256: sha256Text(sectorMapText), generatedAt: sectorMap.generatedAt },
    },
    universe: {
      source: V4_PATH,
      selectionRule: 'Keep every current public/data/intrinsic/v4.json entry whose symbol is on NASDAQ or NYSE and whose snapshot eps_source contains a ten-digit SEC companyfacts CIK. This rule uses the exchange and pre-outcome SEC identity only; it does not use valuation status, margin, valuation currency, output comparability, returns, or any outcome.',
      includes: 'All SEC-CIK-linked NASDAQ/NYSE snapshot entries, including losses and v4 refusals.',
      excluded,
      size: rows.length,
      issuerClusters: new Set(rows.map((row) => row.issuerKey)).size,
      dualClassShareClasses: rows.reduce((groups, row) => { (groups[row.issuerKey] ??= []).push(row.symbol); return groups }, {}),
      observedAt: String(v4.generatedAt).slice(0, 10),
      decisionAt: PROSPECTIVE_DECISION_AT,
      clockStart: PROSPECTIVE_DECISION_AT,
    },
    summary,
    sectorCounts: sectors,
    rows,
  }
}

export function gateView (summary) {
  const maximumRefusalRate = V4_RESEARCH_PROTOCOL.gates.risk.maximumRefusalRate
  const maximumCoverageLoss = 0.05
  const checks = [
    { gate: 'maximumRefusalRate', passed: summary.candidateRefusalRate !== null && summary.candidateRefusalRate <= maximumRefusalRate, observed: summary.candidateRefusalRate, maximum: maximumRefusalRate },
    { gate: 'coverageNonInferiority', passed: summary.candidateOutputRate !== null && summary.baselineOutputRate !== null && summary.candidateOutputRate >= summary.baselineOutputRate - maximumCoverageLoss, observed: round4(summary.candidateOutputRate - summary.baselineOutputRate), minimum: -maximumCoverageLoss },
    { gate: 'comparisonCoverageNonInferiority', passed: summary.candidateComparable >= summary.baselineComparable - summary.allowedComparisonLoss, observed: summary.comparisonCoverageDifference, minimum: -summary.allowedComparisonLoss },
  ]
  return {
    status: 'pre-read-evaluated',
    outcomeDependent: false,
    passed: checks.every((row) => row.passed),
    checks,
    blockers: checks.filter((row) => !row.passed).map((row) => row.gate),
    pendingOutcomeDependentGates: ['minimumResolvedSignals', 'maximumUnresolvedShare', 'economicMargin', 'maximumMissedOpportunityRegression', 'minimumPaired', 'pairedNull', 'maximumSubgroupOverturnRegression', 'minimumSectorSignals'],
  }
}

export function buildProtocol (ledgerText) {
  const ledger = JSON.parse(ledgerText)
  const safety = V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin
  const gate = gateView(ledger.summary)
  return {
    schemaVersion: 1,
    role: 'v4-current-candidate-prospective-preregistration',
    registrationId: PROSPECTIVE_REGISTRATION_ID,
    status: gate.passed ? 'pre-registered-awaiting-outcomes' : 'pre-registered-pre-read-gate-failed',
    promoted: false,
    publicClaim: 'research-preview',
    supersedes: null,
    claimEffect: 'No claim upgrade. This prospective registration is outcome-unseen and its pre-read gate already fails; the committed v4-research-validation stays blocked and bound to the old policy.',
    registeredAt: PROSPECTIVE_REGISTERED_AT,
    decisionAt: PROSPECTIVE_DECISION_AT,
    candidate: {
      id: V4_RESEARCH_PROTOCOL.evaluationCandidate,
      policyVersion: ledger.candidate.policyVersion,
      policySha256: ledger.candidate.policySha256,
      signalRule: ledger.candidate.signalRule,
      comparisonRule: 'v4.status=ok && inputs.pointEstimateAllowed=true && finite marginOfSafety',
    },
    baseline: {
      id: 'v3',
      policyVersion: ledger.baseline.policyVersion,
      policyHash: ledger.baseline.policyHash,
      signalRule: ledger.baseline.signalRule,
      comparisonRule: 'v3.status=ok && finite marginOfSafety',
    },
    protocol: {
      baseVersion: V4_RESEARCH_PROTOCOL.version,
      baseProtocolHash: v4ResearchProtocolHash(),
      baseProtocolFile: 'scripts/research/v4-research-protocol.mjs',
      stage3Addendum: { file: 'scripts/research/v4-stage3-subgroup.mjs', sha256: sha256File('scripts/research/v4-stage3-subgroup.mjs'), minimumSubgroupSize: STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize, maximumSubgroupOverturnRegression: STAGE3_SUBGROUP_PROTOCOL.maximumSubgroupOverturnRegression, underpoweredSectorsNeutral: true, allUnderpoweredRequiresOtherGates: true },
    },
    ledger: { file: PROSPECTIVE_LEDGER_PATH, sha256: sha256Text(ledgerText), rows: ledger.rows.length },
    sectorMap: { file: PROSPECTIVE_SECTOR_MAP_PATH, sha256: ledger.sources.sectorMap.sha256, definition: 'SEC SIC numeric bands: ' + SECTOR_BANDS, pointInTime: false, frozenAtRegistration: true },
    independence: {
      releaseSampleDecisionAt: '2015-12-31',
      decisionDateDifferentFromRelease: true,
      rule: 'New outcome window begins after 2026-12-25; none of the prior 2015 release, 2016 final-holdout, 2013/2014/2015/2016 MidCap, SPY or MDY evaluation outcomes belongs to this sample. Issuer overlap with earlier samples is allowed because the confirmation is temporal: every outcome year is after registration. The snapshot inputs and candidate signal list are not a new historical holdout and the outcome have not been observed.',
      outcomeUnseen: true,
      historicalBlindSample: false,
      prospectiveOnly: true,
      noPostEntryOutcomeAtRegistration: true,
    },
    outcome: {
      minimumElapsedYears: 10,
      firstAnnualYearRule: 'first ten consecutive fiscal years ending after the frozen per-row priceDate; first annual report as filed; later amendments and restatements excluded',
      priceRule: 'the frozen unadjusted entry quote in the ledger: v4.price and v4.priceDate (identical to v3.price and v3.priceDate for all 1010 rows)',
      cashDefinition: V4_RESEARCH_PROTOCOL.metrics.safetyMargin.annualCash,
      discountRateDefinition: V4_RESEARCH_PROTOCOL.metrics.safetyMargin.discountRate,
      timingDefinition: V4_RESEARCH_PROTOCOL.metrics.safetyMargin.timing,
      classificationDefinition: V4_RESEARCH_PROTOCOL.metrics.safetyMargin.classifications,
      corporateActionDefinition: V4_RESEARCH_PROTOCOL.metrics.safetyMargin.corporateActions,
      missingOutcomeRule: 'Keep every row and every signal. Missing or unverifiable evidence stays unresolved; it is never imputed, replaced or removed.',
      earliestFormalReadAt: '2036-12-25',
      interimCheckpoints: ['2027-12-25', '2029-12-25', '2031-12-25'],
      interimRule: 'Interim checkpoints are descriptive only and cannot pass, fail, or change the formal read.',
      outcomeRead: null,
      outcomesResolved: 0,
    },
    estimand: {
      primary: 'baseline v3 primaryRate minus candidate symmetricBlend primaryRate among outcome-resolved signals at the one mature read',
      primaryDefinition: 'overturned / (supported + overturned + continuation-dependent) among each model\'s outcome-resolved signals',
      paired: 'issuer-cluster bootstrap over rows where both arms are outcome-resolved; one-sided 95% lower bound must be >= 0 while point estimate must be > 0',
      clusters: 'issuer CIK; the two Alphabet share classes share one issuer cluster',
      bootstrapReplicates: safety.bootstrapReplicates,
      bootstrapSeed: safety.bootstrapSeed,
      oneSidedConfidence: safety.oneSidedConfidence,
      claimUpgrade: 'Only after all gates pass may the sample be sent for a fresh independent review. This registration does not upgrade the public claim and does not change validated status.',
    },
    gates: {
      minimumResolvedSignals: safety.minimumResolvedSignals,
      maximumUnresolvedShare: safety.maximumUnresolvedShare,
      economicMargin: safety.economicMargin,
      oneSidedConfidence: safety.oneSidedConfidence,
      maximumRefusalRate: V4_RESEARCH_PROTOCOL.gates.risk.maximumRefusalRate,
      maximumMissedOpportunityRegression: safety.maximumMissedOpportunityRegression,
      maximumSubgroupOverturnRegression: safety.maximumSubgroupOverturnRegression,
      minimumSubgroupSize: V4_RESEARCH_PROTOCOL.gates.risk.minimumSubgroupSize,
      minimumSectorSignals: STAGE3_SUBGROUP_PROTOCOL.minimumSubgroupSize,
      minimumPaired: V4_RESEARCH_PROTOCOL.gates.risk.minimumPaired,
      maximumSubgroupRegression: V4_RESEARCH_PROTOCOL.gates.risk.maximumSubgroupRegression,
      comparisonCoverageSizing: safety.comparisonCoverageSizing,
      maximumCoverageLoss: 0.05,
      bootstrapReplicates: safety.bootstrapReplicates,
      bootstrapSeed: safety.bootstrapSeed,
    },
    preReadGate: gate,
    stoppingRule: gate.passed
      ? 'Do not read or score before the first complete ten-fiscal-year window; read once; no threshold, cohort or denominator changes.'
      : 'STOP before outcome scoring. This frozen registration fails an outcome-independent gate on its registration snapshot. Do not edit its cohort, gates, labels or denominator to rescue it. A changed candidate or rule needs a new policy hash and a separate newly registered sample.',
    noOutcomeYet: {
      outcomesResolved: 0,
      awaitingOutcome: ledger.summary.unionSignals,
      latestFiscalPeriodInSnapshot: ledger.summary.latestFiscalPeriodInSnapshot,
      decisionAt: PROSPECTIVE_DECISION_AT,
      note: 'All 1010 rows were selected and all model inputs frozen from the 2026-12-24 artifacts before any 2026-12-25 decision-date outcome. Outcomes remain unseen.',
    },
    audit: {
      script: 'scripts/research/v4-current-candidate-prospective.mjs',
      writeCommand: 'node scripts/research/v4-current-candidate-prospective.mjs --write',
      checkCommand: 'node scripts/research/v4-current-candidate-prospective.mjs --check',
      sourceHashCheck: 'Rebuild ledger and protocol from current artifacts and compare exact bytes; never re-fetch the network or outcomes.',
    },
  }
}

export function writeProspective () {
  const ledger = buildLedger()
  const ledgerText = JSON.stringify(ledger, null, 2) + '\n'
  const protocol = buildProtocol(ledgerText)
  const protocolText = JSON.stringify(protocol, null, 2) + '\n'
  writeFileSync(pathOf(PROSPECTIVE_LEDGER_PATH) + '.tmp', ledgerText)
  renameSync(pathOf(PROSPECTIVE_LEDGER_PATH) + '.tmp', pathOf(PROSPECTIVE_LEDGER_PATH))
  writeFileSync(pathOf(PROSPECTIVE_PROTOCOL_PATH) + '.tmp', protocolText)
  renameSync(pathOf(PROSPECTIVE_PROTOCOL_PATH) + '.tmp', pathOf(PROSPECTIVE_PROTOCOL_PATH))
  return { ledger, protocol }
}

export function checkProspective () {
  const ledgerText = readText(PROSPECTIVE_LEDGER_PATH)
  const protocolText = readText(PROSPECTIVE_PROTOCOL_PATH)
  const registered = JSON.parse(protocolText)
  const registeredLedger = JSON.parse(ledgerText)
  if (registered.ledger.sha256 !== sha256Text(ledgerText)) throw Error('Historical prospective ledger hash mismatch')
  if (registered.candidate.policySha256 !== registeredLedger.candidate.policySha256) throw Error('Historical prospective peer hashes disagree')
  if (registered.candidate.policySha256 !== POLICY_V4_HASH) {
    if (registered.status !== 'pre-registered-pre-read-gate-failed') throw Error('Superseded prospective registration status changed')
    return { ok: true, registrationId: PROSPECTIVE_REGISTRATION_ID, status: registered.status, supersededByPolicyHash: POLICY_V4_HASH, recordedPolicySha256: registered.candidate.policySha256, summary: registeredLedger.summary, preReadGate: registered.preReadGate }
  }
  const expectedLedger = JSON.stringify(buildLedger(), null, 2) + '\n'
  if (ledgerText !== expectedLedger) throw Error('Prospective ledger differs from deterministic rebuild')
  const expectedProtocol = JSON.stringify(buildProtocol(expectedLedger), null, 2) + '\n'
  if (protocolText !== expectedProtocol) throw Error('Prospective protocol differs from deterministic rebuild')
  const protocol = JSON.parse(protocolText)
  if (protocol.protocol.baseProtocolHash !== v4ResearchProtocolHash()) throw Error('Prospective protocol is stale: base protocol hash changed')
  if (protocol.candidate.policySha256 !== POLICY_V4_HASH) throw Error('Prospective protocol is stale: candidate policy hash changed')
  if (protocol.ledger.sha256 !== sha256Text(ledgerText)) throw Error('Prospective protocol ledger sha does not match ledger bytes')
  if (protocol.status !== 'pre-registered-pre-read-gate-failed') throw Error('Prospective registration is not in its expected pre-read-blocked state')
  return { ok: true, registrationId: PROSPECTIVE_REGISTRATION_ID, status: protocol.status, summary: JSON.parse(ledgerText).summary, preReadGate: protocol.preReadGate }
}

if (process.argv[1] && process.argv[1].endsWith('v4-current-candidate-prospective.mjs')) {
  if (process.argv.includes('--write')) {
    const { ledger, protocol } = writeProspective()
    console.log(JSON.stringify({ wrote: PROSPECTIVE_LEDGER_PATH, protocol: PROSPECTIVE_PROTOCOL_PATH, status: protocol.status, summary: ledger.summary, preReadGate: protocol.preReadGate }, null, 2))
  } else if (process.argv.includes('--check')) {
    console.log(JSON.stringify(checkProspective(), null, 2))
  } else {
    console.error('Use --write or --check')
    process.exitCode = 2
  }
}
