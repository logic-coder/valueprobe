#!/usr/bin/env node
// Global residual-income financial submodel prospective registration for the
// post-reform policy. It does not modify the two superseded preregistrations.
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POLICY_V4_HASH } from '../../src/lib/policy-constants.js'
import { v4ResearchProtocolHash } from './v4-research-protocol.mjs'
import { buildProtocol, PROSPECTIVE_LEDGER_PATH } from './v4-current-candidate-prospective.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const GLOBAL_LEDGER_PATH = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
export const GLOBAL_PROTOCOL_PATH = 'scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json'
export const GLOBAL_SECTOR_MAP_PATH = 'scripts/research/v4-residual-income-global-sector-map-2026-12-26.json'
export const GLOBAL_REGISTRATION_ID = 'v4-residual-income-global-prospective-2026-12-26'
export const GLOBAL_REGISTERED_AT = '2026-12-26T01:35:11.000Z'
const V4_PATH = 'public/data/intrinsic/v4.json'
const V3_PATH = 'public/data/intrinsic/v3-current.json'

const readText = (p) => readFileSync(resolve(ROOT, p), 'utf8')
const readJson = (p) => JSON.parse(readText(p))
const sha256Text = (text) => createHash('sha256').update(text).digest('hex')
const round4 = (v) => Math.round(v * 10000) / 10000
const finite = (v) => typeof v === 'number' && Number.isFinite(v)

export function buildGlobalSectorMap () {
  const artifact = readJson(V4_PATH)
  const entries = Object.values(artifact.entries)
    .filter((entry) => entry.inputs?.model === 'residual')
    .map((entry) => entry.symbol).sort()
    .map((symbol) => ({ symbol, modelDomain: 'residual-income-financial-model-domain' }))
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-global-sector-map',
    generatedAt: '2026-12-26',
    definition: 'Single model-domain label residual-income-financial-model-domain for all rows with inputs.model=residual. This is NOT a sector classification or SEC SIC join: e.g. NASDAQ:IMVT is a refused biotechnology company (SIC 2836) included by the model route. Do not call this Financials or infer cross-industry validity; stage3 is a single-domain test. Issuer clustering uses v4.crossListing A/H groups for 8 dual-listed issuers.',
    counts: { entries: entries.length, modelDomains: { 'residual-income-financial-model-domain': entries.length } },
    entries,
  }
}

