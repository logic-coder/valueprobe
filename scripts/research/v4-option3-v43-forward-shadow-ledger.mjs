import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { baselineJson, baselineSha256 } from './baseline-archive.mjs'

export const FORWARD_REGISTRATION_ID = 'v4.3-forward-shadow-2026-12-15-v1'
export const FORWARD_LEDGER_PATH = 'scripts/research/v4-option3-v43-forward-shadow-ledger-2026-12-15.json'
export const FORWARD_PROTOCOL_PATH = 'scripts/research/v4-option3-v43-forward-shadow-protocol.json'
export const FORWARD_REGISTERED_AT = '2026-12-20T04:54:29.232Z'
const SOURCE = { signals: 'public/data/signals.json', rollback: 'scripts/research/v4-option3-v43-rollback-snapshot.json', shadow: 'scripts/research/v4-option3-v43-shadow-snapshot-2026-12-13.json', v3: 'public/data/intrinsic/v3.json', v4: 'public/data/intrinsic/v4.json', spec: 'scripts/research/v4-option3-v43-bothmargin10-candidate.json' }

// Historical registration reads the frozen baseline, never the live production files.
const sha256 = (root, rel) => baselineSha256(root, rel)
const readJson = (root, rel) => baselineJson(root, rel)

export function issuerKeyFor (symbol, crossListing = []) {
  for (const pair of crossListing) if (pair.a === symbol || pair.h === symbol) return 'ISSUER:' + pair.id
  return 'SYMBOL:' + symbol
}

export function buildForwardShadowLedger (root = process.cwd()) {
  const signals = readJson(root, SOURCE.signals)
  const rollback = readJson(root, SOURCE.rollback)
  const shadow = readJson(root, SOURCE.shadow)
  const v4 = readJson(root, SOURCE.v4)
  if (signals.policy.version !== 'v4.3-both-margin-10') throw new Error('active signals are not V4.3')
  if (signals.summary.signals !== 138 || rollback.summary.signals !== 220) throw new Error('unexpected snapshot counts')
  const candidate = new Map(signals.rows.map((row) => [row.symbol, row]))
  const shadowSymbols = new Set(shadow.rows.map((row) => row.symbol))
  if (candidate.size !== 138 || shadowSymbols.size !== 138) throw new Error('candidate ledger count mismatch')
  if (![...candidate.keys()].every((symbol) => shadowSymbols.has(symbol))) throw new Error('active signals differ from sealed shadow roster')
  if (!rollback.rows.some((row) => row.symbol === signals.rows[0].symbol)) throw new Error('rollback snapshot does not cover active signals')

  const rows = rollback.rows.map((base) => {
    const candidateRow = candidate.get(base.symbol) || null
    const v4e = v4.entries[base.symbol]
    if (!candidateRow && !(base.v3Value > base.price)) throw new Error('baseline row is not V3-positive: ' + base.symbol)
    if (candidateRow && !(candidateRow.v3Margin >= 0.1 && candidateRow.anchoredMargin >= 0.1)) throw new Error('candidate row fails both margins: ' + base.symbol)
    return {
      symbol: base.symbol, name: base.name, currency: base.currency, price: base.price,
      priceDate: v4e?.priceDate ?? null, asOf: v4e?.asOf ?? null,
      v3Value: base.v3Value, v3Margin: base.v3Margin,
      v4Value: base.v4Value, anchorValue: candidateRow ? candidateRow.anchorValue : null,
      anchorSource: candidateRow ? candidateRow.anchorSource : null,
      anchoredMargin: candidateRow ? candidateRow.anchoredMargin : null,
      pointEstimateAllowed: v4e?.inputs?.pointEstimateAllowed === true,
      comparability: v4e?.inputs?.comparability ?? null,
      discountRatePct: v4e?.inputs?.discountRate ?? null,
      baselineSignal: true,
      candidateSignal: Boolean(candidateRow),
      issuerKey: issuerKeyFor(base.symbol, v4.crossListing),
      outcomeStatus: 'awaiting-maturity',
    }
  })
  if (rows.length !== 220 || rows.filter((row) => row.candidateSignal).length !== 138) throw new Error('union ledger count mismatch')
  const candidateRows = rows.filter((row) => row.candidateSignal)
  const issuerKeys = new Set(rows.map((row) => row.issuerKey))
  const candidateIssuerKeys = new Set(candidateRows.map((row) => row.issuerKey))
  const linkedCandidateGroups = [...new Set(candidateRows.filter((r) => r.issuerKey.startsWith('ISSUER:')).map((r) => r.issuerKey))]
  const duplicateCandidateGroups = linkedCandidateGroups.filter((key) => candidateRows.filter((row) => row.issuerKey === key).length > 1)
  return {
    schemaVersion: 1,
    role: 'anchoredCoverageV4.3-forward-shadow-ledger',
    registrationId: FORWARD_REGISTRATION_ID,
    registeredAt: FORWARD_REGISTERED_AT,
    status: 'open-awaiting-outcomes',
    snapshotDate: signals.generatedAt,
    clockStart: '2026-12-15',
    policy: { id: signals.policy.id, version: signals.policy.version, thresholds: signals.policy.thresholds, rule: signals.policy.signalRule, fallbackAnchor: signals.policy.comparisonValue },
    baselinePolicy: { id: 'V3-positive', rule: 'v3.value > price; all are baseline signals' },
    sources: Object.fromEntries(Object.entries(SOURCE).map(([key, file]) => [key, { file, sha256: sha256(root, file) }])),
    summary: {
      universe: signals.summary.universe, valued: signals.summary.valued,
      baselineSignals: rows.length, baselineIssuerClusters: issuerKeys.size,
      candidateSignals: candidateRows.length, candidateIssuerClusters: candidateIssuerKeys.size,
      v3OnlySignals: rows.length - candidateRows.length,
      candidatePointEstimateAllowed: candidateRows.filter((row) => row.pointEstimateAllowed).length,
      linkedCandidateIssuerGroups: linkedCandidateGroups.length,
      duplicateCandidateIssuerGroups: duplicateCandidateGroups.length,
      awaitingOutcome: rows.length,
      resolvedOutcomes: 0,
    },
    linkage: { issuerKeyRule: 'v4.crossListing A/H pairs share ISSUER:<id>; otherwise SYMBOL:<symbol>. This prevents double-counting linked cross-listings if the bootstrap resamples by issuer cluster.', issuerKeyProvenance: 'v4.crossListing pairs only; not CIK-verified for all issuers', linkedCandidateIssuerGroups: linkedCandidateGroups, duplicateCandidateIssuerGroups: duplicateCandidateGroups },
    rows,
  }
}

export function verifyForwardShadowLedger (root = process.cwd()) {
  const expected = buildForwardShadowLedger(root)
  const committed = readFileSync(resolve(root, FORWARD_LEDGER_PATH), 'utf8')
  if (committed !== JSON.stringify(expected, null, 2) + '\n') return { ok: false, reason: 'forward-shadow ledger differs from deterministic rebuild' }
  return { ok: true, summary: expected.summary }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-option3-v43-forward-shadow-ledger.mjs')) {
  const result = buildForwardShadowLedger(process.cwd())
  if (process.argv.includes('--check')) {
    const checked = verifyForwardShadowLedger(process.cwd())
    process.stdout.write(JSON.stringify(checked) + '\n')
    if (!checked.ok) process.exitCode = 1
  } else {
    writeFileSync(resolve(process.cwd(), FORWARD_LEDGER_PATH), JSON.stringify(result, null, 2) + '\n')
    process.stdout.write(JSON.stringify(result.summary) + '\n')
  }
}