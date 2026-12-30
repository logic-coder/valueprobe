import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  EXCLUSION_REASON_ORDER,
  PRODUCTION_SIGNAL_RULE,
  evaluateSignalEligibility,
  meetsMarginThreshold,
  primaryExclusionReason,
  round4,
} from '../src/lib/comparisonEligibility.js'
import { baselineBytes, baselineJson, baselineSha256, readBaselineManifest, verifyBaselineArchive } from './research/baseline-archive.mjs'
import { PAUSED_SIGNAL_POLICY_ID, PAUSED_SIGNAL_POLICY_VERSION, SIGNAL_ARTIFACT_STATE } from '../src/lib/signalPolicyState.js'

export const SIGNAL_OUT = 'public/data/signals.json'
const MANIFEST_PATH = 'public/data/manifest.json'
const PUBLISH_PATH = 'public/data/publish.json'
export const SIGNAL_CANDIDATE = PRODUCTION_SIGNAL_RULE.parent.specFile
export const SIGNAL_CANDIDATE_SHA256 = PRODUCTION_SIGNAL_RULE.parent.specSha256
export const SIGNAL_POLICY_VERSION = PRODUCTION_SIGNAL_RULE.version
export const SIGNAL_POLICY_ID = PRODUCTION_SIGNAL_RULE.id
export const LEGACY_SIGNAL_POLICY_VERSION = PRODUCTION_SIGNAL_RULE.parent.version
export const ROLLBACK_SNAPSHOT = 'scripts/research/v4-option3-v43-rollback-snapshot.json'
export const CORRECTED_ROLLBACK_SNAPSHOT = 'scripts/research/v4-option3-v43-rollback-snapshot-corrected-2026-12-20.json'
export const BASELINE_SIGNAL_ARCHIVE = 'scripts/research/baseline-2026-12-20/files/public/data/signals.json'
export const CURRENT_V3_OUT = 'public/data/intrinsic/v3-current.json'
export const CURRENT_V3_ROLE = 'current-snapshot-v3-comparator'
export const CURRENT_V3_POLICY_HASH = '5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b'
// Byte digest of the historical d499203 comparator. It must not be regenerated
// from the repaired currency evidence unless the owner supersedes the freeze.
export const CURRENT_V3_SHA256 = 'a261d12a45d7021498106acf6b622f9dd64338a3525143a5a312145566e8a0fa'
export const SIGNAL_MANIFEST_EXTRAS = ['intrinsic/v3-current.json', 'signals.json']

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const round4Safe = (value) => round4(value)
export const signalArtifactText = (artifact) => JSON.stringify(artifact, null, 2) + '\n'
export const signalArtifactSha256 = (artifact) => sha256(signalArtifactText(artifact))

