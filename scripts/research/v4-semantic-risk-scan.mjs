#!/usr/bin/env node
// Machine review of the 60-name priority queue and the full 1,119-name universe.
// Read-only: it does not change the artifact, eligibility, model or any public value.
//   node scripts/research/v4-semantic-risk-scan.mjs
//   node scripts/research/v4-semantic-risk-scan.mjs --check
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { INDUSTRY_EVIDENCE } from '../../src/config/industry.js'
import { V4_FINANCIAL_ROUTE_EVIDENCE } from '../../src/config/v4FinancialRouteEvidence.js'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'

const ROOT = process.cwd()
export const SCAN_DIR = 'docs/evidence'
export const QUEUE_OUT = 'docs/evidence/v4-priority-review-60-2026-12-30.json'
export const SCAN_OUT = 'docs/evidence/v4-semantic-risk-scan-1119-2026-12-30.json'
export const SEC_INDEX = 'scripts/research/v4-evidence/sec-us-identity-index-2026-12-30.json'
export const BASELINE_V4 = 'scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json'
export const BASELINE_SIGNALS = 'scripts/research/baseline-2026-12-29/files/public/data/signals.json'
export const CURRENT_V4 = 'public/data/intrinsic/v4.json'
export const SCAN_DATE = '2026-12-30'

const read = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'))
const safeArray = (value) => Array.isArray(value) ? [...new Set(value)].sort() : []

export function sicCategories (sic) {
  const n = Number(sic)
  if (!Number.isInteger(n)) return []
  const out = []
  if (n >= 6000 && n <= 6199) out.push('bank-credit')
  if (n >= 6200 && n <= 6299) out.push('broker-asset-manager')
  if (n >= 6300 && n <= 6399) out.push('insurance-carrier')
  if (n >= 6400 && n <= 6411) out.push('insurance-agency')
  if (n >= 6500 && n <= 6599) out.push('real-estate-operator')
  if (n >= 6700 && n <= 6797) out.push('holding-investment')
  if (n === 6798) out.push('reit')
  return out
}

const ROUTE_ORDINARY = (path) => typeof path === 'string' && (path === 'owner-funding-consistent' || path.endsWith('-proxy'))
const FINANCIAL_OR_MODEL_CATEGORIES = new Set(['bank-credit', 'broker-asset-manager', 'insurance-carrier', 'insurance-agency', 'holding-investment', 'reit'])
const FINANCIAL_NAME = /银行|保险|人寿|证券|\bbank\b|\binsur|\bbroker|securities/i
const GENERIC_NAME = new Set(['inc', 'incorporated', 'corp', 'corporation', 'co', 'company', 'ltd', 'limited', 'plc', 'lp', 'llc', 'holdings', 'holding', 'group', 'the', 'and', 'of', 'class', 'new', 'de', 'nv', 'sa', 'ag', 'se', 'trust', 'reit', 'financial', 'international'])
function nameTokens (value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter((token) => token.length > 1 && !GENERIC_NAME.has(token.toLowerCase()))
}
function namesOverlap (left, right) {
  const a = new Set(nameTokens(left))
  const b = nameTokens(right)
  if (a.size && b.some((token) => a.has(token))) return true
  const compact = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const leftCompact = compact(left)
  const rightCompact = compact(right)
  return Boolean(leftCompact && rightCompact && (leftCompact.includes(rightCompact) || rightCompact.includes(leftCompact)))
}
function cikFromSource (source) {
  const value = String(source || '')
  const direct = /CIK(\d{1,10})\.json/i.exec(value)
  if (direct) return direct[1].padStart(10, '0')
  const archive = /\/edgar\/data\/(\d+)\//i.exec(value)
  return archive ? archive[1].padStart(10, '0') : null
}
function latestAnnualOf (snapshot) {
  const rows = Array.isArray(snapshot?.financials?.annual) ? snapshot.financials.annual : []
  const withDate = rows.filter((row) => row?.date).sort((a, b) => String(a.date).localeCompare(String(b.date)))
  return withDate.at(-1) || null
}
const DATA_FIELDS = ['eps_without_nri', 'book_value_per_share', 'free_cash_flow_per_share', 'revenue_per_share', 'operating_income_per_share', 'operating_cash_flow_per_share']
function dataGapsOf (snapshot) {
  const row = latestAnnualOf(snapshot)
  if (!row) return ['annual_missing']
  return DATA_FIELDS.filter((field) => row[field] === null || row[field] === undefined || row[field] === '')
}