export function buildGlobalLedger () {
  const v4Text = readText(V4_PATH)
  const v3Text = readText(V3_PATH)
  const v4 = JSON.parse(v4Text)
  const v3 = JSON.parse(v3Text)
  if (v4.policyHash !== POLICY_V4_HASH) throw Error('Global ledger requires current policyHash ' + POLICY_V4_HASH)
  const old = readJson(PROSPECTIVE_LEDGER_PATH)
  const oldBySymbol = new Map(old.rows.map((row) => [row.symbol, row]))
  const selected = Object.values(v4.entries).filter((entry) => entry.inputs?.model === 'residual').sort((a, b) => a.symbol.localeCompare(b.symbol))
  const cross = new Map()
  for (const group of v4.crossListing ?? []) for (const symbol of [group.a, group.h]) if (v4.entries[symbol]?.inputs?.model === 'residual') cross.set(symbol, 'XL:' + group.id)
  const rows = selected.map((entry) => {
    const baseline = v3.entries[entry.symbol]
    if (!baseline) throw Error('Missing baseline for ' + entry.symbol)
    const oldRow = oldBySymbol.get(entry.symbol)
    const candidatePoint = entry.inputs?.pointEstimateAllowed === true
    const candidateMargin = finite(entry.marginOfSafety) ? entry.marginOfSafety : null
    const baselineMargin = finite(baseline.marginOfSafety) ? baseline.marginOfSafety : null
    const candidateComparable = entry.status === 'ok' && candidatePoint && candidateMargin !== null
    const baselineComparable = baseline.status === 'ok' && baselineMargin !== null
    const baselineValueAbovePriceSignal = baseline.status === 'ok' && Number.isFinite(baseline.value) && Number.isFinite(baseline.price) && baseline.value > baseline.price
    return {
      symbol: entry.symbol,
      name: entry.name ?? null,
      cik: oldRow?.cik ?? null,
      issuerKey: cross.get(entry.symbol) ?? oldRow?.issuerKey ?? entry.symbol,
      sector: oldRow?.sector ?? null,
      sectorSource: oldRow ? 'frozen-parent-us-sec-sic-division' : null,
      modelDomain: 'residual-income-financial-model-domain',
      sic: oldRow?.sic ?? null,
      price: entry.price,
      priceDate: entry.priceDate,
      v4Status: entry.status,
      v4Value: finite(entry.value) ? entry.value : null,
      outcomeDiscountRatePct: finite(baseline.inputs?.discountRate) ? baseline.inputs.discountRate : null,
      candidatePolicyDiscountRatePct: finite(entry.inputs?.discountRate) ? entry.inputs.discountRate : null,
      v4MarginOfSafety: candidateMargin,
      v4PointEstimateAllowed: candidatePoint,
      v4Comparability: entry.inputs?.comparability ?? null,
      v3Status: baseline.status,
      v3Value: finite(baseline.value) ? baseline.value : null,
      v3MarginOfSafety: baselineMargin,
      v3Price: baseline.price,
      v3PriceDate: baseline.priceDate,
      candidateSignal: candidateComparable && candidateMargin > 0,
      candidateComparable,
      baselineSignal: baselineComparable && baselineMargin > 0,
      baselineValueAbovePriceSignal,
      baselineComparable,
      v4InputModel: 'residual',
      v4FinancialRouteEvidence: entry.inputs?.v4FinancialRouteEvidence ?? null,
    }
  })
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
    latestFiscalPeriodInSnapshot: old.summary.latestFiscalPeriodInSnapshot,
  }
  const sectorMapText = JSON.stringify(buildGlobalSectorMap(), null, 2) + '\n'
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-global-prospective-ledger',
    registrationId: GLOBAL_REGISTRATION_ID,
    status: 'frozen-before-outcomes',
    registeredAt: GLOBAL_REGISTERED_AT,
    decisionAt: old.decisionAt,
    snapshotDate: old.snapshotDate,
    scope: {
      id: 'residual-income-financial-global',
      selectionRule: "All current v4 artifact entries with inputs.model === 'residual' (95 rows, 80 valued/15 refused), no outcome-based filter.",
      postHoc: true,
      exploratorySubmodelClaimOnly: true,
      prior: {
        oldFullCohortRegistrationId: 'v4-current-candidate-prospective-2026-12-25',
        oldResidualRegistrationId: 'v4-residual-income-prospective-2026-12-25',
        priorPolicyHash: 'dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d',
        supersededByPolicyHash: POLICY_V4_HASH,
        note: 'Both prior registrations bind old policyHash and are superseded; their outcome rows are not scored. This is a new global model-domain scope after the 2026-12-26 v4-only HK financial-route evidence reform.',
      },
      note: 'Post-hoc model-domain scope, not an untouched independent sample. One outcome window after 2026-12-25; no outcome read.',
    },
    candidate: {
      id: 'symmetricBlend',
      policyVersion: v4.policyVersion,
      policySha256: v4.policyHash,
      signalRule: 'v4.status=ok && inputs.pointEstimateAllowed=true && marginOfSafety > 0',
      submodel: 'residual-income-global',
    },
    baseline: { id: 'v3', policyVersion: v3.policyVersion, policyHash: v3.policyHash, signalRule: baseSignalRule() },
    sources: {
      v4: { file: V4_PATH, sha256: sha256Text(v4Text), generatedAt: v4.generatedAt, policyHash: v4.policyHash },
      v3: { file: V3_PATH, sha256: sha256Text(v3Text), generatedAt: v3.generatedAt, policyHash: v3.policyHash },
      manifest: { file: 'public/data/manifest.json', sha256: sha256Text(readText('public/data/manifest.json')) },
      signals: { file: 'public/data/signals.json', sha256: sha256Text(readText('public/data/signals.json')) },
      sectorMap: { file: GLOBAL_SECTOR_MAP_PATH, sha256: sha256Text(sectorMapText) },
      oldFullCohortLedger: { file: PROSPECTIVE_LEDGER_PATH, sha256: sha256Text(readText(PROSPECTIVE_LEDGER_PATH)) },
    },
    universe: {
      source: V4_PATH,
      selectionRule: "All rows whose current v4 artifact inputs.model === 'residual'. No exchange, outcome, margin-sign or return filter.",
      includes: 'The full global residual-income model domain: 95 rows, 80 valued and 15 refused.',
      size: rows.length,
      issuerClusters: new Set(rows.map((row) => row.issuerKey)).size,
      observedAt: old.snapshotDate,
      decisionAt: old.decisionAt,
      clockStart: old.decisionAt,
    },
    summary,
    modelDomainCounts: { 'residual-income-financial-model-domain': rows.length },
    rows,
  }
}