/** Frozen V4.3 / V3 replay: reads the baseline bytes, not live production files. */
export function legacySignalPolicy (root = process.cwd(), policy = LEGACY_SIGNAL_POLICY_VERSION) {
  const v3Bytes = baselineBytes(root, 'public/data/intrinsic/v3.json')
  const v4Bytes = baselineBytes(root, 'public/data/intrinsic/v4.json')
  const specBytes = baselineBytes(root, SIGNAL_CANDIDATE)
  const v3 = JSON.parse(v3Bytes.toString('utf8'))
  const v4 = JSON.parse(v4Bytes.toString('utf8'))
  const spec = JSON.parse(specBytes.toString('utf8'))
  if (sha256(specBytes) !== SIGNAL_CANDIDATE_SHA256) throw new Error('V4.3 candidate spec hash changed')
  if (policy !== LEGACY_SIGNAL_POLICY_VERSION && policy !== 'v3') throw new Error('unknown legacy signal policy: ' + policy)

  const valued = []
  for (const [symbol, a] of Object.entries(v3.entries)) {
    const b = v4.entries[symbol]
    if (!b || a.status !== 'ok' || b.status !== 'ok' || !(a.value > 0) || !(a.price > 0)) continue
    if (!(b.value > 0)) continue
    valued.push({ symbol, a, b })
  }
  if (valued.length !== v4.coverage.valued) throw new Error('v3/v4 valued universe mismatch: ' + valued.length + ' vs ' + v4.coverage.valued)

  const v3Positive = valued.filter(({ a }) => a.value > a.price)
  const rows = []
  for (const { symbol, a, b } of valued) {
    const pointEstimateAllowed = b.inputs?.pointEstimateAllowed === true
    // Decide the adopted anchor and its source once; margin, label and
    // selection all read this same value. The frozen v3 snapshot used to set
    // anchorValue = v3.value but derive anchoredMargin from v4.value.
    const anchor = policy === 'v3'
      ? { value: a.value, source: 'v3' }
      : pointEstimateAllowed ? { value: b.value, source: 'v4' } : { value: a.value, source: 'v3' }
    const v3Margin = (a.value - a.price) / a.value
    const anchoredMargin = (anchor.value - a.price) / anchor.value
    const selected = policy === 'v3' ? a.value > a.price : v3Margin >= 0.10 && anchoredMargin >= 0.10
    if (!selected) continue
    rows.push({
      symbol, name: a.name ?? b.name ?? symbol, price: a.price,
      currency: b.inputs?.currency ?? a.inputs?.currency ?? null,
      v3Value: a.value, v4Value: b.value,
      anchorValue: anchor.value,
      anchorSource: anchor.source,
      pointEstimateAllowed,
      comparability: b.inputs?.comparability ?? null,
      v3Margin: round4(v3Margin),
      anchoredMargin: round4(anchoredMargin),
    })
  }
  rows.sort((x, y) => x.symbol.localeCompare(y.symbol))

  const snapshot = {
    schemaVersion: 1,
    kind: 'valueprobe-signal-policy',
    policy: policy === 'v3'
      ? { id: 'V3-positive', version: 'v3', signalRule: 'v3.value > price', thresholds: null }
      : {
          id: spec.id, version: spec.policyVersion, policyVersion: spec.policyVersion,
          signalRule: spec.definition.signalRule, comparisonValue: spec.definition.comparisonValue,
          thresholds: spec.definition.thresholds, missing: spec.definition.missing,
          specFile: SIGNAL_CANDIDATE, specSha256: SIGNAL_CANDIDATE_SHA256,
        },
    fallbackPolicy: { version: 'v3', signalRule: 'v3.value > price', signalCount: v3Positive.length },
    generatedAt: v4.generatedAt,
    sources: {
      v3: { file: 'public/data/intrinsic/v3.json', policyVersion: v3.policyVersion, generatedAt: v3.generatedAt, sha256: sha256(v3Bytes) },
      v4: { file: 'public/data/intrinsic/v4.json', policyVersion: v4.policyVersion, generatedAt: v4.generatedAt, sha256: sha256(v4Bytes) },
    },
    summary: {
      universe: v4.universe?.declared ?? Object.keys(v4.entries).length,
      valued: valued.length,
      v3Positive: v3Positive.length,
      signals: rows.length,
      pointEstimateAllowedSignals: rows.filter((row) => row.pointEstimateAllowed).length,
      removedFromV3Positive: v3Positive.length - rows.length,
    },
    rows,
  }
  return policy === 'v3' ? correctedV3Snapshot(root, snapshot) : snapshot
}

/**
 * The frozen v3 rollback snapshot is kept untouched as the historical
 * original. This corrected snapshot keeps its 220 rows and v3 definition,
 * but derives anchoredMargin from the anchorValue actually shown on the row.
 */
function correctedV3Snapshot (root, snapshot) {
  const originalBytes = readFileSync(resolve(root, ROLLBACK_SNAPSHOT))
  const original = JSON.parse(originalBytes.toString('utf8'))
  if (original.rows.length !== snapshot.rows.length) throw new Error('v3 rollback snapshot row count changed')
  const originalBySymbol = new Map(original.rows.map((row) => [row.symbol, row]))
  const changed = snapshot.rows.filter((row) => originalBySymbol.get(row.symbol)?.anchoredMargin !== row.anchoredMargin)
  return {
    ...snapshot,
    policy: {
      ...snapshot.policy,
      id: 'V3-positive-corrected',
      version: 'v3-corrected-1',
      parentVersion: 'v3',
    },
    correction: {
      reason: 'anchoredMargin is derived from the anchorValue shown on the same row; the frozen original used v4.value for point-estimate-allowed rows while labeling the anchor v3',
      originalFile: ROLLBACK_SNAPSHOT,
      originalSha256: sha256(originalBytes),
      originalRowsWithChangedMargin: changed.length,
      rule: 'anchoredMargin = round4((anchorValue - price) / anchorValue); for this snapshot anchorValue = v3Value',
    },
  }
}

