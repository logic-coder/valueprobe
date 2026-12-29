#!/usr/bin/env node
// Derive candidate outcome cash per share from fetched statement amounts,
// the frozen entry share count and the frozen per-share->quote FX.
// This is a read-only derived candidate dataset; it does not write snapshots,
// ledger rows, policy, or outcomes.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CASH_SOURCE_EVIDENCE_PATH, CASH_SOURCE_COVERAGE_PATH } from './v4-residual-income-cash-source-coverage.mjs'
import { buildShareCapitalCoverage, SHARE_CAPITAL_COVERAGE_PATH } from './v4-residual-income-share-capital-coverage.mjs'
import { buildAllyCashProvisional, ALLY_EVIDENCE_PATH, ALLY_PROVISIONAL_PATH } from './v4-residual-income-ally-cash-provisional.mjs'
import { buildNlyCashProvisional, NLY_EVIDENCE_PATH, NLY_PROVISIONAL_PATH } from './v4-residual-income-nly-cash-provisional.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const CASH_PER_SHARE_PATH = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const V4_PATH = 'public/data/intrinsic/v4.json'
// Derived per-share series are frozen to the 2026-12-24 v4 artifact, not to the
// current publication batch that later quote refreshes install.
const FROZEN_V4_SHA256 = 'c41e9c7262e338cf7a69f5ceda9ae317dcde2ff8e22c345d934cf952ec58f967'
const LEDGER_PATH = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
const PROTOCOL_PATH = 'scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')
const round4 = (value) => Math.round(value * 10000) / 10000

function byYear (raw) {
  const out = new Map()
  if (raw.kind === 'a-share') {
    for (const record of raw.records) {
      const year = String(record.REPORT_DATE ?? '').slice(0, 4)
      if (record.NETCASH_OPERATE != null && record.CONSTRUCT_LONG_ASSET != null) out.set(year, { ocf: record.NETCASH_OPERATE, capex: record.CONSTRUCT_LONG_ASSET, reportDate: String(record.REPORT_DATE).slice(0, 10) })
    }
  } else if (raw.kind === 'hk') {
    const temp = new Map()
    for (const record of raw.records) {
      const year = String(record.REPORT_DATE ?? '').slice(0, 4)
      if (!temp.has(year)) temp.set(year, { reportDate: String(record.REPORT_DATE).slice(0, 10) })
      temp.get(year)[record.STD_ITEM_NAME] = record.AMOUNT
    }
    for (const [year, record] of temp) {
      if (record['经营业务现金净额'] != null && record['购建固定资产'] != null) out.set(year, { ocf: record['经营业务现金净额'], capex: record['购建固定资产'], reportDate: record.reportDate })
    }
  }
  return out
}

const isMainland = (symbol) => symbol.startsWith('SHSE:') || symbol.startsWith('SZSE:')
const isUs = (symbol) => symbol.startsWith('NASDAQ:') || symbol.startsWith('NYSE:')

