#!/usr/bin/env node
// Outcome-blind structural audit of the frozen 2026-12-28 bank residual-income
// validation design. It proves several design defects directly from the frozen
// ledger/protocol without reading any FY2027-FY2029 outcome, and writes a
// sidecar withdrawal record. It intentionally does not edit the frozen protocol
// or ledger; those stay byte-for-byte intact for audit.
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const DESIGN_AUDIT_PROTOCOL_PATH = 'scripts/research/v4-bank-residual-income-validation-protocol-2026-12-28.json'
export const DESIGN_AUDIT_LEDGER_PATH = 'scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json'
export const DESIGN_AUDIT_EVIDENCE_PATH = 'docs/evidence/v4-bank-driver-validation-design-audit-2026-12-28.json'
export const DESIGN_AUDIT_WITHDRAWAL_PATH = 'scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json'
export const DESIGN_AUDIT_DATE = '2026-12-28'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n'
const median = (values) => {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b)
  if (!sorted.length) return null
  const mid = Math.floor((sorted.length - 1) / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid] + sorted[mid + 1]) / 2
}
const round = (value, digits = 6) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null

export function buildDesignAudit () {
  const protocolText = readText(DESIGN_AUDIT_PROTOCOL_PATH)
  const ledgerText = readText(DESIGN_AUDIT_LEDGER_PATH)
  const protocol = JSON.parse(protocolText)
  const ledger = JSON.parse(ledgerText)
  if (protocol.registrationId !== ledger.registrationId) throw Error('Protocol and ledger registration differ')
  if (protocol.sample?.ledgerSha256 !== sha256(ledgerText)) throw Error('Frozen ledger hash does not match the protocol binding')
  const declaredBaselineYear = String(protocol.horizon?.baselineFiscalYear ?? '')
  const baselineYear = Number(declaredBaselineYear)
  if (!Number.isFinite(baselineYear)) throw Error('Protocol baseline fiscal year is missing')
  const modelCoveredRows = ledger.rows.filter((row) => row.modelCovered === true)
  const primaryIssuerRows = modelCoveredRows.filter((row) => row.primaryRow === true)
  const h1IdenticalRows = modelCoveredRows.filter((row) => JSON.stringify(row.modelPath?.cumulative?.['1']) === JSON.stringify(row.benchmarkPath?.cumulative?.['1']))
  const fadeYears = primaryIssuerRows.map((row) => Number(row.inputs?.residualFadeYears)).filter(Number.isFinite)
  const baseYears = primaryIssuerRows.map((row) => Number(String(row.inputs?.baseAsOf ?? '').slice(0, 4))).filter(Number.isFinite)
  const firstPathYears = primaryIssuerRows.map((row) => Number(row.modelPath?.years?.[0]?.fiscalYear)).filter(Number.isFinite)
  const firstYearBookEqualsInputBook = primaryIssuerRows.filter((row) => row.modelPath?.years?.[0] && row.modelPath.years[0].beginningBookPerShare === row.inputs?.tangibleBook).length
  const weightAtH3 = fadeYears.map((years) => years <= 1 ? 1 : 2 / (years - 1))
  const minFadeYears = fadeYears.length ? Math.min(...fadeYears) : null
  const maxFadeYears = fadeYears.length ? Math.max(...fadeYears) : null
  const maxWeightAtH3 = weightAtH3.length ? Math.max(...weightAtH3) : null
  const allH1Identical = modelCoveredRows.length > 0 && h1IdenticalRows.length === modelCoveredRows.length
  const baseYearMismatch = baseYears.filter((year) => year !== baselineYear - 1).length
  const firstPathYearMismatch = firstPathYears.filter((year) => year !== baselineYear).length
  const defects = [
    {
      id: 'H1_BENCHMARK_TAUTOLOGY',
      severity: 'blocking',
      summary: 'The 1-year model and the constant-driver benchmark are identical by construction.',
      proof: 'For n>1, the fade weight w_1=(t-1)/(n-1)=0, so ROE_1=ROE_0 and k_1=k_0; the H=1 cumulative path is exactly the benchmark in every model-covered row.',
      evidence: { modelCoveredListings: modelCoveredRows.length, h1IdenticalListings: h1IdenticalRows.length, allH1Identical },
    },
    {
      id: 'FADE_OUTSIDE_SHORT_SCORING_HORIZON',
      severity: 'blocking',
      summary: 'A 10-15 year fade is almost entirely outside a 1-3 year scoring window.',
      proof: 'At H=3 only t=2 and t=3 have non-zero fade weights: 1/(n-1) and 2/(n-1). For residualFadeYears in 10..15 this reaches at most 0.222 within the frozen 3-year primary horizon; the first year is not a fade test at all.',
      evidence: { issuerPaths: primaryIssuerRows.length, fadeYears: { min: minFadeYears, median: median(fadeYears), max: maxFadeYears }, maxFadeWeightAtH3: round(maxWeightAtH3, 6), weightAtH1: 0, weightAtH2Max: round(fadeYears.length ? Math.max(...fadeYears.map((n) => n <= 1 ? 1 : 1 / (n - 1))) : null, 6) },
    },
    {
      id: 'MODEL_YEAR_BASELINE_MISALIGNMENT',
      severity: 'blocking',
      summary: 'The model path starts at the 2025 book and labels its first year FY2027, while outcomes use FY2026 TCE as the beginning baseline.',
      proof: 'The residualIncomeValue loop applies year t=1 immediately after B0=inputs.tangibleBook (baseAsOf 2025-12-31 for the frozen rows). The frozen protocol labels model t=1 as FY2027 and uses reported FY2026 TCE as the outcome denominator. The model therefore skips the FY2026 growth year and compares a 2025-based path with a 2026-based actual horizon.',
      evidence: { declaredBaselineFiscalYear: declaredBaselineYear, baseYearDistribution: Object.fromEntries([...new Set(baseYears)].sort().map((year) => [String(year), baseYears.filter((value) => value === year).length])), firstPathYearDistribution: Object.fromEntries([...new Set(firstPathYears)].sort().map((year) => [String(year), firstPathYears.filter((value) => value === year).length])), rowsWithBaseYearNotBaselineMinusOne: baseYearMismatch, rowsWithFirstPathYearNotBaseline: firstPathYearMismatch, issuerRowsWhoseFirstBeginningBookEqualsInputBook: firstYearBookEqualsInputBook, issuerPaths: primaryIssuerRows.length },
    },
    {
      id: 'CALENDAR_WAIT_AS_WORK',
      severity: 'strategic',
      summary: 'The design made future calendar availability the dependency instead of choosing a question that can be tested on independent evidence now.',
      rationale: 'This is a strategic low-decision-value finding, not a fourth mathematical proof. The earliest read is 2028-05-01 and the 3-year primary result is 2030-05-01; even a favorable result is explicitly only a post-hoc exploratory driver diagnostic with no public-claim upgrade, and the structural checks above already show the short window is insensitive to the fade it proposes to test.',
      evidence: { earliestRead: protocol.horizon?.readDates?.['1'] ?? null, primaryRead: protocol.horizon?.readDates?.['3'] ?? null, primaryHorizonYears: protocol.horizon?.primaryHorizonYears ?? null, publicClaimEffect: protocol.publicClaimEffect ?? null, minimumPairedIssuers: protocol.coverage?.minimumPairedIssuers ?? null, outcomeRead: false },
    },
  ]
  return {
    schemaVersion: 1,
    role: 'v4-bank-driver-validation-design-audit',
    auditDate: DESIGN_AUDIT_DATE,
    registrationId: protocol.registrationId,
    outcomeRead: false,
    outcomesRead: 0,
    confirmationClaim: false,
    decision: 'withdraw-before-outcome-read',
    protocol: {
      file: DESIGN_AUDIT_PROTOCOL_PATH,
      sha256: sha256(protocolText),
      status: protocol.status,
      registeredAt: protocol.registeredAt,
    },
    ledger: {
      file: DESIGN_AUDIT_LEDGER_PATH,
      sha256: sha256(ledgerText),
      listingRows: ledger.sample?.listingRows,
      issuerClusters: ledger.sample?.issuerClusters,
      modelCoveredListings: modelCoveredRows.length,
      modelCoveredIssuers: primaryIssuerRows.length,
      horizonBaselineFiscalYear: declaredBaselineYear,
      firstPathFiscalYear: firstPathYears[0] ?? null,
    },
    defects,
    recommendation: 'Three blocking design defects and one strategic low-decision-value finding support withdrawing this registration before any outcome read. Do not read or score it. Retain the files unchanged as an audit record and, if this research question is pursued again, create a new registration with model-aligned fiscal years, a fade-sensitive horizon or fade redesign, and a power justification before looking at outcomes.',
  }
}