function baseSignalRule () {
  return 'v3.status=ok && finite marginOfSafety && marginOfSafety > 0'
}

export function buildGlobalProtocol (ledgerText) {
  const ledger = JSON.parse(ledgerText)
  const base = buildProtocol(ledgerText)
  const independence = { ...base.independence, rule: 'Outcome window begins after 2026-12-25 and no outcome has been read. This is a post-hoc global model-domain subset of the same 2026 snapshot after the 2026-12-26 HK route-evidence policy change; it is not a new untouched historical cohort.' }
  delete independence.releaseSampleDecisionAt
  delete independence.decisionDateDifferentFromRelease
  const gates = { ...base.gates }
  delete gates.minimumSubgroupSize
  delete gates.maximumSubgroupRegression
  const tally = (field) => ledger.rows.reduce((counts, row) => { const key = row[field] === null || row[field] === undefined ? 'null' : String(row[field]); counts[key] = (counts[key] ?? 0) + 1; return counts }, {})
  return {
    ...base,
    role: 'v4-residual-income-global-prospective-preregistration',
    registrationId: GLOBAL_REGISTRATION_ID,
    registeredAt: GLOBAL_REGISTERED_AT,
    status: 'pre-registered-exploratory-awaiting-outcomes',
    confirmatory: false,
    inferenceClass: 'exploratory-post-hoc',
    inferenceWarning: 'The global residual-income scope is a post-hoc model-domain slice after an earlier pre-read failure and after an evidence-driven policy change. Selection-conditional gates are not a fresh confirmatory alpha; this plan cannot by itself produce a validated claim.',
    claimEffect: 'No claim upgrade. This is an outcome-unseen post-hoc exploratory global residual-income registration; old registrations remain superseded; public claim stays research-preview.',
    candidate: { ...base.candidate, submodel: 'residual-income-global' },
    amendedAt: '2026-12-28T01:34:17.000Z',
    amendment3: {
      at: '2026-12-28T01:34:17.000Z',
      reason: 'After independent capex-extension review: add one pre-outcome one-issuer NLY direct-MSR cash-purchase definition extension as 23rd derived series; disclose first-filed 2016/17 OCF restatement discontinuity and scope exclusions; thresholds/membership/discount unchanged.',
      outcomeReadAtAmendment: null,
      addedDefinitionExtension: ['NYSE:NLY'],
      derivedCountBefore: 22,
      derivedCountAfter: 23,
      requiredResolvedFor30SignalCohort: 23,
      derivedSeriesArithmeticMet: true,
      gatePassedByAmendment: false,
      outcomeResolved: 0,
      thresholdsUnchanged: true,
      membershipUnchanged: true,
      discountRateBindingUnchanged: true,
      inferenceClassUnchanged: true,
    },
    amendment2: {
      at: '2026-12-26T05:32:41.000Z',
      reason: 'After independent capex-extension review: add one pre-outcome financial-specific capex definition mapping for ALLY operating-lease fleet assets; reject WAL net productive-asset proceeds from primary CFO-minus-capex; thresholds/membership/discount unchanged.',
      outcomeReadAtAmendment: null,
      addedDefinitionExtension: ['NYSE:ALLY'],
      rejectedFromPrimaryCount: { symbol: 'NYSE:WAL', reason: 'PaymentsForProceedsFromProductiveAssets is net of sales/disposals proceeds, not gross cfo-minus-capex; sensitivity only.' },
      derivedCountBefore: 21,
      derivedCountAfter: 22,
      requiredResolvedFor30SignalCohort: 23,
      stillShortDerivedSeries: 1,
      gatePassedByAmendment: false,
      thresholdsUnchanged: true,
      membershipUnchanged: true,
      discountRateBindingUnchanged: true,
      inferenceClassUnchanged: true,
    },
    amendment: {
      at: '2026-12-26T02:20:00.000Z',
      reason: 'Independent prereg-reviewer review before outcome read: fixed inherited USD-only outcome discount-rate wording, removed stale independence/gate metadata, renamed Financials sector label to modelDomain and added construct-fit limitation.',
      outcomeReadAtAmendment: null,
      discountRateFix: 'Outcome rate now explicitly the per-row frozen v3-current.inputs.discountRate stored in outcomeDiscountRatePct; candidate v4 rate stored separately, not substituted.',
      gatesUnchanged: false,
      substantiveGateThresholdsUnchanged: true,
      gateFieldChanges: ['removed unused inherited minimumSubgroupSize=2 and maximumSubgroupRegression from the scoped gate view; stage3 minimumSectorSignals=5 and all substantive thresholds unchanged'],
      membershipUnchanged: true,
    },
    ledger: { file: GLOBAL_LEDGER_PATH, sha256: sha256Text(ledgerText), rows: ledger.rows.length },
    scope: ledger.scope,
    relationshipToPrior: {
      oldFullCohortRegistrationId: 'v4-current-candidate-prospective-2026-12-25',
      oldResidualRegistrationId: 'v4-residual-income-prospective-2026-12-25',
      bothSupersededByPolicyHash: POLICY_V4_HASH,
      noRescoringOfOldRegistrations: true,
      priorLedgersUnchanged: true,
    },
    independence,
    gates,
    grouping: { field: 'modelDomain', value: 'residual-income-financial-model-domain', singleDomainOnly: true, note: 'Not an SEC SIC sector classification; includes a refused non-financial biotechnology row. Stage3 is a single-domain test and cannot support cross-industry claims.' },
    outcome: {
      ...base.outcome,
      priceRule: 'the frozen unadjusted entry quote in this 95-row ledger: v4.price and v4.priceDate (identical to v3.price and v3.priceDate for all 95 rows)',
      discountRateDefinition: 'Frozen per-row outcome discount rate = v3-current.inputs.discountRate for the same security (the canonical frozen-v3 policyDiscountRate common to both arms, fixed across the ten-year horizon). It is not a literal DGS10 lookup: the frozen row values are stored in every ledger row as outcomeDiscountRatePct. Distribution: CNY 14 rows at 10.00 (CNY 1.5054% yield floored at 10%), USD/HKD 78 rows at 11.00, 3 refused rows null. Separately, the candidate own-v4 policy discountRate is stored as candidatePolicyDiscountRatePct for audit and is NOT the outcome discount rate.',
      discountRateBinding: { outcomeField: 'outcomeDiscountRatePct', outcomeCounts: tally('outcomeDiscountRatePct'), candidateField: 'candidatePolicyDiscountRatePct', candidateCounts: tally('candidatePolicyDiscountRatePct'), source: 'v3-current.inputs.discountRate for outcome; v4.inputs.discountRate stored separately' },
      constructFitLimitation: 'The inherited ten-year safety-margin outcome uses first-as-filed CFO minus capex per fixed entry share. That is an owner-earnings style cash construct, not a residual-income bank/insurer earnings realization. It is frozen as the only outcome for this registration; it may be a weak fit and must not be redefined after outcomes are seen.',
      capexMapping: {
        version: 'v4-residual-income-financial-capex-v3-ally-nly-one-issuer-extensions',
        at: '2026-12-28T01:34:17.000Z',
        status: 'post-hoc-outcome-unseen-financial-specific-definition-extensions-two-one-issuers',
        included: ['NYSE:ALLY', 'NYSE:NLY'],
        baseTwentyOne: 'The existing 21 non-US candidate derived series use same-issuer A-share gross CONSTRUCT_LONG_ASSET capex from the post-reform cash-per-share evidence and are unchanged by this amendment.',
        ally: {
          symbol: 'NYSE:ALLY',
          capexDefinition: 'cash purchases of operating lease assets (vehicle fleet): filing line Purchases of operating lease assets; us-gaap:PaymentsToAcquireLeaseReceivables',
          notGenericPropertyPlantEquipment: true,
          ocfConcept: 'us-gaap:NetCashProvidedByUsedInOperatingActivities',
          firstFiledRule: 'For each fiscal year 2016-2025 use the first-filed annual 10-K value. FY2016 capex is absent from companyfacts and is taken from the original FY2016 10-K investing line; FY2017 and FY2018 capex are taken from the original FY2017/FY2018 10-K filings, not the later FY2019 comparative fact.',
          specialCapexSources: {
            '2016': 'FY2016 10-K accession 0000040729-17-000067 filed 2017-02-27: Purchases of operating lease assets 3,274 USD m',
            '2017': 'FY2017 10-K accession 0000040729-18-000035 filed 2018-02-21: Purchases of operating lease assets 4,052 USD m',
            '2018': 'FY2018 10-K accession 0000040729-19-000010 filed 2019-02-20: Purchases of operating lease assets 3,709 USD m',
          },
          entryShares: 300017687,
          entrySharesDate: '2026-10-29',
          entrySharesFiled: '2026-11-02',
          entrySharesSource: 'dei:EntityCommonStockSharesOutstanding, latest pre-decision 10-Q accn 0000040729-26-000023',
          perShareCurrency: 'USD',
          perShareToQuoteFx: 1,
          formula: 'round4(rawOCF USD / fixed entryShares), round4(abs(rawCapex USD) / fixed entryShares), round4(rawOCF/entryShares - abs(rawCapex)/entryShares) from unrounded numerator; no zero fill/substitution',
          evidence: 'docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json and scripts/research/v4-evidence/v4-residual-income-ally-sec-first-filed-cashfacts-2026-12-26.json',
        },
        nly: {
          symbol: 'NYSE:NLY',
          capexDefinition: 'gross cash purchases of direct mortgage servicing rights (MSR): us-gaap:PaymentsToAcquireMortgageServicingRightsMSR; investing cash-flow caption Payments on purchases of MSR',
          notGenericPropertyPlantEquipment: true,
          longLivedOperatingAsset: 'MSR is a long-lived contractual servicing asset in NLY Mortgage Servicing Rights segment (one of its reportable segments).',
          ocfConcepts: 'FY2016 original 10-K: NetCashProvidedByUsedInOperatingActivitiesContinuingOperations; FY2017-2025: NetCashProvidedByUsedInOperatingActivities; first-filed annual values.',
          firstFiledOcfValuesMillionsUSD: { '2016': 6855.863, '2017': 6932.239, '2018': 2622.018, '2019': -1199.557, '2020': 527.967, '2021': 3076.839, '2022': 5372.411, '2023': 2367.203, '2024': 3310.659, '2025': 692.911 },
          firstFiledCapexValuesMillionsUSD: { '2016': 174.167, '2017': 11.493, '2018': 0.381, '2019': 0, '2020': 0, '2021': 473.035, '2022': 1009.349, '2023': 396.806, '2024': 863.117, '2025': 882.834 },
          ocfRestatementWarning: 'FY2016/FY2017 first-filed OCF was 6,855.863 / 6,932.239 USDm (FY2016 original continuing-operations tag for 2016); later FY2018/FY2019 10-K comparatives restated those to 1,580.863 / 1,632.239 after ASU 2016-15 reclassification. This registration uses first-filed values per outcomeVersion and 2016/17 are not comparable to later years.',
          scopeIncluded: 'gross cash purchases of direct MSR only; sales proceeds separate, not netted',
          scopeExcluded: ['Payments on purchases of interests in MSR FY2025 32.24m: separate asset class and separate investing line, agreements for net servicing cash flows, not direct MSR/servicing right; direct-MSR-only definition excludes it (including it would raise FY2025 capex/share 1.1205→1.1614 and FCF -0.2411→-0.2820)', 'noncash MSR Transfers FY2025 28.072m; sales; and MSRs acquired via FY2016 Hatteras and FY2018 MTGE business combinations (corporate acquisitions)'],
          entryShares: 787862972,
          entrySharesDate: '2026-10-23',
          entrySharesFiled: '2026-10-28',
          entrySharesSource: 'dei:EntityCommonStockSharesOutstanding, latest pre-decision 10-Q accn 0001043219-26-000083',
          perShareCurrency: 'USD',
          perShareToQuoteFx: 1,
          formula: 'round4(rawOCF USD / fixed entryShares), round4(abs(rawCapex USD) / fixed entryShares), round4(rawOCF/entryShares - abs(rawCapex)/entryShares) from unrounded numerator',
          evidence: 'docs/evidence/v4-residual-income-nly-cash-provisional-2026-12-28.json and scripts/research/v4-evidence/v4-residual-income-nly-sec-first-filed-cashfacts-2026-12-28.json',
        },
        notComparableToBase: 'ALLY capex is operating-lease fleet purchases and NLY capex is direct MSR cash purchases, not generic property/equipment capex and not directly comparable to the 21 A/H CONSTRUCT_LONG_ASSET series. Both are post-hoc outcome-unseen one-issuer definition extensions.',
        rejectedFromPrimary: { symbol: 'NYSE:WAL', reason: 'The only WAL capex-like amount is us-gaap:PaymentsForProceedsFromProductiveAssets, explicitly net of purchases, sales and disposals; using it would compute CFO - purchases + disposal proceeds, not CFO - gross capex. Keep as sensitivity only, not counted.' },
        derivedSeriesCountAfterAmendment: { counted: 23, requiredResolvedOutcomes: 23, shortfall: 0, gatePassed: false, outcomeResolved: 0, note: '23 derived series, not 23 outcome-resolved; no gate passes' },
        unchanged: ['thresholds', '30-signal membership', 'discount-rate binding', 'timing', 'missing-outcome rule', 'confirmatory=false', 'inferenceClass=exploratory-post-hoc', 'publicClaim=research-preview'],
        outcomeWindowNote: '2016-2025 is only a source-depth audit, not the outcome window; the outcome window starts with the first fiscal year ending after the entry priceDate and no outcome has been read.',
      },
    },
    estimand: {
      ...base.estimand,
      primary: 'Within the global residual-income financial submodel only: baseline v3 primaryRate minus candidate symmetricBlend primaryRate among outcome-resolved signals at the one mature read.',
      scope: 'Global residual-income model domain only; do not generalize to the full 1119-row candidate.',
      clusters: 'issuer cluster: eight A/H cross-listed groups share issuerKey; otherwise one symbol per cluster. 95 rows collapse to 87 issuer clusters.',
      claimUpgrade: 'None from this post-hoc exploratory plan. Even if all gates pass, it supports only this scoped analysis after fresh independent review; a validated claim needs new confirmatory evidence.',
    },
    disclosure: {
      postHocScope: true,
      selectedAfterPriorPreReadFailure: true,
      outcomeBlindAtRegistration: true,
      policyChangeBeforeRegistration: 'v4-only HK financial-route evidence changed policyHash to ' + POLICY_V4_HASH,
      claimScope: 'residual-income-financial-global-submodel-only',
      claimUpgrade: 'No immediate claim upgrade. This is selection-conditional exploratory evidence, not alpha-controlled confirmation; it does not alter publicClaim and cannot alone produce validated status.',
      selectionConditional: true,
    },
    excludedClaims: ['full candidate validated', 'all 1119 securities validated', 'old preregistration passed', 'old 71-row residual scope passed'],
    noOutcomeYet: { ...base.noOutcomeYet, awaitingOutcome: ledger.summary.unionSignals, note: 'All 95 global residual-income model rows were frozen from the 2026-12-24 artifact after the policy change before any 2026-12-25 outcome; no outcome has been read.' },
    sectorMap: {
      ...base.sectorMap,
      file: GLOBAL_SECTOR_MAP_PATH,
      definition: 'Single model-domain label residual-income-financial-model-domain for all 95 rows (inputs.model residual), not an SEC SIC sector classification. Includes refused non-financial NASDAQ:IMVT (SIC2836). Stage3 is a single-domain test.',
      pointInTime: false,
      frozenAtRegistration: true,
    },
    audit: { ...base.audit, script: 'scripts/research/v4-residual-income-global-prospective.mjs', writeCommand: 'node scripts/research/v4-residual-income-global-prospective.mjs --write', checkCommand: 'node scripts/research/v4-residual-income-global-prospective.mjs --check' },
  }
}

