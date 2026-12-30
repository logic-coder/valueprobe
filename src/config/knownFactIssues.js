// Known fact errors found in the 2026-12-29 review of release 36c005f9.
// These records are publication facts, not model inputs: the model code keeps
// its published policy and historical replays unchanged, while every current
// public route withdraws the affected numbers until a source-verified rebuild
// has been independently recomputed.
//
// Each record cites the primary SEC filing used in the review and the affected
// fields. `status` is deliberately not a model status: a withheld record is
// published as refused and carries `withheld` in the artifact, delivery views
// and client gate.

export const PUBLICATION_ISOLATION_BASELINE = Object.freeze({
  commit: '36c005f99b4d1c8361860bbb29ee95a6f62715f6',
  batch: 'c99f1480f3046715f38349378596d53f7444b1719675019c1c31e6680f82dd03',
  policyVersion: 'v4',
  policyHash: '04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4',
  generatedAt: '2026-12-29',
})

const affectedOutcomeFields = Object.freeze([
  'value', 'band', 'extendedBand', 'cash', 'terminalShare',
  'marginOfSafety', 'scenarioMarginOfSafety', 'inputs.tangibleBook',
  'inputs.eps', 'inputs.base', 'inputs.growth', 'inputs.growthRequested',
  'inputs.discountRate', 'inputs.valuationPath', 'inputs.fundingRoe',
  'inputs.fundingRoeScenarios', 'inputs.levelRoe', 'inputs.valueDrivers',
  'inputs.ownerCashBridge', 'inputs.ownerCashCapexEnvelope',
  'inputs.costOfEquityDiagnostic', 'inputs.costOfEquityTriangulation',
  'inputs.pointEstimateAllowed', 'inputs.comparability',
  'shareBasis', 'trialDefaults', 'stress', 'reverse', 'sensitivity',
  'charts', 'history', 'quote_reverse', 'pe', 'pb',
])

const sec = (path) => 'https://www.sec.gov/Archives/edgar/data/' + path