function readProductionInputs (root, dataDir = 'public/data') {
  const base = resolve(root, dataDir)
  const v3Bytes = readFileSync(resolve(base, 'intrinsic/v3-current.json'))
  const v4Bytes = readFileSync(resolve(base, 'intrinsic/v4.json'))
  const v3 = JSON.parse(v3Bytes.toString('utf8'))
  const v4 = JSON.parse(v4Bytes.toString('utf8'))
  if (v3.policyVersion !== 'v3' || v4.policyVersion !== 'v4') throw new Error('unexpected intrinsic policy version')
  if (!v3.entries || !v4.entries) throw new Error('intrinsic entries missing')
  const v3Keys = Object.keys(v3.entries).sort()
  const v4Keys = Object.keys(v4.entries).sort()
  if (v3Keys.length !== v4Keys.length || v3Keys.some((key, index) => key !== v4Keys[index])) throw new Error('v3/v4 entry key sets differ')
  if (new Set(v4Keys).size !== v4Keys.length) throw new Error('duplicate security keys in intrinsic artifact')
  if (v4.universe?.declared != null && v4.universe.declared !== v4Keys.length) throw new Error('intrinsic universe count differs from entries')
  return { v3, v4, v3Bytes, v4Bytes, keys: v4Keys }
}

/** Both arms must come from the same snapshot/rates batch; the historical v3 file is replay-only. */
export function assertCurrentV3Comparator (v3, v4) {
  if (v3?.policyVersion !== 'v3' || v4?.policyVersion !== 'v4') throw new Error('unexpected intrinsic policy version')
  if (v3.policyHash !== CURRENT_V3_POLICY_HASH) throw new Error('current v3 comparator policy hash changed')
  if (v3.generatedAt !== v4.generatedAt) throw new Error('current v3 comparator and v4 generatedAt differ')
  if (JSON.stringify(v3.rates) !== JSON.stringify(v4.rates)) throw new Error('current v3 comparator and v4 rates differ')
  if (v3.universe?.declared !== v4.universe?.declared) throw new Error('current v3 comparator and v4 universe differ')
}

/**
 * Production V4.4 rule: both v3 and v4 must be quote-comparable on the same
 * security, currency, price and quote date, and both must clear 10%. There is
 * no v3 anchor fallback. Exclusions are counted for the full universe.
 */
/**
 * Pure production computation: inputs are two in-memory entry maps, the frozen
 * V4.3 rows used for the removal ledger, and an explicit rule. No filesystem
 * access happens here. The file-reading wrapper below supplies batch
 * provenance (hashes, manifest identity and time) so tests can pass fixtures
 * without a repository root.
 */
