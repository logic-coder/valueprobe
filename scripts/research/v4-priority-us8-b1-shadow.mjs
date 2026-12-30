// Candidate B1 shadow for the eight US priority names. It uses original 10-K
// business evidence plus existing INDUSTRY_EVIDENCE model classifications; it
// never writes the public artifact or changes the current v4 policy.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { SHADOW_BATCH, SHADOW_POLICY_HASH } from './v4-b1-b2-shadow.mjs'
import { resolveIssuerRoute } from '../../src/lib/issuerRouteResolution.js'

export const US8_B1_SHADOW_OUT = 'docs/evidence/v4-priority-us8-b1-shadow-2026-12-30.json'
export const US8_B1_EVIDENCE = 'scripts/research/v4-evidence/priority-us8-issuer-route-evidence-2026-12-30.json'
const B2_MACHINE_LEDGER = 'docs/evidence/v4-priority-us8-b2-shadow-2026-12-30.json'
const SCAN = 'docs/evidence/v4-semantic-risk-scan-1119-2026-12-30.json'
const AS_OF = '2026-12-30'
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')

export { SHADOW_BATCH, SHADOW_POLICY_HASH }

export function buildUs8B1Shadow () {
  const evidence = readJson(US8_B1_EVIDENCE)
  const scan = readJson(SCAN)
  const b2Machine = readJson(B2_MACHINE_LEDGER)
  const entries = evidence.records.map((record) => {
    const row = scan.rows.find((item) => item.symbol === record.symbol)
    const identity = {
      currentCik: row.sec.cik, snapshotCik: row.sec.snapshotIssuerCik,
      currentTicker: record.symbol.split(':')[1], currentName: row.sec.secName, snapshotName: row.name,
    }
    const resolved = resolveIssuerRoute({
      symbol: record.symbol, identity, decisionDate: AS_OF,
      screening: { sic: row.sec.sic, sicDescription: row.sec.sicDescription },
      records: [record],
    })
    return {
      symbol: record.symbol, issuer: record.issuer, cik: record.cik, ticker: record.ticker, usedForPublication: false,
      screening: resolved.screening, priorIndustryEvidence: record.priorIndustryEvidence,
      business: record.business, model: record.model, filingSelectionNote: record.filingSelectionNote,
      decision: resolved.decision, resolved: resolved.resolved, route: resolved.route,
      financial: resolved.financial, modelApplicability: resolved.modelApplicability, reasons: resolved.reasons,
      identity: resolved.identity,
      evidence: { recordId: resolved.evidence?.recordId ?? null, at: resolved.evidence?.at ?? null, tier: resolved.evidence?.tier ?? null, sources: resolved.evidence?.sources ?? [] },
      conflicts: resolved.conflicts,
    }
  })
  const counts = {
    records: entries.length,
    verifiedRoutes: entries.filter((entry) => entry.decision === 'verified-route').length,
    pendingModels: entries.filter((entry) => entry.decision === 'pending-model').length,
    unresolved: entries.filter((entry) => !['verified-route', 'pending-model'].includes(entry.decision)).length,
  }
  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-priority-us8-b1-shadow',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only',
    candidateOnly: true,
    writesPublicArtifact: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    publicValuesChanged: false,
    counts,
    relatedB2MachinePass: { file: B2_MACHINE_LEDGER, sha256: sha256(B2_MACHINE_LEDGER), counts: b2Machine.counts },
    notes: [
      'B1 candidate records for the eight US priority residual-income names use original 10-K business excerpts and the existing INDUSTRY_EVIDENCE model classifications.',
      'All eight are candidate verified-route / residual-income in this pass. This does not activate publication and does not resolve any B2 data gap.',
      'ARCC has no SIC in SEC submissions; its BDC status is taken from the original 10-K. JXN and LNC retain the existing life-insurance book-quality caution.',
      'Public artifact, policy hash, withholding rules and signal state are unchanged.',
    ],
    entries,
    sources: [
      { file: US8_B1_EVIDENCE, sha256: sha256(US8_B1_EVIDENCE) },
      { file: SCAN, sha256: sha256(SCAN) },
      { file: B2_MACHINE_LEDGER, sha256: sha256(B2_MACHINE_LEDGER) },
      { file: 'src/config/industry.js', sha256: sha256('src/config/industry.js') },
    ],
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-priority-us8-b1-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildUs8B1Shadow(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(US8_B1_SHADOW_OUT, 'utf8')
    if (existing !== output) {
      console.error('US8 B1 shadow ledger is out of date: ' + US8_B1_SHADOW_OUT)
      process.exit(1)
    }
    console.log('US8 B1 shadow ledger matches ' + US8_B1_SHADOW_OUT)
  } else {
    fs.writeFileSync(US8_B1_SHADOW_OUT, output)
    console.log('wrote ' + US8_B1_SHADOW_OUT)
  }
}