export function buildWithdrawal (audit, auditText) {
  return {
    schemaVersion: 1,
    role: 'v4-bank-residual-income-validation-withdrawal',
    registrationId: audit.registrationId,
    withdrawnAt: DESIGN_AUDIT_DATE,
    status: 'withdrawn-before-outcome-read-due-to-design-defects',
    outcomeRead: false,
    outcomesRead: 0,
    frozenProtocolUnchanged: true,
    reason: 'Three design defects were established directly from the frozen protocol and ledger without reading any FY2027-FY2029 outcome: H1 model/benchmark identity, fade outside the 1-3 year window, and model-year/baseline misalignment. A fourth strategic finding is the calendar-wait dependency for a low-decision-value side test.',
    doNotReadOrScore: true,
    defectIds: audit.defects.map((defect) => defect.id),
    designAudit: { file: DESIGN_AUDIT_EVIDENCE_PATH, sha256: sha256(auditText) },
    protocol: audit.protocol,
    ledger: audit.ledger,
    replacementRegistration: null,
    note: 'This sidecar withdraws the registration for evidence use. It does not edit, delete, rehash or rebind the frozen protocol or ledger. No outcome value from the registered window has been read, fetched or scored.',
  }
}

function writeJson (path, value) {
  const target = resolve(ROOT, path)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, jsonText(value))
  renameSync(temporary, target)
}