export function computeComparableSignalPolicy ({ v3, v4, legacy, rule = PRODUCTION_SIGNAL_RULE, batch = {} }) {
  if (!rule || typeof rule.id !== 'string' || typeof rule.version !== 'string' || !rule.thresholds ||
      typeof rule.thresholds.v3Margin !== 'number' || typeof rule.thresholds.v4Margin !== 'number') {
    throw new Error('an explicit signal rule with version and thresholds is required')
  }
  if (!v3?.entries || !v4?.entries || typeof v3.entries !== 'object' || typeof v4.entries !== 'object') throw new Error('intrinsic entries missing')
  if (v3.policyVersion !== 'v3' || v4.policyVersion !== 'v4') throw new Error('unexpected intrinsic policy version')
  if (!Array.isArray(legacy?.rows) || !legacy.summary) throw new Error('legacy V4.3 signal artifact is missing rows or summary')
  if (legacy.policy?.version !== LEGACY_SIGNAL_POLICY_VERSION || legacy.summary.signals !== 138) {
    throw new Error('baseline V4.3 signal artifact is not the frozen 138-row snapshot')
  }
  const keys = Object.keys(v4.entries).sort()
  const v3Keys = Object.keys(v3.entries).sort()
  if (v3Keys.length !== keys.length || v3Keys.some((key, index) => key !== keys[index])) throw new Error('v3/v4 entry key sets differ')
  if (new Set(keys).size !== keys.length) throw new Error('duplicate security keys in intrinsic artifact')
  if (v4.universe?.declared != null && v4.universe.declared !== keys.length) throw new Error('intrinsic universe count differs from entries')

  const legacySymbols = new Set(legacy.rows.map((row) => row.symbol))
  const exclusionAll = {}
  const exclusionPrimary = {}
  const eligible = []
  const excluded = []
  let valued = 0
  let v3Positive = 0
  for (const symbol of keys) {
    const a = v3.entries[symbol]
    const b = v4.entries[symbol]
    if (a.status === 'ok' && b.status === 'ok' && a.value > 0 && a.price > 0 && b.value > 0) valued += 1
    if (a.status === 'ok' && a.value > 0 && a.price > 0 && a.value > a.price) v3Positive += 1
    const result = evaluateSignalEligibility({ v3Entry: a, v4Entry: b, symbol, rule })
    if (result.eligible) {
      eligible.push({ symbol, a, b, result })
      continue
    }
    const primary = primaryExclusionReason(result.reasons)
    exclusionPrimary[primary] = (exclusionPrimary[primary] || 0) + 1
    for (const code of result.reasons) exclusionAll[code] = (exclusionAll[code] || 0) + 1
    excluded.push({ symbol, primaryReason: primary, reasons: result.reasons })
  }
  eligible.sort((x, y) => x.symbol.localeCompare(y.symbol))
  const rows = eligible.map(({ symbol, a, b, result }) => ({
    symbol,
    name: b.name ?? a.name ?? symbol,
    price: b.price,
    priceDate: b.priceDate,
    currency: b.inputs.currency,
    v3Value: a.value,
    v3Margin: round4Safe(result.margins.v3),
    v4Value: b.value,
    v4Margin: round4Safe(result.margins.v4),
    anchorValue: b.value,
    anchorSource: 'v4',
    anchoredMargin: round4Safe(result.margins.v4),
    marginOfSafetyPct: b.marginOfSafety,
    pointEstimateAllowed: true,
    comparability: b.inputs.comparability,
  }))
  for (const row of rows) {
    if (!meetsMarginThreshold(row.v3Value, row.price, rule.thresholds.v3Margin) ||
        !meetsMarginThreshold(row.v4Value, row.price, rule.thresholds.v4Margin)) {
      throw new Error('signal row fails the rule threshold: ' + row.symbol)
    }
  }
  const removedFromLegacy = excluded.filter((row) => legacySymbols.has(row.symbol))
  const addedVsLegacy = rows.filter((row) => !legacySymbols.has(row.symbol)).map((row) => row.symbol)
  if (removedFromLegacy.length + rows.filter((row) => legacySymbols.has(row.symbol)).length !== legacy.summary.signals) {
    throw new Error('legacy signal accounting does not conserve rows')
  }

  const result = {
    schemaVersion: 1,
    kind: 'valueprobe-signal-policy',
    state: SIGNAL_ARTIFACT_STATE.ACTIVE,
    policy: {
      id: rule.id,
      version: rule.version,
      policyVersion: v4.policyVersion,
      ...(rule.parent ? { parent: { ...rule.parent } } : {}),
      signalRule: 'signal only when both v3 and v4 are quote-comparable on the same security, currency, price and quote date, and both margins meet 10% (10*price <= 9*value in integer decimal units); the v4 arm never falls back to v3.value',
      comparisonValue: 'v4.value (point estimate required); v3.value is an independent gate, not a fallback',
      thresholds: { ...rule.thresholds },
      missing: 'no signal unless both arms have finite positive values and complete comparable quotes; a missing v4 point-estimate permission excludes the row',
      exclusionReasons: [...EXCLUSION_REASON_ORDER],
      exclusions: {
        eligible: rows.length,
        primary: Object.fromEntries(Object.entries(exclusionPrimary).sort(([a], [b]) => a.localeCompare(b))),
        all: Object.fromEntries(Object.entries(exclusionAll).sort(([a], [b]) => a.localeCompare(b))),
        primaryTotal: excluded.length,
      },
    },
    fallbackPolicy: { version: 'v3', role: 'gate-only-no-anchor-fallback', signalCount: v3Positive },
    generatedAt: batch.generatedAt ?? v4.generatedAt,
    ...(batch.sources ? { sources: batch.sources } : {}),
    summary: {
      universe: v4.universe?.declared ?? keys.length,
      valued,
      v3Positive,
      signals: rows.length,
      pointEstimateAllowedSignals: rows.length,
      bothArmsComparableSignals: rows.length,
      removedFromV3Positive: v3Positive - rows.length,
      legacyV43Signals: legacy.summary.signals,
      legacyPointEstimateAllowedSignals: legacy.summary.pointEstimateAllowedSignals,
      removedFromLegacyV43: removedFromLegacy.length,
      addedVsLegacyV43: addedVsLegacy.length,
    },
    legacyAccounting: {
      source: 'scripts/research/baseline-2026-12-20/files/public/data/signals.json',
      removed: removedFromLegacy,
      added: addedVsLegacy,
    },
    rows,
  }
  return result
}