// Same legal-issuer A-share filing is the cash source for every non-US candidate:
// - 13 A-share candidates use their own statement
// - all 8 HK candidates use the same-issuer A-share listing via v4.crossListing issuerKey
// HK-reported 购建固定资产 is kept only as a validation comparison because it
// diverges for two pairs and is missing years for two pairs.
export function buildCashPerShare () {
  const shareCoverage = buildShareCapitalCoverage()
  const ledger = readJson(LEDGER_PATH)
  const protocol = readJson(PROTOCOL_PATH)
  const ledgerBySymbol = new Map(ledger.rows.map((row) => [row.symbol, row]))
  const v4 = readJson(V4_PATH)
  const rawEvidence = readJson(CASH_SOURCE_EVIDENCE_PATH)
  const aPeerByIssuer = new Map(ledger.rows.filter((row) => row.candidateSignal && isMainland(row.symbol)).map((row) => [row.issuerKey, row.symbol]))
  const sourceSymbolFor = (symbol) => isMainland(symbol) ? symbol : aPeerByIssuer.get(ledgerBySymbol.get(symbol)?.issuerKey) ?? null
  const nonUsCandidates = ledger.rows.filter((row) => row.candidateSignal && !isUs(row.symbol)).map((row) => row.symbol)
  const completeSignals = nonUsCandidates.filter((symbol) => {
    const sourceSymbol = sourceSymbolFor(symbol)
    if (!sourceSymbol || rawEvidence.rows[sourceSymbol]?.kind !== 'a-share') return false
    const map = byYear(rawEvidence.rows[sourceSymbol])
    return Array.from({ length: 10 }, (_, index) => String(2016 + index)).every((year) => map.has(year))
  })
  const shareBySymbol = new Map(shareCoverage.details.map((row) => [row.symbol, row]))
  const records = []
  const symbols = []
  for (const symbol of completeSignals) {
    const ledgerRow = ledgerBySymbol.get(symbol)
    const share = shareBySymbol.get(symbol)
    if (!share || !(share.shareCapital > 0)) throw Error('Missing share capital for ' + symbol)
    const units = v4.entries[symbol]?.inputs?.unitBasis
    if (!units || !(units.perShareToQuoteFx > 0)) throw Error('Missing per-share-to-quote FX for ' + symbol)
    const fx = Number(units.perShareToQuoteFx)
    if (!units.reportingCurrency || units.reportingCurrency !== 'CNY') throw Error('This derived dataset expects CNY statement amounts for ' + symbol)
    const cashSourceSymbol = sourceSymbolFor(symbol)
    const raw = rawEvidence.rows[cashSourceSymbol]
    if (raw?.kind !== 'a-share') throw Error('Expected a same-issuer A-share statement for ' + symbol)
    const map = byYear(raw)
    const entryRows = []
    for (let year = 2016; year <= 2025; year++) {
      const source = map.get(String(year))
      if (!source) throw Error('Incomplete source for ' + symbol + ' in ' + year)
      const rawOcfPerShare = Number(source.ocf) / share.shareCapital * fx
      const rawCapexPerShare = Math.abs(Number(source.capex)) / share.shareCapital * fx
      const ocfPerShare = round4(rawOcfPerShare)
      const capexPerShare = round4(rawCapexPerShare)
      entryRows.push({ date: String(year) + '-' + source.reportDate.slice(5, 7), reportDate: source.reportDate, operatingCashFlowPerShare: ocfPerShare, capexPerShare, freeCashFlowPerShare: round4(rawOcfPerShare - rawCapexPerShare) })
    }
    symbols.push(symbol)
    records.push({
      symbol,
      issuerKey: ledgerRow?.issuerKey ?? null,
      cashSourceSymbol,
      cashSourceMapping: symbol === cashSourceSymbol ? 'same-A-share-statement' : 'same-issuer-A/H-crossListing-peer-A-share-statement',
      shareCapitalSourceSymbol: share.shareCapitalSourceSymbol,
      shareCapital: share.shareCapital,
      shareCapitalReportDate: share.reportDate,
      shareCapitalNoticeDate: share.noticeDate,
      reportingCurrency: units.reportingCurrency,
      perShareCurrency: units.perShareCurrency,
      perShareToQuoteFx: fx,
      candidateSignal: true,
      rows: entryRows,
      source: {
        cashEvidence: CASH_SOURCE_EVIDENCE_PATH,
        cashStatementSymbol: cashSourceSymbol,
        researcherNote: 'All HK candidate derived values use the same-issuer A-share consolidated statement; H-share-reported 购建固定资产 is comparison-only and is not mixed into the series.',
      },
    })
  }
  const allyData = buildAllyCashProvisional()
  const allyLedgerRow = ledgerBySymbol.get('NYSE:ALLY')
  const allyRecord = {
    symbol: 'NYSE:ALLY',
    issuerKey: allyLedgerRow?.issuerKey ?? null,
    cashSourceSymbol: 'NYSE:ALLY',
    cashSourceMapping: 'SEC-first-filed-companyfacts-ally-operating-lease-extension',
    shareCapital: allyData.entryShares.val,
    shareCapitalSourceSymbol: 'NYSE:ALLY',
    shareCapitalReportDate: allyData.entryShares.end,
    shareCapitalNoticeDate: allyData.entryShares.filed,
    reportingCurrency: 'USD',
    perShareCurrency: 'USD',
    perShareToQuoteFx: 1,
    candidateSignal: true,
    rows: allyData.rows,
    definitionExtension: {
      version: 'v4-residual-income-financial-capex-v2-ally-one-issuer',
      status: 'accepted-after-independent-review-and-protocol-amendment',
      capexDefinition: 'cash purchases of operating lease assets (vehicle fleet); filing line Purchases of operating lease assets / us-gaap:PaymentsToAcquireLeaseReceivables',
      notGenericPropertyPlantEquipment: true,
      protocolAmendedAt: '2026-12-26T05:32:41.000Z',
    },
    source: { evidence: ALLY_EVIDENCE_PATH, provisional: ALLY_PROVISIONAL_PATH },
  }
  records.push(allyRecord)
  symbols.push('NYSE:ALLY')
  const nlyData = buildNlyCashProvisional()
  const nlyLedgerRow = ledgerBySymbol.get('NYSE:NLY')
  const nlyRecord = {
    symbol: 'NYSE:NLY',
    issuerKey: nlyLedgerRow?.issuerKey ?? null,
    cashSourceSymbol: 'NYSE:NLY',
    cashSourceMapping: 'SEC-first-filed-nly-direct-MSR-cash-extension',
    shareCapital: nlyData.entryShares.val,
    shareCapitalSourceSymbol: 'NYSE:NLY',
    shareCapitalReportDate: nlyData.entryShares.end,
    shareCapitalNoticeDate: nlyData.entryShares.filed,
    reportingCurrency: 'USD',
    perShareCurrency: 'USD',
    perShareToQuoteFx: 1,
    candidateSignal: true,
    rows: nlyData.rows,
    ocfRestatementWarning: nlyData.ocfRestatementWarning,
    scopeNotes: nlyData.scopeNotes,
    definitionExtension: {
      version: 'v4-residual-income-financial-capex-v3-ally-nly-one-issuer-extensions',
      status: 'accepted-after-independent-review-and-protocol-amendment3',
      capexDefinition: 'gross cash purchases of direct mortgage servicing rights (MSR); investing line Payments on purchases of MSR / us-gaap:PaymentsToAcquireMortgageServicingRightsMSR',
      notGenericPropertyPlantEquipment: true,
      protocolAmendedAt: '2026-12-28T01:34:17.000Z',
    },
    source: { evidence: NLY_EVIDENCE_PATH, provisional: NLY_PROVISIONAL_PATH },
  }
  records.push(nlyRecord)
  symbols.push('NYSE:NLY')
  const countedSymbols = symbols
  const hkRawComparisons = []
  for (const hk of records.filter((record) => record.perShareToQuoteFx !== 1 && record.definitionExtension === undefined)) {
    const peer = records.find((record) => record.symbol !== hk.symbol && record.issuerKey === hk.issuerKey && record.perShareToQuoteFx === 1)
    if (!peer) continue
    const hMap = byYear(rawEvidence.rows[hk.symbol])
    const aMap = byYear(rawEvidence.rows[peer.symbol])
    const ratios = []
    const missingYears = []
    for (let year = 2016; year <= 2025; year++) {
      const h = hMap.get(String(year))
      const a = aMap.get(String(year))
      if (!h) { missingYears.push(String(year)); continue }
      ratios.push({ year: String(year), hkReportedCapexCny: Math.abs(Number(h.capex)), aCapexCny: Math.abs(Number(a.capex)), hkOverA: Math.round((Math.abs(Number(h.capex)) / Math.abs(Number(a.capex))) * 1000) / 1000 })
    }
    if (!ratios.length) continue
    const minRatio = Math.min(...ratios.map((row) => row.hkOverA))
    const maxRatio = Math.max(...ratios.map((row) => row.hkOverA))
    const differs = ratios.some((row) => row.hkReportedCapexCny !== row.aCapexCny)
    hkRawComparisons.push({ hk: hk.symbol, a: peer.symbol, overlapYears: ratios.length, missingHYears: missingYears, minRatio, maxRatio, differs, ratios })
  }
  const capexComparabilityWarnings = hkRawComparisons.filter((row) => row.differs).map((row) => ({ ...row, field: 'capex', status: 'raw-HK-reported-definition-diverges-from-A; derived-series-uses-A-statement-for-both-legs' }))
  const candidateSignals = ledger.summary.candidateSignals
  const minimumResolvedSignalsGate = Number(protocol.gates.minimumResolvedSignals)
  const maximumUnresolvedShareGate = Number(protocol.gates.maximumUnresolvedShare)
  const requiredResolvedFor30SignalCohort = Math.max(minimumResolvedSignalsGate, Math.ceil(candidateSignals * (1 - maximumUnresolvedShareGate)))
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-cash-per-share-derived-candidate',
    generatedAt: '2026-12-26',
    status: 'derived-candidate-not-written-to-snapshot',
    windows: { sourceDepthAudit: '2016-2025', outcomeWindow: 'not-an-outcome-window' },
    source: {
      hkReportedCashSourceCoverage: CASH_SOURCE_COVERAGE_PATH,
      hkReportedCashSourceCoverageSha256: sha(readText(CASH_SOURCE_COVERAGE_PATH)),
      shareCapitalCoverage: SHARE_CAPITAL_COVERAGE_PATH,
      shareCapitalCoverageSha256: sha(readText(SHARE_CAPITAL_COVERAGE_PATH)),
      v4: V4_PATH,
      v4Sha256: FROZEN_V4_SHA256,
      candidateLedger: LEDGER_PATH,
      candidateLedgerSha256: sha(readText(LEDGER_PATH)),
      candidateProtocol: PROTOCOL_PATH,
      candidateProtocolSha256: sha(readText(PROTOCOL_PATH)),
      allyEvidence: ALLY_EVIDENCE_PATH,
      allyEvidenceSha256: sha(readText(ALLY_EVIDENCE_PATH)),
      nlyEvidence: NLY_EVIDENCE_PATH,
      nlyEvidenceSha256: sha(readText(NLY_EVIDENCE_PATH)),
    },
    sourceChoice: 'All 21 non-US candidate signals use a same-issuer A-share consolidated cash-flow statement: 13 A-share candidates directly, plus all 8 HK candidates via the frozen v4.crossListing issuerKey. This is consistent with share capital, which also comes from the same A-share issuer statements. HK-reported 购建固定资产 is validation-only and never mixed into derived HK series.',
    definitionExtension: { version: 'v4-residual-income-financial-capex-v3-ally-nly-one-issuer-extensions', protocolAmendedAt: '2026-12-28T01:34:17.000Z', included: ['NYSE:ALLY', 'NYSE:NLY'], baseCounted: 21, countedAfterExtension: countedSymbols.length, requiredResolvedFor30SignalCohort, shortfall: Math.max(0, requiredResolvedFor30SignalCohort - countedSymbols.length), gatePassed: false, outcomeResolved: 0, note: 'Post-hoc outcome-unseen one-issuer financial-specific definition extensions: ALLY operating-lease vehicle capex; NLY direct MSR cash purchases; not generic PP&E; base21 unchanged; WAL net-of-proceeds excluded from primary count.' },
    formula: 'rawOcfPerShare = NETCASH_OPERATE / shareCapital * perShareToQuoteFx; rawCapexPerShare = abs(CONSTRUCT_LONG_ASSET) / shareCapital * perShareToQuoteFx; operatingCashFlowPerShare=round4(rawOcfPerShare); capexPerShare=round4(rawCapexPerShare); freeCashFlowPerShare=round4(rawOcfPerShare - rawCapexPerShare) using the unrounded numerator. Do not recompute FCF by subtracting the displayed rounded components (0.0001 can differ in some rows). Share capital is fixed at latest-pit decision-date A-share balance-sheet SHARE_CAPITAL. All non-US cash series use the same-issuer A-share statement.',
    caveats: [
      'Raw provider-normalized statements, not yet verified against the original as-filed annual reports, restatements or corporate-action share lineage.',
      'Per-share values use current fixed entry share count, not historical weighted shares; that matches the pre-registered annualCash definition, not a claim of historical per-share restatement.',
      'Treasury shares are null/absent and were not deducted; preferred shares are excluded from SHARE_CAPITAL.',
      'HK issuer share counts and cash statement values are mapped from the dual-listed A-share peer and need filing-level cross-check.',
      'Raw HK-reported 购建固定资产 differs from A-share CONSTRUCT_LONG_ASSET for HKSE:01398/SHSE:601398 (ratio 1.064-2.153) and HKSE:03328/SHSE:601328 (0.887-0.978) and is missing years for HKSE:02318/02628. Therefore the derived series does NOT use HK-reported capex at all: all eight HK candidate series use the same-issuer A-share statement for both OCF and capex; raw HK comparisons remain in hkRawComparisons/capexComparabilityWarnings.',
      'The 22nd series NYSE:ALLY is included only under the 2026-12-26 protocol amendment2: its capex is cash purchases of operating lease assets (vehicle fleet), not generic PP&E; it is a post-hoc, outcome-unseen one-issuer definition extension. WAL net-of-proceeds productive assets is rejected from primary count and retained as sensitivity only.',
      'The 23rd series NYSE:NLY is included under protocol amendment3 (2026-12-28): capex is gross cash Payments on purchases of direct MSR (us-gaap:PaymentsToAcquireMortgageServicingRightsMSR); not generic PP&E; excludes interests-in-MSR, noncash transfers, sales and business-combination MSRs. First-filed 2016/2017 OCF is 6,855.863m/6,932.239m before later ASU 2016-15 restatement to1,580.863m/1,632.239m; first-filed rule is used and 2016-17 are not comparable to later years. This is a post-hoc outcome-unseen one-issuer definition extension, not a gate pass or outcome.',
      'This file is not yet installed into public/data snapshot and no outcome has been read or scored.'
    ],
    summary: {
      candidateSignalsWithComplete2016to2025Cash: countedSymbols.length,
      symbolRows: records.length,
      fiscalYearRows: records.reduce((sum, record) => sum + record.rows.length, 0),
      symbolsWithPerShareToQuoteFxNotOne: records.filter((record) => record.perShareToQuoteFx !== 1).length,
      excludedCandidateSignals: ledger.rows.filter((row) => row.candidateSignal && !countedSymbols.includes(row.symbol)).map((row) => row.symbol),
      minimumResolvedSignalsGate,
      maximumUnresolvedShareGate,
      candidateSignals,
      requiredResolvedFor30SignalCohort,
      candidateSignalsWithoutDerivedCashSeries: candidateSignals - countedSymbols.length,
      minimumMoreResolvedNeeded: Math.max(0, requiredResolvedFor30SignalCohort - countedSymbols.length),
      baseTwentyOneCount: 21,
      acceptedDefinitionExtensionCount: countedSymbols.length - 21,
      acceptedDefinitionExtensionSymbols: records.filter((record) => record.definitionExtension).map((record) => record.symbol),
      hkCandidatesUsingSameIssuerAShareSource: records.filter((record) => record.cashSourceMapping.includes('crossListing')).length,
      hkRawComparisonsChecked: hkRawComparisons.length,
      hkRawComparisonsDifferingOnObservedCapex: capexComparabilityWarnings.length,
      hkRawComparisonsWithMissingHYears: hkRawComparisons.filter((row) => row.missingHYears.length > 0).length,
    },
    hkRawComparisons,
    capexComparabilityWarnings,
    symbols,
    records,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildCashPerShare()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(CASH_PER_SHARE_PATH) !== text) throw Error('per-share derived candidate is stale')
    console.log(JSON.stringify({ ok: true, summary: out.summary }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, CASH_PER_SHARE_PATH), text)
    console.log(JSON.stringify({ summary: out.summary, first: out.records.slice(0, 2) }, null, 2))
  }
}