export function buildScan () {
  const baseline = read(BASELINE_V4)
  const current = read(CURRENT_V4)
  const signals = read(BASELINE_SIGNALS)
  const secIndex = read(SEC_INDEX)
  const secBySymbol = new Map(secIndex.rows.map((row) => [row.symbol, row]))
  const reference = new Set(signals.lastQualified.rows.map((row) => row.symbol))
  const positive = Object.values(baseline.entries).filter((entry) => entry.status === 'ok' && Number.isFinite(entry.marginOfSafety) && entry.marginOfSafety > 0).map((entry) => entry.symbol)
  const queue = [...positive, ...['NASDAQ:UBSI', 'NASDAQ:IBKR'].filter((symbol) => !positive.includes(symbol))]
  const snapshotCache = new Map()
  const snapshotOf = (symbol) => {
    if (!snapshotCache.has(symbol)) {
      try { snapshotCache.set(symbol, read('public/data/' + symbol.replace(':', '-') + '.json')) } catch { snapshotCache.set(symbol, null) }
    }
    return snapshotCache.get(symbol)
  }
  const flagsOf = (symbol, base, currentEntry, sec) => {
    const flags = []
    const categories = sec ? sicCategories(sec.sic) : []
    const path = base?.inputs?.valuationPath
    const model = base?.inputs?.model
    const known = KNOWN_FACT_ISSUES[symbol]
    if (known) flags.push('KNOWN_FACT_ISSUE')
    if (/^(NASDAQ|NYSE):/.test(symbol)) {
      const snapshot = snapshotOf(symbol)
      const snapshotCik = cikFromSource(snapshot?.eps_source)
      if (!sec?.cik) flags.push('SEC_IDENTITY_UNMAPPED')
      else {
        if (!sec.latestAnnual) flags.push('SEC_ANNUAL_FILING_MISSING')
        if (sec.sic == null) flags.push('SEC_SIC_MISSING')
        if (base?.name && sec.secName && !namesOverlap(base.name, sec.secName)) flags.push('SEC_NAME_UNMATCHED')
        if (snapshotCik && snapshotCik !== sec.cik) flags.push('SEC_ISSUER_CIK_CHANGED')
        if (!snapshotCik) flags.push('SNAPSHOT_ISSUER_CIK_MISSING')
        if (sec.recentFilingCount > 0 && sec.recentFilingCount < 20) flags.push('SEC_ENTITY_HISTORY_SHORT')
      }
      if (!sec?.cik && snapshotCik) flags.push('SEC_CURRENT_ISSUER_UNMAPPED')
    }
    if (ROUTE_ORDINARY(path) || (!path && model === 'owner')) {
      if (categories.some((category) => FINANCIAL_OR_MODEL_CATEGORIES.has(category))) {
        for (const category of categories.filter((item) => FINANCIAL_OR_MODEL_CATEGORIES.has(item))) flags.push('SIC_' + category.toUpperCase().replace(/-/g, '_') + '_OWNER_ROUTE')
      }
      if (categories.includes('real-estate-operator')) flags.push('SIC_REAL_ESTATE_OPERATOR_OWNER_ROUTE')
      if (!/^(NASDAQ|NYSE):/.test(symbol) && FINANCIAL_NAME.test(String(base?.name || ''))) flags.push('NAME_FINANCIAL_OWNER_ROUTE')
    }
    if (model === 'residual' && sec?.sic != null && categories.length && !categories.some((category) => ['bank-credit', 'broker-asset-manager', 'insurance-carrier', 'insurance-agency', 'reit'].includes(category))) {
      flags.push('NONFINANCIAL_SIC_RESIDUAL_ROUTE')
    }
    if (model === 'residual' && sec && sec.sic == null) flags.push('SIC_MISSING_RESIDUAL_ROUTE')
    if (sec?.sic == null && /^(NASDAQ|NYSE):/.test(symbol) && sec?.cik) flags.push('SIC_MISSING')
    if (base?.warnings?.includes('ROUTE_UNVERIFIED')) flags.push('ROUTE_UNVERIFIED')
    if (base?.warnings?.includes('MODEL_DISAGREEMENT')) flags.push('MODEL_DISAGREEMENT')
    if (base?.warnings?.includes('CASH_BASIS_BROAD')) flags.push('CASH_BASIS_BROAD')
    if (model === 'residual') flags.push('EQUITY_BRIDGE_NOT_VERIFIED')
    if (base?.reasons?.includes('UNIT_UNRECONCILED')) flags.push('UNIT_UNRECONCILED')
    if (currentEntry?.withheld && !known) flags.push('CURRENT_WITHHELD_NO_REGISTERED_ISSUE')
    const gaps = dataGapsOf(snapshotOf(symbol))
    if (gaps.length) flags.push('SNAPSHOT_DATA_GAPS')
    return { flags: safeArray(flags), categories, dataGaps: gaps }
  }
  const routeRank = (flags) => {
    if (flags.includes('KNOWN_FACT_ISSUE')) return 'withheld-known-issue'
    if (flags.some((flag) => /^SIC_(BANK_CREDIT|BROKER_ASSET_MANAGER|INSURANCE_CARRIER|INSURANCE_AGENCY|HOLDING_INVESTMENT|REIT)_OWNER_ROUTE$/.test(flag) || flag === 'NAME_FINANCIAL_OWNER_ROUTE')) return 'route-review'
    if (flags.includes('SEC_IDENTITY_UNMAPPED')) return 'identity-review'
    if (flags.includes('SEC_ISSUER_CIK_CHANGED') || flags.includes('SEC_ENTITY_HISTORY_SHORT')) return 'identity-review'
    if (flags.includes('EQUITY_BRIDGE_NOT_VERIFIED')) return 'equity-bridge-pending'
    if (flags.includes('NONFINANCIAL_SIC_RESIDUAL_ROUTE') || flags.includes('SIC_MISSING_RESIDUAL_ROUTE')) return 'model-domain-review'
    if (flags.includes('ROUTE_UNVERIFIED') || flags.includes('SIC_REAL_ESTATE_OPERATOR_OWNER_ROUTE')) return 'model-evidence-review'
    return 'no-machine-route-flag'
  }
  const priorityOf = (flags, base) => {
    const exposed = base?.status === 'ok' && base?.inputs?.pointEstimateAllowed === true
    if (flags.includes('KNOWN_FACT_ISSUE')) return 'high'
    if (flags.some((flag) => /^SIC_(BANK_CREDIT|BROKER_ASSET_MANAGER|INSURANCE_CARRIER|INSURANCE_AGENCY|HOLDING_INVESTMENT|REIT)_OWNER_ROUTE$/.test(flag))) return exposed ? 'high' : 'medium'
    if (flags.includes('SEC_IDENTITY_UNMAPPED') || flags.includes('SEC_ANNUAL_FILING_MISSING') || flags.includes('SEC_ISSUER_CIK_CHANGED') || flags.includes('SEC_ENTITY_HISTORY_SHORT')) return 'high'
    if (flags.includes('NONFINANCIAL_SIC_RESIDUAL_ROUTE') || flags.includes('NAME_FINANCIAL_OWNER_ROUTE')) return exposed ? 'high' : 'medium'
    if (flags.includes('ROUTE_UNVERIFIED') || flags.includes('SIC_REAL_ESTATE_OPERATOR_OWNER_ROUTE')) return 'medium'
    if (flags.includes('EQUITY_BRIDGE_NOT_VERIFIED')) return 'medium'
    return 'low'
  }
  const rows = Object.keys(baseline.entries).map((symbol) => {
    const base = baseline.entries[symbol]
    const cur = current.entries[symbol]
    const sec = secBySymbol.get(symbol) || null
    const snapshot = snapshotOf(symbol)
    const snapshotIssuerCik = /^(NASDAQ|NYSE):/.test(symbol) ? cikFromSource(snapshot?.eps_source) : null
    const { flags, categories, dataGaps } = flagsOf(symbol, base, cur, sec)
    const known = KNOWN_FACT_ISSUES[symbol] || null
    return {
      symbol,
      name: base.name,
      market: symbol.split(':')[0],
      knownIssueId: known?.id ?? null,
      baseline: {
        status: base.status, value: base.value, marginOfSafety: base.marginOfSafety, pointEstimateAllowed: base.inputs?.pointEstimateAllowed === true,
        valuationPath: base.inputs?.valuationPath ?? null, model: base.inputs?.model ?? null, comparability: base.inputs?.comparability ?? null,
        currency: base.inputs?.currency ?? null, warnings: base.warnings ?? [], reasons: base.reasons ?? [],
      },
      current: { status: cur?.status ?? null, withheldIssueId: cur?.withheld?.issueId ?? null },
      sec: sec ? {
        cik: sec.cik, secName: sec.secName, sic: sec.sic, sicDescription: sec.sicDescription,
        snapshotIssuerCik,
        recentFilingCount: sec.recentFilingCount ?? null,
        latestAnnual: sec.latestAnnual ? { form: sec.latestAnnual.form, filed: sec.latestAnnual.filed, accession: sec.latestAnnual.accession, url: sec.latestAnnual.url } : null,
        identitySourceUrl: sec.cik ? 'https://data.sec.gov/submissions/CIK' + sec.cik + '.json' : null,
      } : null,
      industryEvidence: INDUSTRY_EVIDENCE[symbol] || V4_FINANCIAL_ROUTE_EVIDENCE[symbol] || null,
      sicCategories: categories,
      flags,
      dataGaps,
      routeReviewClass: routeRank(flags),
      reviewPriority: priorityOf(flags, base),
    }
  })
  const queueRows = queue.map((symbol) => {
    const row = rows.find((item) => item.symbol === symbol)
    const base = baseline.entries[symbol]
    const known = KNOWN_FACT_ISSUES[symbol] || null
    return {
      ...row,
      queueSource: positive.includes(symbol) ? 'baseline-positive-margin-58' : 'added-negative-margin',
      referenceMember: reference.has(symbol),
      currentDisposition: row.current.withheldIssueId ? 'withheld-known-issue' : null,
      reviewLevel: known ? 'primary-source-registered' : (row.symbol === 'NYSE:ELV' || row.symbol === 'NYSE:VICI') ? 'primary-source-open' : 'machine-screened',
      reviewStatus: known ? (known.category + ': ' + known.status) : (row.routeReviewClass === 'route-review' ? 'route-review-open' : 'no-new-route-flag-in-machine-screen'),
      baselinePressure: {
        discountRatePct: base.inputs?.discountRate ?? null, growthPct: base.inputs?.growth ?? null, terminalGrowthPct: base.inputs?.terminalGrowthRate ?? null,
        years: base.inputs?.years ?? null, yearsOfTerminalGrowth: base.inputs?.yearsOfTerminalGrowth ?? null, fundingRoePct: base.inputs?.fundingRoe ?? null,
      },
      perShareBasis: {
        currency: base.inputs?.currency ?? null, reportingCurrency: base.inputs?.reportingCurrency ?? null,
        eps: base.inputs?.eps ?? null, tangibleBook: base.inputs?.tangibleBook ?? null, epsSource: base.earningsSource ?? null,
        unitReconciled: !(base.reasons || []).includes('UNIT_UNRECONCILED'),
      },
      evidenceUrls: safeArray([
        ...(known?.evidence || []).map((item) => item.url),
        ...(row.sec?.latestAnnual?.url ? [row.sec.latestAnnual.url] : []),
        ...(row.sec?.identitySourceUrl ? [row.sec.identitySourceUrl] : []),
        ...(row.industryEvidence?.source ? [row.industryEvidence.source] : []),
      ]),
    }
  })
  const counts = (list) => Object.fromEntries([...new Set(list)].sort().map((item) => [item, list.filter((value) => value === item).length]))
  const allFlags = rows.flatMap((row) => row.flags)
  const financialRelevant = rows.filter((row) => row.sicCategories.some((category) => ['bank-credit', 'broker-asset-manager', 'insurance-carrier', 'insurance-agency', 'reit'].includes(category)))
  const ordinaryFinancial = financialRelevant.filter((row) => row.routeReviewClass === 'route-review')
  const summary = {
    universe: rows.length,
    usEntries: rows.filter((row) => /^(NASDAQ|NYSE):/.test(row.symbol)).length,
    nonUsEntries: rows.filter((row) => !/^(NASDAQ|NYSE):/.test(row.symbol)).length,
    secIdentityMapped: rows.filter((row) => row.sec?.cik).length,
    secIdentityUnmapped: rows.filter((row) => row.flags.includes('SEC_IDENTITY_UNMAPPED')).length,
    financialSicRows: financialRelevant.length,
    ordinaryRoutedFinancialSicRows: ordinaryFinancial.length,
    highPriorityRows: rows.filter((row) => row.reviewPriority === 'high').length,
    highPriorityWithPointEstimate: rows.filter((row) => row.reviewPriority === 'high' && row.baseline.pointEstimateAllowed && row.baseline.status === 'ok').length,
    highPriorityPositiveMargin: rows.filter((row) => row.reviewPriority === 'high' && Number.isFinite(row.baseline.marginOfSafety) && row.baseline.marginOfSafety > 0).length,
    flagCounts: counts(allFlags),
    routeReviewClassCounts: counts(rows.map((row) => row.routeReviewClass)),
    priorityCounts: counts(rows.map((row) => row.reviewPriority)),
    knownIssues: Object.keys(KNOWN_FACT_ISSUES).length,
    equityBridgePending: rows.filter((row) => row.flags.includes('EQUITY_BRIDGE_NOT_VERIFIED')).length,
    priorityQueue: { total: queueRows.length, positive: positive.length, added: queueRows.length - positive.length, referenceMembers: queueRows.filter((row) => row.referenceMember).length, classes: counts(queueRows.map((row) => row.routeReviewClass)), priorities: counts(queueRows.map((row) => row.reviewPriority)) },
  }
  return {
    priorityQueue: {
      schemaVersion: 1, role: 'valueprobe-priority-review-queue', generatedAt: SCAN_DATE,
      baselineCommit: '36c005f99b4d1c8361860bbb29ee95a6f62715f6', baselineBatch: 'c99f1480f3046715f38349378596d53f7444b1719675019c1c31e6680f82dd03',
      scope: '58 baseline positive-margin entries plus UBSI and IBKR. Machine screen of SEC identity/SIC and publication route; primary-source review is marked per row. This is not an independent valuation review and does not restore a value.',
      counts: summary.priorityQueue,
      rows: queueRows,
    },
    semanticScan: {
      schemaVersion: 1, role: 'valueprobe-semantic-risk-scan', generatedAt: SCAN_DATE,
      sources: { baselineV4: BASELINE_V4, baselineSignals: BASELINE_SIGNALS, currentV4: CURRENT_V4, secIdentityIndex: SEC_INDEX },
      limits: ['SEC SIC is a screening/locating clue, not final business or model applicability.', 'Equity-bridge/ NCI/ preferred/ share reconciliation is marked pending B2 for residual-income rows; no source-verified bridge was implemented in this batch.', 'Rows outside the priority queue are machine-screened only; no claim that they are cleared.'],
      summary,
      rows,
    },
  }
}

const invoked = process.argv[1] && resolve(process.argv[1]).endsWith('v4-semantic-risk-scan.mjs')
if (invoked) {
  const { priorityQueue, semanticScan } = buildScan()
  const queueText = JSON.stringify(priorityQueue, null, 2) + '\n'
  const scanText = JSON.stringify(semanticScan, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readFileSync(resolve(ROOT, QUEUE_OUT), 'utf8') !== queueText) throw Error('priority review queue is stale; rerun without --check')
    if (readFileSync(resolve(ROOT, SCAN_OUT), 'utf8') !== scanText) throw Error('semantic risk scan is stale; rerun without --check')
    console.log(JSON.stringify({ ok: true, priorityQueue: priorityQueue.counts, summary: semanticScan.summary }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, QUEUE_OUT), queueText)
    writeFileSync(resolve(ROOT, SCAN_OUT), scanText)
    console.log(JSON.stringify({ priorityQueue: priorityQueue.counts, summary: semanticScan.summary }, null, 2))
  }
}