/** Read the two live intrinsic files and pass their bytes + provenance to the pure computation. */
export function buildComparableSignalPolicy (root = process.cwd()) {
  const { v3, v4, v3Bytes, v4Bytes } = readProductionInputs(root)
  return buildComparableSignalPolicyFromArtifacts({ root, v3, v4, v3Sha: sha256(v3Bytes), v4Sha: sha256(v4Bytes) })
}

/** Pure-batch wrapper: the caller supplies artifacts built together from the staged data. */
export function buildComparableSignalPolicyFromArtifacts ({ root = process.cwd(), v3, v4, v3Sha, v4Sha }) {
  assertCurrentV3Comparator(v3, v4)
  const legacy = baselineJson(root, 'public/data/signals.json')
  const baselineManifest = readBaselineManifest(root)
  const baseline = Object.fromEntries(baselineManifest.files.map((file) => [file.path, file.sha256]))
  const baselineV3Hash = baselineJson(root, 'public/data/intrinsic/v3.json').policyHash
  v3Sha ??= sha256(JSON.stringify(v3, null, 2) + '\n')
  v4Sha ??= sha256(JSON.stringify(v4, null, 2) + '\n')
  return computeComparableSignalPolicy({
    v3,
    v4,
    legacy,
    rule: PRODUCTION_SIGNAL_RULE,
    batch: {
      generatedAt: v4.generatedAt,
      sources: {
        v3: { file: CURRENT_V3_OUT, role: CURRENT_V3_ROLE, policyVersion: v3.policyVersion, policyHash: v3.policyHash, generatedAt: v3.generatedAt, sha256: v3Sha },
        v4: { file: 'public/data/intrinsic/v4.json', policyVersion: v4.policyVersion, policyHash: v4.policyHash, generatedAt: v4.generatedAt, sha256: v4Sha },
        batch: { sameGeneratedAt: true, sameRates: true, currentV3Comparator: true },
        baseline: {
          archive: 'scripts/research/baseline-2026-12-20/manifest.json',
          baselineCommit: baselineManifest.baselineCommit,
          inputsMatchBaseline: baselineV3Hash === v3.policyHash && baseline['public/data/intrinsic/v4.json'] === v4Sha,
          legacyV43SignalsSha256: baselineSha256(root, 'public/data/signals.json'),
        },
      },
    },
  })
}

export function buildSignalPolicy (root = process.cwd(), policy = SIGNAL_POLICY_VERSION) {
  if (policy === SIGNAL_POLICY_VERSION || policy === SIGNAL_POLICY_ID) return buildComparableSignalPolicy(root)
  if (policy === LEGACY_SIGNAL_POLICY_VERSION) return legacySignalPolicy(root, policy)
  if (policy === 'v3' || policy === 'v3-corrected-1' || policy === 'V3-positive-corrected') return legacySignalPolicy(root, 'v3')
  throw new Error('unknown signal policy: ' + policy)
}

/**
 * Reversible fallback: no v3 rollback rule has passed the current
 * qualification review, so the current screen is empty until the active V4.4
 * list is restored. The last qualified rows stay visible as reference only.
 */