export const KNOWN_FACT_ISSUES = Object.freeze({
  'NASDAQ:BPOP': Object.freeze({
    id: 'BPOP-ROUTE-2026-12-29',
    symbol: 'NASDAQ:BPOP',
    issuer: 'Popular, Inc.',
    cik: '0000763901',
    category: 'routing',
    status: 'withheld-pending-source-rebuild',
    discoveredAt: '2026-12-29',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_route_bank',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'owner-funding-consistent (ordinary company)',
    expectedRoute: 'residual-income (bank holding company)',
    sic: '6022 State Commercial Banks',
    relatedListings: Object.freeze(['BPOP', 'BPOPO', 'BPOPM']),
    relatedListingsNote: 'BPOP is the common stock; BPOPO and BPOPM are preferred/trust securities of the same issuer.',
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-Q, quarter ended 2026-09-30 (filed 2026-11-09)',
        accession: '0000763901-26-000025',
        url: sec('763901/000076390126000025/bpop-20260930.htm'),
        excerpt: 'Popular, Inc. is a diversified, publicly owned financial holding company subject to the supervision and regulation of the Board of Governors of the Federal Reserve System. In Puerto Rico, the Corporation provides retail, mortgage and commercial banking services ... through its principal banking subsidiary, Banco Popular de Puerto Rico (BPPR).',
      }),
      Object.freeze({
        label: 'SEC submissions: SIC 6022 State Commercial Banks',
        url: 'https://data.sec.gov/submissions/CIK0000763901.json',
        excerpt: 'SIC 6022 State Commercial Banks; tickers BPOP, BPOPO, BPOPM.',
      }),
    ]),
    pending: 'Rebuild the route with bank evidence, then reconcile ordinary-company EPS and tangible book inputs and independently recompute before any value is restored.',
  }),
  'NASDAQ:WTFC': Object.freeze({
    id: 'WTFC-ROUTE-2026-12-29',
    symbol: 'NASDAQ:WTFC',
    issuer: 'Wintrust Financial Corporation',
    cik: '0001015328',
    category: 'routing',
    status: 'withheld-pending-source-rebuild',
    discoveredAt: '2026-12-29',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_route_bank',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'owner-funding-consistent (ordinary company)',
    expectedRoute: 'residual-income (bank holding company)',
    sic: '6022 State Commercial Banks',
    relatedListings: Object.freeze(['WTFC', 'WTFCN']),
    relatedListingsNote: 'WTFCN is a depositary share series of the same issuer; it is not a second common equity claim.',
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-K, fiscal year ended 2025-12-31 (filed 2026-02-26)',
        accession: '0001015328-26-000007',
        url: sec('1015328/000101532826000007/wtfc-20251231.htm'),
        excerpt: 'Wintrust Financial Corporation ... is a financial holding company based in Rosemont, Illinois, with total assets of approximately $71.1 billion as of December 31, 2025. We provide community-oriented, personal and commercial banking services ... through our sixteen wholly-owned-banking subsidiaries ... The Company is a bank holding company under the Bank Holding Company Act of 1956.',
      }),
      Object.freeze({
        label: 'SEC submissions: SIC 6022 State Commercial Banks',
        url: 'https://data.sec.gov/submissions/CIK0001015328.json',
        excerpt: 'SIC 6022 State Commercial Banks; tickers WTFC, WTFCN.',
      }),
    ]),
    pending: 'Rebuild the route with bank evidence, then reconcile ordinary-company EPS and tangible book inputs and independently recompute before any value is restored.',
  }),
  'NYSE:RJF': Object.freeze({
    id: 'RJF-ROUTE-2026-12-29',
    symbol: 'NYSE:RJF',
    issuer: 'Raymond James Financial, Inc.',
    cik: '0000720005',
    category: 'routing',
    status: 'withheld-pending-source-rebuild',
    discoveredAt: '2026-12-29',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_route_broker',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'owner-funding-consistent (ordinary company)',
    expectedRoute: 'residual-income (bank holding company / securities broker)',
    sic: '6211 Security Brokers, Dealers & Flotation Companies',
    relatedListings: Object.freeze(['RJF']),
    relatedListingsNote: 'RJF is the listed common stock; the group also owns banking and securities subsidiaries.',
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-K, fiscal year ended 2026-09-30 (filed 2026-11-24)',
        accession: '0000720005-26-000086',
        url: sec('720005/000072000526000086/rjf-20260930.htm'),
        excerpt: 'Raymond James Financial, Inc. ... is a leading diversified financial services company providing private client group, capital markets, asset management, banking and other services ... As a bank holding company (BHC) and financial holding company (FHC), RJF is subject to supervision, examination and regulation by the Board of Governors of the Federal Reserve System.',
      }),
      Object.freeze({
        label: 'SEC submissions: SIC 6211 Security Brokers, Dealers & Flotation Companies',
        url: 'https://data.sec.gov/submissions/CIK0000720005.json',
        excerpt: 'SIC 6211 Security Brokers, Dealers & Flotation Companies; ticker RJF.',
      }),
    ]),
    pending: 'Rebuild the route with broker/bank evidence, then reconcile ordinary-company EPS and tangible book inputs and independently recompute before any value is restored.',
  }),
  'NASDAQ:UBSI': Object.freeze({
    id: 'UBSI-ROUTE-2026-12-29',
    symbol: 'NASDAQ:UBSI',
    issuer: 'United Bankshares, Inc.',
    cik: '0000729986',
    category: 'routing',
    status: 'withheld-pending-source-rebuild',
    discoveredAt: '2026-12-29',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_route_bank',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'owner-funding-consistent (ordinary company)',
    expectedRoute: 'residual-income (bank holding company)',
    sic: '6022 State Commercial Banks',
    relatedListings: Object.freeze(['UBSI']),
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-K, fiscal year ended 2025-12-31 (filed 2026-02-27)',
        accession: '0001193125-26-081470',
        url: sec('729986/000119312526081470/d90970d10k.htm'),
        excerpt: 'United Bankshares, Inc. ... is a West Virginia corporation registered as a financial holding company pursuant to the Bank Holding Company Act of 1956 ... United has one banking subsidiary ... United Bank offers a full range of commercial and retail banking services.',
      }),
      Object.freeze({
        label: 'SEC submissions: SIC 6022 State Commercial Banks',
        url: 'https://data.sec.gov/submissions/CIK0000729986.json',
        excerpt: 'SIC 6022 State Commercial Banks; ticker UBSI.',
      }),
    ]),
    pending: 'Rebuild the route with bank evidence, then reconcile ordinary-company EPS and tangible book inputs and independently recompute before any value is restored.',
  }),
  'NASDAQ:IBKR': Object.freeze({
    id: 'IBKR-EQUITY-2026-12-29',
    symbol: 'NASDAQ:IBKR',
    issuer: 'Interactive Brokers Group, Inc.',
    cik: '0001381197',
    category: 'equity-scope',
    status: 'withheld-pending-source-rebuild',
    discoveredAt: '2026-12-29',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_equity_scope',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'residual-income (financial route already selected)',
    expectedRoute: 'residual-income with a parent-common-equity bridge',
    sic: '6211 Security Brokers, Dealers & Flotation Companies',
    sourceFacts: Object.freeze({
      periodEnd: '2025-12-31',
      unit: 'USD millions unless stated',
      totalStockholdersEquity: 5363,
      noncontrollingInterests: 15109,
      totalEquity: 20472,
      intangibleAssetsNet: 52,
      netIncomeAvailableForCommon: 984,
      netIncomeAttributableToNoncontrollingInterests: 3373,
      basicWeightedAverageShares: 440931909,
      dilutedWeightedAverageShares: 443859546,
      classASharesOutstanding: 445439458,
      classBSharesOutstanding: 400,
      sharesOutstandingAsOf: '2026-02-23',
    }),
    relatedListings: Object.freeze(['IBKR']),
    relatedListingsNote: 'IBKR Class A common stock is the listed security. Class B common stock and IBG LLC units are not the same per-share claim; NCI scope must be reconciled before publishing a per-share number.',
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-K, fiscal year ended 2025-12-31 (filed 2026-02-27)',
        accession: '0001381197-26-000062',
        url: sec('1381197/000138119726000062/ibkr-20251231.htm'),
        excerpt: 'Consolidated statements of financial condition: Total stockholders\u2019 equity $5,363 million; Noncontrolling interests $15,109 million; Total equity $20,472 million (December 31, 2025). Net income available for common stockholders $984 million; net income attributable to noncontrolling interests $3,373 million. Intangible assets, net $52 million.',
      }),
      Object.freeze({
        label: 'SEC Form 10-K cover and equity note: share basis and exchange rights',
        accession: '0001381197-26-000062',
        url: sec('1381197/000138119726000062/ibkr-20251231.htm'),
        excerpt: 'As of February 23, 2026, 445,439,458 shares of Class A common stock and 400 shares of Class B common stock were outstanding. The noncontrolling interests in IBG LLC attributable to Holdings are reported as a component of Total equity. Basic weighted-average common shares outstanding were 440,931,909 in 2025.',
      }),
    ]),
    pending: 'Reconcile the listed holder\u2019s parent common equity, NCI, exchange rights, intangibles and period-end share denominator, then independently recompute before any value is restored.',
  }),
  'NYSE:ELV': Object.freeze({
    id: 'ELV-ROUTE-2026-12-30',
    symbol: 'NYSE:ELV',
    issuer: 'Elevance Health, Inc.',
    cik: '0001156039',
    category: 'routing',
    status: 'withheld-pending-source-rebuild',
    discoveredAt: '2026-12-30',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_route_insurance',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'owner-funding-consistent (ordinary company)',
    expectedRoute: 'financial / insurance-carrier route; model applicability to confirm',
    sic: '6324 Hospital & Medical Service Plans',
    relatedListings: Object.freeze(['ELV']),
    relatedListingsNote: 'ELV is the listed common stock of the health insurer.',
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-K, fiscal year ended 2025-12-31 (filed 2026-02-06)',
        accession: '0001156039-26-000013',
        url: sec('1156039/000115603926000013/elv-20251231.htm'),
        excerpt: 'We are one of the largest health insurers in the United States in terms of medical membership, serving approximately 45.2 million medical members through our affiliated health plans as of December 31, 2025. We offer a broad spectrum of network-based managed care risk-based plans ... we generate revenue through risk-based premiums ... and through our Carelon businesses. ... subordinated surplus notes issued by one of our insurance subsidiaries.',
      }),
      Object.freeze({
        label: 'SEC submissions: SIC 6324 Hospital & Medical Service Plans',
        url: 'https://data.sec.gov/submissions/CIK0001156039.json',
        excerpt: 'SIC 6324 Hospital & Medical Service Plans; ticker ELV.',
      }),
    ]),
    pending: 'Confirm whether the health-insurance carrier business is covered by the residual-income financial route, then rebuild with primary-source inputs and independently recompute before any value is restored.',
  }),
  'NYSE:VICI': Object.freeze({
    id: 'VICI-MODEL-2026-12-30',
    symbol: 'NYSE:VICI',
    issuer: 'VICI Properties Inc.',
    cik: '0001705696',
    category: 'model-applicability',
    status: 'withheld-pending-model-evidence',
    discoveredAt: '2026-12-30',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_reit_model',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'owner-funding-consistent (ordinary company)',
    expectedRoute: 'industry-model-pending (equity REIT)',
    sic: '6798 Real Estate Investment Trusts',
    relatedListings: Object.freeze(['VICI']),
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-K, fiscal year ended 2025-12-31 (filed 2026-02-25)',
        accession: '0001705696-26-000034',
        url: sec('1705696/000170569626000034/vici-20251231.htm'),
        excerpt: 'VICI is a real estate investment trust (REIT) ... primarily engaged in the business of owning and acquiring gaming, hospitality, wellness, entertainment and leisure destinations, subject to long-term triple net leases. As of December 31, 2025, we own 93 experiential assets ... 54 gaming properties and 39 other experiential properties ...',
      }),
      Object.freeze({
        label: 'SEC submissions: SIC 6798 Real Estate Investment Trusts',
        url: 'https://data.sec.gov/submissions/CIK0001705696.json',
        excerpt: 'SIC 6798 Real Estate Investment Trusts; ticker VICI.',
      }),
    ]),
    pending: 'Add primary-source REIT industry evidence and decide the applicable REIT model; keep the old ordinary-company point estimate withdrawn until that decision and independent recomputation.',
  }),
  'NYSE:ELS': Object.freeze({
    id: 'ELS-MODEL-2026-12-30',
    symbol: 'NYSE:ELS',
    issuer: 'Equity LifeStyle Properties, Inc.',
    cik: '0000895417',
    category: 'model-applicability',
    status: 'withheld-pending-model-evidence',
    discoveredAt: '2026-12-30',
    recordedAt: '2026-12-30',
    messageKey: 'withheld_reit_model',
    reasonCode: 'KNOWN_FACT_ISSUE_WITHHELD',
    oldRoute: 'owner-funding-consistent (ordinary company)',
    expectedRoute: 'industry-model-pending (equity REIT)',
    sic: '6798 Real Estate Investment Trusts',
    relatedListings: Object.freeze(['ELS']),
    affectedFields: affectedOutcomeFields,
    evidence: Object.freeze([
      Object.freeze({
        label: 'SEC Form 10-K, fiscal year ended 2025-12-31 (filed 2026-02-18)',
        accession: '0001628280-26-008722',
        url: sec('895417/000162828026008722/els-20251231.htm'),
        excerpt: 'Commencing with our taxable year ended December 31, 1993, we have elected to be taxed as a REIT for U.S. federal income tax purposes. We have a unique business model where we own the land which we lease to customers who own manufactured homes and cottages, RVs and/or boats either on a long-term or short-term basis. ... Compared to other types of real estate companies, our business model is characterized by low maintenance costs and low customer turnover costs.',
      }),
      Object.freeze({
        label: 'SEC submissions: SIC 6798 Real Estate Investment Trusts',
        url: 'https://data.sec.gov/submissions/CIK0000895417.json',
        excerpt: 'SIC 6798 Real Estate Investment Trusts; ticker ELS.',
      }),
    ]),
    pending: 'Add primary-source REIT industry evidence and decide the applicable REIT model; keep the old ordinary-company point estimate withdrawn until that decision and independent recomputation.',
  }),
})

export const KNOWN_FACT_ISSUE_SYMBOLS = Object.freeze(Object.keys(KNOWN_FACT_ISSUES))

export function knownFactIssue (symbol) {
  return KNOWN_FACT_ISSUES[symbol] || null
}

export function isKnownFactIssue (symbol) {
  return Boolean(knownFactIssue(symbol))
}

export function publicWithholdingRecord (issue) {
  if (!issue) return null
  return {
    issueId: issue.id,
    category: issue.category,
    status: 'withheld',
    messageKey: issue.messageKey,
    reasonCode: issue.reasonCode,
    discoveredAt: issue.discoveredAt,
    affectedFields: issue.affectedFields,
    evidence: issue.evidence.map((item) => ({ label: item.label, url: item.url, filedAt: item.accession || null })),
    pending: issue.pending,
  }
}