export function writeGlobal () {
  const ledger = buildGlobalLedger()
  const ledgerText = JSON.stringify(ledger, null, 2) + '\n'
  const protocol = buildGlobalProtocol(ledgerText)
  const protocolText = JSON.stringify(protocol, null, 2) + '\n'
  writeFileSync(resolve(ROOT, GLOBAL_SECTOR_MAP_PATH) + '.tmp', JSON.stringify(buildGlobalSectorMap(), null, 2) + '\n')
  renameSync(resolve(ROOT, GLOBAL_SECTOR_MAP_PATH) + '.tmp', resolve(ROOT, GLOBAL_SECTOR_MAP_PATH))
  writeFileSync(resolve(ROOT, GLOBAL_LEDGER_PATH) + '.tmp', ledgerText)
  renameSync(resolve(ROOT, GLOBAL_LEDGER_PATH) + '.tmp', resolve(ROOT, GLOBAL_LEDGER_PATH))
  writeFileSync(resolve(ROOT, GLOBAL_PROTOCOL_PATH) + '.tmp', protocolText)
  renameSync(resolve(ROOT, GLOBAL_PROTOCOL_PATH) + '.tmp', resolve(ROOT, GLOBAL_PROTOCOL_PATH))
  return { ledger, protocol }
}

export function checkGlobal () {
  const ledgerText = readText(GLOBAL_LEDGER_PATH)
  const protocolText = readText(GLOBAL_PROTOCOL_PATH)
  const sectorText = readText(GLOBAL_SECTOR_MAP_PATH)
  const ledger = JSON.parse(ledgerText)
  const protocol = JSON.parse(protocolText)
  if (protocol.candidate.policySha256 !== POLICY_V4_HASH) throw Error('Global residual-income protocol candidate policy hash is stale')
  if (protocol.protocol.baseProtocolHash !== v4ResearchProtocolHash()) throw Error('Global residual-income protocol base hash is stale')
  if (protocol.ledger.sha256 !== sha256Text(ledgerText)) throw Error('Global residual-income protocol ledger hash mismatch')
  if (protocol.status !== 'pre-registered-exploratory-awaiting-outcomes' || !protocol.preReadGate.passed) throw Error('Global residual-income preregistration is not pre-read passing')
  if (protocol.confirmatory !== false || protocol.inferenceClass !== 'exploratory-post-hoc') throw Error('Global residual-income preregistration must stay explicitly non-confirmatory')
  if (protocol.sectorMap.sha256 !== sha256Text(sectorText)) throw Error('Global residual-income sector map hash mismatch')
  const currentV4Sha256 = sha256Text(readText(V4_PATH))
  if (ledger.sources.v4.sha256 !== currentV4Sha256) {
    if (ledger.sources.v4.policyHash !== POLICY_V4_HASH) throw Error('Global residual-income frozen policy hash differs from the current policy')
    return {
      ok: true,
      registrationId: GLOBAL_REGISTRATION_ID,
      status: protocol.status,
      summary: ledger.summary,
      preReadGate: protocol.preReadGate,
      sourceArtifactChanged: true,
      frozenV4Sha256: ledger.sources.v4.sha256,
      currentV4Sha256,
    }
  }
  if (ledgerText !== JSON.stringify(buildGlobalLedger(), null, 2) + '\n') throw Error('Global residual-income ledger differs from deterministic rebuild')
  if (protocolText !== JSON.stringify(buildGlobalProtocol(ledgerText), null, 2) + '\n') throw Error('Global residual-income protocol differs from deterministic rebuild')
  if (sectorText !== JSON.stringify(buildGlobalSectorMap(), null, 2) + '\n') throw Error('Global residual-income sector map differs from deterministic rebuild')
  return { ok: true, registrationId: GLOBAL_REGISTRATION_ID, status: protocol.status, summary: ledger.summary, preReadGate: protocol.preReadGate, sourceArtifactChanged: false, frozenV4Sha256: ledger.sources.v4.sha256 }
}

if (process.argv[1] && process.argv[1].endsWith('v4-residual-income-global-prospective.mjs')) {
  if (process.argv.includes('--write')) {
    const { ledger, protocol } = writeGlobal()
    console.log(JSON.stringify({ wrote: GLOBAL_LEDGER_PATH, protocol: GLOBAL_PROTOCOL_PATH, status: protocol.status, summary: ledger.summary, preReadGate: protocol.preReadGate }, null, 2))
  } else if (process.argv.includes('--check')) {
    console.log(JSON.stringify(checkGlobal(), null, 2))
  } else {
    console.error('Use --write or --check')
    process.exitCode = 2
  }
}