export function pauseSignalPolicy (active, pausedAt = new Date().toISOString()) {
  if (active?.state === SIGNAL_ARTIFACT_STATE.PAUSED) return active
  if (active?.state !== SIGNAL_ARTIFACT_STATE.ACTIVE) throw new Error('only an active signal artifact can be paused')
  if (active.policy?.id !== SIGNAL_POLICY_ID || active.policy?.version !== SIGNAL_POLICY_VERSION) throw new Error('unexpected production policy id')
  if (!Array.isArray(active.rows) || active.rows.length !== active.summary?.signals) throw new Error('active signal artifact summary disagrees')
  return {
    schemaVersion: 1,
    kind: 'valueprobe-signal-policy',
    state: SIGNAL_ARTIFACT_STATE.PAUSED,
    policy: {
      id: PAUSED_SIGNAL_POLICY_ID,
      version: PAUSED_SIGNAL_POLICY_VERSION,
      signalRule: 'screening paused: no v3 rollback policy has passed the current qualification review; the last qualified list is reference only and single-stock pages remain available',
      thresholds: null,
      resumesFrom: { id: active.policy.id, version: active.policy.version },
    },
    pausedAt,
    generatedAt: active.generatedAt,
    sources: active.sources,
    summary: {
      ...active.summary,
      signals: 0,
      pointEstimateAllowedSignals: 0,
      bothArmsComparableSignals: 0,
      retainedSignals: active.rows.length,
    },
    reference: {
      kind: 'recomputed-reference',
      rule: active.policy.id,
      ruleVersion: active.policy.version,
      generatedAt: active.generatedAt,
      notApprovalRecord: true,
      sources: {
        v3Sha256: active.sources?.v3?.sha256 ?? null,
        v4Sha256: active.sources?.v4?.sha256 ?? null,
      },
      note: 'Rows in lastQualified are recomputed by the stated active rule on this source batch. They are not the pre-pause approved list and not current signals.',
    },
    lastQualified: { ...active, sha256: signalArtifactSha256(active) },
    rows: [],
  }
}

export function buildPausedSignalPolicy (root = process.cwd(), pausedAt = new Date().toISOString()) {
  const committedText = readFileSync(resolve(root, SIGNAL_OUT), 'utf8')
  const committed = JSON.parse(committedText)
  const expected = buildComparableSignalPolicy(root)
  if (committed.state === SIGNAL_ARTIFACT_STATE.PAUSED) {
    const selected = selectSignalArtifact(expected, committed)
    if (signalArtifactText(selected) === committedText) return committed
    // A refresh while paused keeps the original pausedAt but replaces the reference list.
    return selected
  }
  if (committedText !== signalArtifactText(expected)) throw new Error('active signal artifact differs from deterministic rebuild; refusing to pause it')
  return pauseSignalPolicy(expected, pausedAt)
}

/** Keep the selected active/paused state while the data batch underneath is rebuilt. */
export function selectSignalArtifact (active, previous) {
  if (!previous || previous.state === SIGNAL_ARTIFACT_STATE.ACTIVE) return active
  if (previous.state !== SIGNAL_ARTIFACT_STATE.PAUSED) throw new Error('previous signal artifact has an unknown state')
  if (typeof previous.pausedAt !== 'string' || Number.isNaN(Date.parse(previous.pausedAt))) throw new Error('previous paused signal artifact has no valid pausedAt')
  return pauseSignalPolicy(active, previous.pausedAt)
}

function verifyPausedSignalPolicy (committed, expected) {
  const expectedText = signalArtifactText(expected)
  if (committed.schemaVersion !== 1 || committed.kind !== 'valueprobe-signal-policy') return { ok: false, reason: 'paused signal artifact has an unexpected kind' }
  if (committed.policy?.id !== PAUSED_SIGNAL_POLICY_ID || committed.policy?.version !== PAUSED_SIGNAL_POLICY_VERSION) return { ok: false, reason: 'unexpected paused policy id' }
  if (!Array.isArray(committed.rows) || committed.rows.length !== 0) return { ok: false, reason: 'paused signal artifact must have an empty current list' }
  if (committed.summary?.signals !== 0 || committed.summary?.pointEstimateAllowedSignals !== 0 || committed.summary?.bothArmsComparableSignals !== 0) return { ok: false, reason: 'paused signal summary still claims current signals' }
  if (committed.summary?.retainedSignals !== expected.rows.length) return { ok: false, reason: 'paused retained-signal count disagrees' }
  for (const key of Object.keys(expected.summary)) {
    if (committed.summary?.[key] !== (key === 'signals' || key === 'pointEstimateAllowedSignals' || key === 'bothArmsComparableSignals' ? 0 : expected.summary[key])) return { ok: false, reason: 'paused summary disagrees on ' + key }
  }
  if (typeof committed.pausedAt !== 'string' || Number.isNaN(Date.parse(committed.pausedAt))) return { ok: false, reason: 'paused artifact has no valid pausedAt' }
  if (!committed.lastQualified || committed.lastQualified.state !== SIGNAL_ARTIFACT_STATE.ACTIVE) return { ok: false, reason: 'paused artifact has no last qualified active list' }
  if (committed.lastQualified.sha256 !== sha256(expectedText)) return { ok: false, reason: 'last qualified list hash differs from the current active rebuild' }
  const last = { ...committed.lastQualified }
  delete last.sha256
  if (signalArtifactText(last) !== expectedText) return { ok: false, reason: 'last qualified list differs from the current active rebuild' }
  if (committed.lastQualified.rows.length !== committed.summary.retainedSignals) return { ok: false, reason: 'paused retained-signal rows disagree' }
  return { ok: true }
}

