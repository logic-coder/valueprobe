// B1/B2 shadow ledger generator. It runs only the candidate resolver and bridge;
// it never writes the public artifact or changes the current v4 policy.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { ISSUER_ROUTE_EVIDENCE_SYMBOLS, issuerRouteEvidence } from '../../src/config/issuerRouteEvidence.js'
import { resolveIssuerRoute } from '../../src/lib/issuerRouteResolution.js'
import { equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

export const SHADOW_OUT = 'docs/evidence/v4-b1-b2-shadow-2026-12-30.json'
export const SHADOW_POLICY_HASH = '04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4'
export const SHADOW_BATCH = '571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538'
const AS_OF = '2026-12-30'
const SCAN = 'docs/evidence/v4-semantic-risk-scan-1119-2026-12-30.json'
const IBKR_FACTS = 'scripts/research/v4-evidence/ibkr-equity-bridge-facts-2026-12-30.json'
const BANK_FACTS = 'scripts/research/v4-evidence/bank-equity-bridge-facts-2026-12-30.json'
const BASELINE = 'scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json'
const IDENTITY_CONTROLS = ['NYSE:BEP', 'NYSE:SYY', 'NYSE:AES', 'NASDAQ:TECH']
const NOT_COMPUTED_REASONS = {
  'NYSE:ELV': 'B1_MODEL_APPLICABILITY_PENDING',
  'NYSE:VICI': 'B1_INDUSTRY_MODEL_PENDING',
  'NYSE:ELS': 'B1_INDUSTRY_MODEL_PENDING',
  'NASDAQ:CME': 'B1_VERIFIED_OWNER_ROUTE_NOT_RESIDUAL_INCOME',
  'NASDAQ:TW': 'B1_VERIFIED_OWNER_ROUTE_NOT_RESIDUAL_INCOME',
  'NYSE:TPL': 'B1_VERIFIED_OWNER_ROUTE_NOT_RESIDUAL_INCOME',
}
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const round4 = (value) => Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null
const filingIndexUrl = (cik, accn) => 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accn.replace(/-/g, '') + '/' + accn + '-index.htm'
const identityFromScan = (symbol, row) => ({
  currentCik: row.sec.cik, snapshotCik: row.sec.snapshotIssuerCik,
  currentTicker: row.sec.cik ? symbol.split(':')[1] : null,
  currentName: row.sec.secName, snapshotName: row.name,
})

export function buildShadowLedger () {
  const scan = readJson(SCAN)
  const rows = new Map(scan.rows.map((row) => [row.symbol, row]))
  const b1Entries = ISSUER_ROUTE_EVIDENCE_SYMBOLS.map((symbol) => {
    const record = issuerRouteEvidence(symbol)
    const row = rows.get(symbol)
    const result = resolveIssuerRoute({
      symbol, identity: identityFromScan(symbol, row), decisionDate: AS_OF,
      screening: { sic: row.sec.sic, sicDescription: row.sec.sicDescription },
    })
    return {
      symbol, issuer: record.issuer, recordId: record.id, availableAt: record.availableAt,
      decision: result.decision, resolved: result.resolved, route: result.route,
      financial: result.financial, modelApplicability: result.modelApplicability,
      pointEstimateAllowedByB1: result.pointEstimateAllowed, reasons: result.reasons,
      identity: result.identity, screening: result.screening, historicalConflicts: result.conflicts,
      business: record.business, model: record.model,
      evidence: { at: result.evidence?.at ?? null, recordId: result.evidence?.recordId ?? null, tier: result.evidence?.tier ?? null, sources: result.evidence?.sources ?? [] },
    }
  })
  const identityControls = IDENTITY_CONTROLS.map((symbol) => {
    const row = rows.get(symbol)
    const result = resolveIssuerRoute({
      symbol, identity: identityFromScan(symbol, row), decisionDate: AS_OF,
      screening: { sic: row.sec.sic, sicDescription: row.sec.sicDescription },
    })
    return { symbol, decision: result.decision, reasons: result.reasons, identity: result.identity, screening: result.screening }
  })
  const ibkrFacts = readJson(IBKR_FACTS)
  const ibkrIntangibles = { ...ibkrFacts.components.intangibles, value: 52_000_000 }
  const ibkrBridge = equityBridgeFromFacts(ibkrFacts.companyfacts, {
    symbol: ibkrFacts.symbol, issuer: ibkrFacts.issuer, cik: ibkrFacts.cik, currency: ibkrFacts.currency, decisionDate: AS_OF,
    shareEvidence: ibkrFacts.shareEvidence,
    components: { preferredStock: ibkrFacts.components.preferredStock, goodwill: ibkrFacts.components.goodwill, intangibles: ibkrIntangibles },
    sourceUrl: (row) => 'https://www.sec.gov/Archives/edgar/data/' + Number(ibkrFacts.cik) + '/' + row.accn.replace(/-/g, '') + '/ibkr-20251231.htm',
  })
  const baseline = readJson(BASELINE)
  const oldIbkr = baseline.entries['NASDAQ:IBKR']
  const oldTangibleBookReconstruction = (ibkrBridge.totalEquity - 52_000_000) / ibkrBridge.facts.dilutedShares.value
  const bankFixture = readJson(BANK_FACTS)
  const bankBridges = bankFixture.entries.map((entry) => {
    const bridge = equityBridgeFromFacts(entry.companyfacts, {
      symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, currency: entry.currency, decisionDate: bankFixture.decisionDate || AS_OF,
      sourceUrl: (row) => filingIndexUrl(entry.cik, row.accn),
    })
    return { symbol: entry.symbol, issuer: entry.issuer, cik: entry.cik, usedForPublication: false, bridge }
  })
  const llc = ibkrFacts.llcReconciliation
  const flows = ibkrFacts.consolidatedFlowEvidence
  const fullEconomicUnitsGap = llc.totalMembershipInterests - (llc.holdingsMembershipInterests + llc.outstandingCompanyCommonShares)
  const b2Entries = [
    ...bankBridges,
    {
      symbol: ibkrFacts.symbol, issuer: ibkrFacts.issuer, cik: ibkrFacts.cik, usedForPublication: false, bridge: ibkrBridge,
      exchangeRightsAndLlc: {
        ...llc,
        computed: {
          totalUnitsMinusHoldingsUnitsAndOutstandingCompanyShares: fullEconomicUnitsGap,
          fullEconomicBookPerLlcUnitDiagnostic: round4(ibkrBridge.totalEquity / llc.totalMembershipInterests),
        },
        status: 'period-end-book-diagnostic-only-not-for-point-estimate',
        sameDateParentUnitAndCompanyShareReconciliation: false,
        gapContext: 'period-end IBG LLC parent units vs 2026-02-23 cover-date company common shares; the 172,967 difference is not a same-date reconciliation',
        notForPointEstimate: true,
      },
      fullEconomicFlowPairing: {
        periodEnd: flows.periodEnd,
        consolidatedNetIncome: flows.consolidatedNetIncome,
        netIncomeAttributableToNoncontrollingInterests: flows.netIncomeAttributableToNoncontrollingInterests,
        netIncomeAvailableForCommonStockholders: flows.netIncomeAvailableForCommonStockholders,
        pairedWeightedAverageTotalMembershipUnits: null,
        status: 'not-computed-missing-paired-total-unit-flow-denominator',
      },
    },
  ]
  const b2NotComputed = [
    ...Object.entries(NOT_COMPUTED_REASONS).map(([symbol, reason]) => ({ symbol, reason })),
    ...identityControls.map((row) => ({ symbol: row.symbol, reason: 'B1_IDENTITY_NOT_VERIFIED' })),
  ]
  const b1Accepted = b1Entries.filter((entry) => entry.decision === 'verified-route')
  const b1Pending = b1Entries.filter((entry) => entry.decision === 'pending-model')
  const b2Counts = {
    residualRouteCandidates: b2Entries.length,
    bookCompleteTangiblePending: b2Entries.filter((entry) => entry.bridge.status === 'book-complete-tangible-pending').length,
    incomplete: b2Entries.filter((entry) => entry.bridge.status === 'incomplete').length,
    pointEstimateReady: b2Entries.filter((entry) => entry.bridge.pointEstimateReady).length,
  }
  const summary = {
    b1Records: b1Entries.length, b1VerifiedRoutes: b1Accepted.length, b1PendingModels: b1Pending.length,
    identityControlsWithUnverifiedIdentity: identityControls.length,
    b2ResidualRouteCandidates: b2Counts.residualRouteCandidates,
    b2PointEstimateReady: b2Counts.pointEstimateReady,
    oldIbkrTangibleBook: oldIbkr.inputs.tangibleBook,
    newIbkrParentCommonBookPerShare: ibkrBridge.parentCommonBookPerShare,
    newIbkrTangibleBookPerShare: ibkrBridge.parentTangibleBookPerShare,
    ibkrTangibleStatus: ibkrBridge.tangibleStatus,
    publicValuesChanged: false,
  }
  const sources = [SCAN, IBKR_FACTS, BANK_FACTS, BASELINE].map((file) => ({ file, sha256: sha256(file) }))
  return {
    schemaVersion: 1,
    role: 'valueprobe-v4-b1-b2-shadow-ledger',
    generatedAt: AS_OF,
    status: 'candidate-shadow-only',
    candidateOnly: true,
    writesPublicArtifact: false,
    policyHashAtReview: SHADOW_POLICY_HASH,
    publicBatchAtReview: SHADOW_BATCH,
    publicValuesChanged: false,
    notes: [
      'B1 and B2 candidate layers are not imported by the hashed v4 policy modules; the public artifact and paused signal state are unchanged.',
      'B1 pointEstimateAllowedByB1 is a route-confidence flag only. It does not lift the known-fact withholding or activate any public value.',
      'All B2 bridge results are shadow diagnostics. Banks and IBKR remain unusable for a formal point estimate until the listed pending or missing evidence is resolved and independently reviewed.',
      'IBKR parent common shares are outstanding Class A plus Class B at the 2026-02-23 cover date. Consolidated total equity includes $15,109 million of NCI and is not parent common book.',
      'The $11.9230-$12.0398 IBKR tangible-book scope bound deducts either all or none of the consolidated $52 million intangibles; it is a disclosure-scope bound, not a valuation target.',
      'The full-economic IBKR LLC book-per-unit diagnostic is arithmetic on period-end total equity and total LLC units. It is not used for a point estimate because the 172,967-unit difference and a paired weighted-average total-unit earnings denominator are unresolved.',
    ],
    summary,
    b1: {
      counts: { verifiedRoutes: b1Accepted.length, pendingModels: b1Pending.length },
      entries: b1Entries,
      identityControls,
    },
    b2: {
      counts: b2Counts,
      entries: b2Entries,
      notComputed: b2NotComputed,
      ibkrRegression: {
        baselineCommit: '36c005f9',
        oldValue: oldIbkr.value,
        oldValuationPath: oldIbkr.inputs.valuationPath,
        oldTangibleBook: oldIbkr.inputs.tangibleBook,
        reconstructedFormula: '(totalEquityIncludingNci - consolidatedIntangibles) / weightedAverageDilutedShares',
        reconstructedTangibleBook: round4(oldTangibleBookReconstruction),
        parentCommonEquity: ibkrBridge.parentCommonEquity,
        parentCommonBookPerShare: ibkrBridge.parentCommonBookPerShare,
        parentTangibleCommonEquity: ibkrBridge.parentTangibleCommonEquity,
        parentTangibleBookPerShare: ibkrBridge.parentTangibleBookPerShare,
        tangibleScopeRange: ibkrBridge.tangibleRange,
        pointEstimateReady: ibkrBridge.pointEstimateReady,
      },
    },
    sources,
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/research/v4-b1-b2-shadow.mjs')) {
  const check = process.argv.includes('--check')
  const output = JSON.stringify(buildShadowLedger(), null, 2) + '\n'
  if (check) {
    const existing = fs.readFileSync(SHADOW_OUT, 'utf8')
    if (existing !== output) {
      console.error('B1/B2 shadow ledger is out of date: ' + SHADOW_OUT)
      process.exit(1)
    }
    console.log('B1/B2 shadow ledger matches ' + SHADOW_OUT)
  } else {
    fs.writeFileSync(SHADOW_OUT, output)
    console.log('wrote ' + SHADOW_OUT)
  }
}
