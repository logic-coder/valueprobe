import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FORWARD_LEDGER_PATH, FORWARD_PROTOCOL_PATH } from './v4-option3-v43-forward-shadow-ledger.mjs'
import { baselineJson, baselineSha256 } from './baseline-archive.mjs'

export const FORWARD_STATUS_AS_OF = '2026-12-20'
export const FORWARD_STATUS_PATH = 'scripts/research/v4-option3-v43-forward-shadow-status-2026-12-20.json'

// The registered status stays pinned to the frozen baseline publish and ledger.
const readJson = (root, path) => baselineJson(root, path)
const sha256 = (root, path) => baselineSha256(root, path)

export function buildForwardShadowStatus (root = process.cwd(), asOf = FORWARD_STATUS_AS_OF) {
  const ledger = readJson(root, FORWARD_LEDGER_PATH)
  const protocol = readJson(root, FORWARD_PROTOCOL_PATH)
  const publish = readJson(root, 'public/data/publish.json')
  const latestPeriod = publish.latestPeriod ?? null
  const afterEntry = latestPeriod !== null && latestPeriod >= ledger.clockStart
  const resolved = ledger.rows.filter((row) => row.outcomeStatus === 'resolved').length
  const awaiting = ledger.rows.filter((row) => row.outcomeStatus === 'awaiting-maturity').length
  return {
    schemaVersion: 1,
    role: 'anchoredCoverageV4.3-forward-shadow-status',
    asOf,
    registrationId: ledger.registrationId,
    status: afterEntry ? 'outcome-data-review-needed' : 'awaiting-outcomes',
    ledger: { file: FORWARD_LEDGER_PATH, registeredAt: ledger.registeredAt, rows: ledger.rows.length, resolvedOutcomes: resolved, awaitingOutcomes: awaiting },
    protocol: { file: FORWARD_PROTOCOL_PATH, sha256: sha256(root, FORWARD_PROTOCOL_PATH), ledgerSha256Matches: protocol.ledger.sha256 === sha256(root, FORWARD_LEDGER_PATH) },
    outcomeInputs: { publishLatestPeriod: latestPeriod, entryAt: ledger.clockStart, sourceDataOlderThanEntryAt: !afterEntry },
    maturity: { tenthAnniversary: '2036-12-15', formalReadEarliest: 'after 2036-12-15 and after ten consecutive post-entry fiscal years', interimCheckpoints: ['2027-12-15','2029-12-15','2031-12-15'], interimRule: 'descriptive only; no early decision' },
    gatesKnownNow: protocol.preReadGateInputs,
    gatesPendingOutcomes: ['minimumResolvedSignals','maximumUnresolvedShare','economicMargin','maximumMissedOpportunityRegression','maximumSubgroupOverturnRegression','minimumSectorSignals','minimumPaired'],
    nextAction: 'Wait for first post-entry annual facts; keep the registered 220-signal ledger unchanged. No interim value is a confirmation or a decision.',
  }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-option3-v43-forward-shadow-status.mjs')) {
  const status = buildForwardShadowStatus(process.cwd())
  if (process.argv.includes('--check')) {
    const committed = readFileSync(resolve(process.cwd(), FORWARD_STATUS_PATH), 'utf8')
    const ok = committed === JSON.stringify(status, null, 2) + '\n'
    process.stdout.write(JSON.stringify({ ok, status: status.status, ...status.ledger }) + '\n')
    if (!ok) process.exitCode = 1
  } else {
    writeFileSync(resolve(process.cwd(), FORWARD_STATUS_PATH), JSON.stringify(status, null, 2) + '\n')
    process.stdout.write(JSON.stringify({ status: status.status, ...status.ledger }) + '\n')
  }
}