export function verifySignalPolicy (root = process.cwd()) {
  const archive = verifyBaselineArchive(root)
  if (!archive.ok) return { ok: false, reason: 'frozen baseline archive is corrupt', problems: archive.problems }
  const expected = buildComparableSignalPolicy(root)
  if (expected.policy.id !== SIGNAL_POLICY_ID || expected.policy.version !== SIGNAL_POLICY_VERSION) return { ok: false, reason: 'unexpected production policy id' }
  if (expected.rows.length !== expected.summary.signals || expected.summary.signals !== expected.summary.pointEstimateAllowedSignals) return { ok: false, reason: 'signal summary counts disagree' }
  const symbols = new Set(expected.rows.map((row) => row.symbol))
  if (symbols.size !== expected.rows.length) return { ok: false, reason: 'duplicate symbols in signals' }
  for (const row of expected.rows) {
    if (!meetsMarginThreshold(row.v3Value, row.price, 0.1) || !meetsMarginThreshold(row.v4Value, row.price, 0.1)) return { ok: false, reason: 'threshold check failed on ' + row.symbol }
    if (row.anchorSource !== 'v4' || row.anchorValue !== row.v4Value || row.pointEstimateAllowed !== true) return { ok: false, reason: 'non-v4 anchor on ' + row.symbol }
  }
  const currentV3 = sha256(readFileSync(resolve(root, CURRENT_V3_OUT)))
  const currentV4 = sha256(readFileSync(resolve(root, 'public/data/intrinsic/v4.json')))
  if (expected.sources.v3.sha256 !== currentV3 || expected.sources.v4.sha256 !== currentV4) {
    return { ok: false, reason: 'signal sources do not match the live intrinsic artifacts' }
  }
  if (expected.sources.v3.role !== CURRENT_V3_ROLE || expected.sources.v3.file !== CURRENT_V3_OUT || expected.sources.v3.policyHash !== CURRENT_V3_POLICY_HASH) {
    return { ok: false, reason: 'signal v3 arm is not the current-snapshot comparator' }
  }
  if (expected.policy.exclusions.eligible !== expected.rows.length || expected.policy.exclusions.primaryTotal + expected.rows.length !== expected.summary.universe) {
    return { ok: false, reason: 'exclusion accounting does not conserve the universe' }
  }
  if (expected.sources.baseline.inputsMatchBaseline && expected.summary.signals !== 52) {
    return { ok: false, reason: 'baseline snapshot production count changed: ' + expected.summary.signals }
  }
  const committedText = readFileSync(resolve(root, SIGNAL_OUT), 'utf8')
  let committed
  try { committed = JSON.parse(committedText) } catch { return { ok: false, reason: 'committed signal artifact is not valid JSON' } }
  if (committed.state === SIGNAL_ARTIFACT_STATE.PAUSED) {
    const paused = verifyPausedSignalPolicy(committed, expected)
    if (!paused.ok) return paused
    return { ok: true, state: SIGNAL_ARTIFACT_STATE.PAUSED, summary: committed.summary }
  }
  if (committed.state !== SIGNAL_ARTIFACT_STATE.ACTIVE) return { ok: false, reason: 'committed signal artifact has an unknown state' }
  if (committedText !== signalArtifactText(expected)) return { ok: false, reason: 'committed signal artifact differs from deterministic rebuild' }
  return { ok: true, state: SIGNAL_ARTIFACT_STATE.ACTIVE, summary: expected.summary }
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]).endsWith('signal-policy.mjs')

