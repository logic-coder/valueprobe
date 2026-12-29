#!/usr/bin/env node
// Provisional ALLY financial cash series from SEC first-filed facts. The capex
// is purchases of operating lease assets (vehicle fleet), a definition
// extension rather than generic property/equipment capex. Accepted after review.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const ALLY_EVIDENCE_PATH = 'scripts/research/v4-evidence/v4-residual-income-ally-sec-first-filed-cashfacts-2026-12-26.json'
export const ALLY_PROVISIONAL_PATH = 'docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json'
const V4_PATH = 'public/data/intrinsic/v4.json'
// The series was derived against the 2026-12-24 v4 artifact. Its source hashes
// are frozen evidence, not pointers to the current publication batch.
const FROZEN_V4_SHA256 = 'c41e9c7262e338cf7a69f5ceda9ae317dcde2ff8e22c345d934cf952ec58f967'
const LEDGER_PATH = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
const CASH_PER_SHARE_PATH = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')
const round4 = (value) => Math.round(value * 10000) / 10000

export function buildAllyCashProvisional () {
  const evidenceText = readText(ALLY_EVIDENCE_PATH)
  const evidence = JSON.parse(evidenceText)
  const v4 = readJson(V4_PATH)
  const ledger = readJson(LEDGER_PATH)
  const mainDerived = readJson(CASH_PER_SHARE_PATH)
  const ledgerRow = ledger.rows.find((row) => row.symbol === evidence.symbol)
  if (!ledgerRow?.candidateSignal) throw Error('ALLY is no longer a candidate signal')
  const units = v4.entries[evidence.symbol]?.inputs?.unitBasis
  if (!units || units.reportingCurrency !== 'USD' || units.perShareCurrency !== 'USD' || units.perShareToQuoteFx !== 1) throw Error('ALLY is not USD-to-USD per-share unit basis')
  const shares = evidence.entryShares.val
  const capexByYear = new Map(evidence.capex2017to2025.map((row) => [row.fiscalYear, { ...row, source: row.source ?? 'companyfacts' }]))
  capexByYear.set('2016', { fiscalYear: '2016', val: evidence.capex2016Text.val, filed: evidence.capex2016Text.filed, accn: evidence.capex2016Text.sourceAccession, source: 'original-10-K-investing-line', lineItem: evidence.capex2016Text.lineItem })
  const rows = evidence.ocf.map((ocf) => {
    const capex = capexByYear.get(ocf.fiscalYear)
    if (!capex) throw Error('Missing ALLY capex for ' + ocf.fiscalYear)
    const rawOcf = Number(ocf.val) / shares
    const rawCapex = Math.abs(Number(capex.val)) / shares
    return {
      date: ocf.fiscalYear + '-12',
      reportDate: ocf.end,
      operatingCashFlowPerShare: round4(rawOcf),
      capexPerShare: round4(rawCapex),
      freeCashFlowPerShare: round4(rawOcf - rawCapex),
      ocfFiling: { filed: ocf.filed, accn: ocf.accn, form: ocf.form },
      capexFiling: capex.filed ? { filed: capex.filed, accn: capex.accn ?? null, form: '10-K' } : null,
      capexSource: capex.source,
      capexLineItem: capex.lineItem ?? 'Purchases of operating lease assets (XBRL PaymentsToAcquireLeaseReceivables)',
    }
  })
  const protocolGradeCount = mainDerived.summary.candidateSignalsWithComplete2016to2025Cash
  const required = mainDerived.summary.requiredResolvedFor30SignalCohort
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-ally-cash-provisional-series',
    generatedAt: '2026-12-26',
    status: 'accepted-into-main-derived-evidence-after-protocol-amendment',
    countedInMainDerivedEvidence: true,
    acceptedAt: '2026-12-26T05:32:41.000Z',
    symbol: evidence.symbol,
    cik: evidence.cik,
    source: { evidence: ALLY_EVIDENCE_PATH, evidenceSha256: sha(evidenceText), v4: V4_PATH, v4Sha256: FROZEN_V4_SHA256, ledger: LEDGER_PATH, ledgerSha256: sha(readText(LEDGER_PATH)), mainDerived: CASH_PER_SHARE_PATH, mainDerivedSha256: sha(readText(CASH_PER_SHARE_PATH)) },
    entryShares: evidence.entryShares,
    method: 'For fiscal 2016-2025 use first-filed 10-K annual OCF from companyfacts. Capex 2019-2025 uses first-filed PaymentsToAcquireLeaseReceivables; FY2016/2017/2018 are from the original FY2016/FY2017/FY2018 10-K investing line Purchases of operating lease assets (FY2017 and FY2018 were re-cited after review; values unchanged). Divide USD totals by fixed latest pre-decision DEI shares; FCF=round4(rawOCF/share-rawCapex/share).',
    definitionWarning: 'ALLY capex here = cash purchases of operating lease assets (vehicle fleet), reported as Purchases of operating lease assets and XBRL-tagged PaymentsToAcquireLeaseReceivables. This is a post-hoc outcome-unseen financial-specific long-lived operating-asset capex extension for one issuer, not generic property/equipment capex. Accepted only by the 2026-12-26 protocol amendment2; not comparable to the base 21 series and has no outcome result.',
    filingCrossCheck: { statement: 'Consolidated Statement of Cash Flows, investing activities', line2016: 'Purchases of operating lease assets (3,274) for FY2016 in FY2016 10-K', line2025: 'Purchases of operating lease assets (4,275) / (3,460) / (2,759) for FY2025/2024/2023 in FY2025 10-K', fy2016: evidence.capex2016Text },
    rows,
    summary: { fiscalYearRows: rows.length, mainDerivedCountedSeries: protocolGradeCount, baseTwentyOneCount: mainDerived.summary.baseTwentyOneCount, acceptedDefinitionExtensionCount: mainDerived.summary.acceptedDefinitionExtensionCount, candidateSignals: mainDerived.summary.candidateSignals, requiredResolvedFor30SignalCohort: required, shortfallAfterAcceptance: mainDerived.summary.minimumMoreResolvedNeeded, outcomeResolved: 0 },
    limitations: [
      'Now included in the main derived per-share evidence under protocol amendment2 (2026-12-26T05:32:41.000Z); counted derived series 23; arithmetic requirement met; outcomeResolved=0 and gatePassed=false.',
      'Definition extension: operating lease assets (vehicle fleet) capex is not generic PP&E capex; accepted as a post-hoc outcome-unseen financial-specific capex mapping for this one issuer only, not comparable to the base 21 series.',
      'FY2016 capex is absent from companyfacts; recovered from original FY2016 10-K investing line (3,274m); FY2017/FY2018 capex citations were corrected to their original 10-K filings; values unchanged.',
      'No snapshot installation, ledger change, outcome read or score; thresholds/membership/discount unchanged; confirmatory=false.'
    ],
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildAllyCashProvisional()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(ALLY_PROVISIONAL_PATH) !== text) throw Error('ALLY provisional cash series is stale')
    console.log(JSON.stringify({ ok: true, summary: out.summary, last: out.rows.at(-1), first: out.rows[0] }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, ALLY_PROVISIONAL_PATH), text)
    console.log(JSON.stringify({ summary: out.summary, first: out.rows[0], last: out.rows.at(-1) }, null, 2))
  }
}