export function writeDesignAudit () {
  const audit = buildDesignAudit()
  const auditText = jsonText(audit)
  writeJson(DESIGN_AUDIT_EVIDENCE_PATH, audit)
  const withdrawal = buildWithdrawal(audit, auditText)
  writeJson(DESIGN_AUDIT_WITHDRAWAL_PATH, withdrawal)
  return { audit, withdrawal }
}

export function checkDesignAudit () {
  const issues = []
  const audit = buildDesignAudit()
  const auditText = jsonText(audit)
  const withdrawal = buildWithdrawal(audit, auditText)
  let actualAuditText = null
  let actualWithdrawalText = null
  try { actualAuditText = readText(DESIGN_AUDIT_EVIDENCE_PATH) } catch { issues.push('design audit evidence is missing') }
  try { actualWithdrawalText = readText(DESIGN_AUDIT_WITHDRAWAL_PATH) } catch { issues.push('withdrawal record is missing') }
  if (actualAuditText !== null && actualAuditText !== auditText) issues.push('design audit differs from deterministic rebuild')
  if (actualWithdrawalText !== null && actualWithdrawalText !== jsonText(withdrawal)) issues.push('withdrawal record differs from deterministic rebuild')
  if (sha256(readText(DESIGN_AUDIT_PROTOCOL_PATH)) !== audit.protocol.sha256) issues.push('frozen protocol hash changed')
  if (sha256(readText(DESIGN_AUDIT_LEDGER_PATH)) !== audit.ledger.sha256) issues.push('frozen ledger hash changed')
  if (audit.outcomeRead !== false || audit.outcomesRead !== 0) issues.push('design audit is not outcome-blind')
  return { ok: issues.length === 0, issues, audit, withdrawal }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-driver-validation-design-audit.mjs')) {
  try {
    if (process.argv.includes('--write')) {
      const result = writeDesignAudit()
      process.stdout.write(JSON.stringify({ written: true, audit: DESIGN_AUDIT_EVIDENCE_PATH, withdrawal: DESIGN_AUDIT_WITHDRAWAL_PATH, decision: result.audit.decision, defects: result.audit.defects.map((defect) => defect.id), ledger: result.audit.ledger }, null, 2) + '\n')
    } else if (process.argv.includes('--check')) {
      const result = checkDesignAudit()
      process.stdout.write(JSON.stringify({ ok: result.ok, issues: result.issues, decision: result.audit.decision, defects: result.audit.defects.map((defect) => defect.id), ledger: result.audit.ledger }, null, 2) + '\n')
      if (!result.ok) process.exitCode = 1
    } else {
      process.stderr.write('Usage: v4-bank-driver-validation-design-audit.mjs [--write|--check]\n')
      process.exitCode = 1
    }
  } catch (error) {
    process.stderr.write(error.message + '\n')
    process.exitCode = 1
  }
}