function nextSignalMetadata (root, text) {
  const manifestPath = resolve(root, MANIFEST_PATH)
  const manifestText = readFileSync(manifestPath, 'utf8')
  const manifest = JSON.parse(manifestText)
  const entry = manifest.files?.find((file) => file.name === 'signals.json')
  if (!entry) throw new Error('manifest has no signals.json entry')
  const sha = sha256(text)
  const bytes = Buffer.byteLength(text)
  const manifestChanged = entry.bytes !== bytes || entry.sha256 !== sha
  if (manifestChanged) { entry.bytes = bytes; entry.sha256 = sha }
  const artifact = JSON.parse(readFileSync(resolve(root, 'public/data/intrinsic/' + manifest.policyVersion + '.json'), 'utf8'))
  const publishPath = resolve(root, PUBLISH_PATH)
  const publish = JSON.parse(readFileSync(publishPath, 'utf8'))
  let previous = null
  try {
    previous = JSON.parse(execFileSync('git', ['show', 'HEAD:' + PUBLISH_PATH], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  } catch { /* not a Git checkout: the current file is the best previous state */ }
  previous ??= publish
  // Same bytes as releaseDigest(artifact, manifest) in scripts/lib/publish-gate.mjs.
  const batch = sha256(JSON.stringify(artifact, null, 2) + '\n' + JSON.stringify(manifest, null, 2) + '\n')
  const previousBatch = (previous.batch === batch ? previous.previousBatch : previous.batch) ?? null
  const nextPublish = { ...publish, batch, previousBatch }
  return {
    manifestPath, manifestText: JSON.stringify(manifest, null, 2) + '\n', manifestChanged,
    publishPath, publishChanged: JSON.stringify(nextPublish) !== JSON.stringify(publish),
    nextPublishText: JSON.stringify(nextPublish, null, 2) + '\n',
  }
}

if (invokedDirectly) {
  const args = process.argv.slice(2)
  const root = process.cwd()
  const check = args.includes('--check')
  const outIndex = args.indexOf('--out')
  if (check) {
    const result = verifySignalPolicy(root)
    process.stdout.write(JSON.stringify(result) + '\n')
    if (!result.ok) process.exitCode = 1
  } else if (args.includes('--select')) {
    const state = args[args.indexOf('--select') + 1]
    const out = outIndex >= 0 ? args[outIndex + 1] : SIGNAL_OUT
    if (state !== SIGNAL_ARTIFACT_STATE.ACTIVE && state !== SIGNAL_ARTIFACT_STATE.PAUSED) throw new Error('--select expects active or paused')
    const target = resolve(root, out)
    const report = state === SIGNAL_ARTIFACT_STATE.PAUSED ? buildPausedSignalPolicy(root) : buildComparableSignalPolicy(root)
    const text = signalArtifactText(report)
    let before = null
    try { before = readFileSync(target, 'utf8') } catch { before = null }
    const metadata = target === resolve(root, SIGNAL_OUT) ? nextSignalMetadata(root, text) : null
    const write = (path, body) => {
      const temporary = path + '.' + process.pid + '.tmp'
      writeFileSync(temporary, body)
      renameSync(temporary, path)
    }
    if (before !== text) {
      write(target, text)
    }
    if (metadata?.manifestChanged) write(metadata.manifestPath, metadata.manifestText)
    if (metadata?.publishChanged) write(metadata.publishPath, metadata.nextPublishText)
    process.stdout.write(JSON.stringify({ out, state: report.state, changed: before !== text, metadataChanged: Boolean(metadata?.manifestChanged || metadata?.publishChanged), policy: report.policy.id, version: report.policy.version, summary: report.summary }) + '\n')
  } else {
    const legacy = args.includes('--legacy-v43')
    const rollback = args.includes('--rollback-v3')
    const policy = rollback ? 'v3' : legacy ? LEGACY_SIGNAL_POLICY_VERSION : SIGNAL_POLICY_VERSION
    const out = outIndex >= 0 ? args[outIndex + 1] : (rollback ? CORRECTED_ROLLBACK_SNAPSHOT : legacy ? 'scripts/research/v4-option3-v43-signals-2026-12-20.json' : SIGNAL_OUT)
    const report = policy === SIGNAL_POLICY_VERSION ? buildComparableSignalPolicy(root) : legacySignalPolicy(root, policy)
    writeFileSync(resolve(root, out), signalArtifactText(report))
    process.stdout.write(JSON.stringify({ out, policy: report.policy.id, version: report.policy.version, summary: report.summary }) + '\n')
  }
}
