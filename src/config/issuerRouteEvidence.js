// B1 candidate: primary-source issuer/business/model evidence, kept separate
// from the v4 policy hash. It is a shadow resolver until a new policy version
// carries it into publication with independent review.

const sec = (path) => 'https://www.sec.gov/Archives/edgar/data/' + path
const filing = (fields) => Object.freeze({ type: 'sec-filing', ...fields })
const sic = (cik, code, description) => Object.freeze({
  type: 'sec-submissions',
  url: 'https://data.sec.gov/submissions/CIK' + String(cik).padStart(10, '0') + '.json',
  excerpt: 'SIC ' + code + ' ' + description,
})

// Each decision is an explicit candidate. `modelApplicability` is not inferred
// from provider columns or from the old artifact route.
export const ISSUER_ROUTE_EVIDENCE = Object.freeze({
  'NASDAQ:BPOP': Object.freeze({
    id: 'B1-BPOP-2026-12-30', symbol: 'NASDAQ:BPOP', issuer: 'Popular, Inc.', cik: '0000763901', ticker: 'BPOP',
    business: { category: 'bank-holding-company', financial: true, description: 'Diversified financial holding company providing retail, mortgage and commercial banking through Banco Popular de Puerto Rico.' },
    model: { route: 'residual-income', applicability: 'verified', rationale: 'Bank holding company; the financial-institution residual-income route applies (subject to B2 equity inputs).' },
    sources: Object.freeze([
      filing({ form: '10-Q', periodEnd: '2026-09-30', filedAt: '2026-11-09', accession: '0000763901-26-000025', url: sec('763901/000076390126000025/bpop-20260930.htm'), excerpt: 'Popular, Inc. ... is a diversified, publicly owned financial holding company subject to the supervision and regulation of the Board of Governors of the Federal Reserve System. ... In Puerto Rico, the Corporation provides retail, mortgage and commercial banking services, as well as auto and equipment leasing and financing through its principal banking subsidiary, Banco Popular de Puerto Rico ... broker-dealer and insurance services through specialized subsidiaries.' }),
      sic('763901', '6022', 'State Commercial Banks'),
    ]),
    availableAt: '2026-11-09', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NASDAQ:WTFC': Object.freeze({
    id: 'B1-WTFC-2026-12-30', symbol: 'NASDAQ:WTFC', issuer: 'Wintrust Financial Corporation', cik: '0001015328', ticker: 'WTFC',
    business: { category: 'bank-holding-company', financial: true, description: 'Financial holding company and bank holding company operating community banks.' },
    model: { route: 'residual-income', applicability: 'verified', rationale: 'Bank holding company; financial-institution residual-income route applies (equity input verification remains B2).' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-26', accession: '0001015328-26-000007', url: sec('1015328/000101532826000007/wtfc-20251231.htm'), excerpt: 'Wintrust Financial Corporation ... is a financial holding company ... We provide community-oriented, personal and commercial banking services ... The Company is a bank holding company under the Bank Holding Company Act of 1956, as amended (the “BHC Act”), subject to regulation, supervision, and examination by the Federal Reserve.' }),
      sic('1015328', '6022', 'State Commercial Banks'),
    ]),
    availableAt: '2026-02-26', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NYSE:RJF': Object.freeze({
    id: 'B1-RJF-2026-12-30', symbol: 'NYSE:RJF', issuer: 'Raymond James Financial, Inc.', cik: '0000720005', ticker: 'RJF',
    business: { category: 'securities-broker-bank-holding-company', financial: true, description: 'Diversified financial services firm and bank/financial holding company with securities brokerage and capital markets businesses.' },
    model: { route: 'residual-income', applicability: 'verified', rationale: 'Securities broker and bank holding company; financial-institution residual-income route applies (equity input verification remains B2).' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2026-09-30', filedAt: '2026-11-24', accession: '0000720005-26-000086', url: sec('720005/000072000526000086/rjf-20260930.htm'), excerpt: 'Raymond James Financial, Inc. ... is a leading diversified financial services company providing private client group, capital markets, asset management, banking and other services ... As a bank holding company (“BHC”) and financial holding company (“FHC”), RJF is subject to supervision, examination and regulation by the Board of Governors of the Federal Reserve System (“the Fed”).' }),
      sic('720005', '6211', 'Security Brokers, Dealers & Flotation Companies'),
    ]),
    availableAt: '2026-11-24', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NASDAQ:UBSI': Object.freeze({
    id: 'B1-UBSI-2026-12-30', symbol: 'NASDAQ:UBSI', issuer: 'United Bankshares, Inc.', cik: '0000729986', ticker: 'UBSI',
    business: { category: 'bank-holding-company', financial: true, description: 'Financial holding company whose banking subsidiary offers commercial and retail banking.' },
    model: { route: 'residual-income', applicability: 'verified', rationale: 'Bank holding company; financial-institution residual-income route applies (equity input verification remains B2).' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-27', accession: '0001193125-26-081470', url: sec('729986/000119312526081470/d90970d10k.htm'), excerpt: 'United Bankshares, Inc. (“United,” “we,” “us,” “our,” or the “Company”) is a West Virginia corporation registered as a financial holding company pursuant to the Bank Holding Company Act of 1956, as amended. ... United Bank offers a full range of commercial and retail banking services and products.' }),
      sic('729986', '6022', 'State Commercial Banks'),
    ]),
    availableAt: '2026-02-27', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NASDAQ:IBKR': Object.freeze({
    id: 'B1-IBKR-2026-12-30', symbol: 'NASDAQ:IBKR', issuer: 'Interactive Brokers Group, Inc.', cik: '0001381197', ticker: 'IBKR',
    business: { category: 'securities-broker', financial: true, description: 'Automated global brokerage platform and market maker; listed Class A common stock of IBG, Inc.' },
    model: { route: 'residual-income', applicability: 'verified', rationale: 'Securities broker; financial-institution residual-income route applies. B2 separately determines parent common equity and share scope.' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-27', accession: '0001381197-26-000062', url: sec('1381197/000138119726000062/ibkr-20251231.htm'), excerpt: 'our position as a leading global automated brokerage platform serving individual and institutional customers worldwide.' }),
      sic('1381197', '6211', 'Security Brokers, Dealers & Flotation Companies'),
    ]),
    availableAt: '2026-02-27', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NYSE:ELV': Object.freeze({
    id: 'B1-ELV-2026-12-30', symbol: 'NYSE:ELV', issuer: 'Elevance Health, Inc.', cik: '0001156039', ticker: 'ELV',
    business: { category: 'health-insurance-carrier', financial: true, description: 'Health insurer and managed-care company; risk-based premiums and administrative fees.' },
    model: { route: 'residual-income', applicability: 'pending', rationale: 'Insurance carrier is within the financial family, but the health-insurance submodel applicability has not been verified; do not publish a default point estimate until B1/B2 decide it.' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-06', accession: '0001156039-26-000013', url: sec('1156039/000115603926000013/elv-20251231.htm'), excerpt: 'We are one of the largest health insurers in the United States in terms of medical membership, serving approximately 45.2 million medical members through our affiliated health plans as of December 31, 2025. ... Across these markets, we generate revenue through risk-based premiums, administrative fees from self-funded employers and pharmacy and health service fees through our Carelon businesses.' }),
      sic('1156039', '6324', 'Hospital & Medical Service Plans'),
    ]),
    availableAt: '2026-02-06', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NYSE:VICI': Object.freeze({
    id: 'B1-VICI-2026-12-30', symbol: 'NYSE:VICI', issuer: 'VICI Properties Inc.', cik: '0001705696', ticker: 'VICI',
    business: { category: 'equity-reit', financial: false, description: 'Equity REIT owning gaming, hospitality and experiential properties under long-term triple-net leases.' },
    model: { route: 'industry-model-pending', applicability: 'pending', rationale: 'Equity REIT; the policy treats REITs as a pending industry model. No owner-model point estimate until the REIT model question is resolved.' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-25', accession: '0001705696-26-000034', url: sec('1705696/000170569626000034/vici-20251231.htm'), excerpt: 'VICI is a real estate investment trust (“REIT”) that is the sole owner of VICI Properties GP LLC, the sole general partner of VICI LP. ... We are a Maryland corporation that is primarily engaged in the business of owning and acquiring gaming, hospitality, wellness, entertainment and leisure destinations, subject to long-term triple net leases. ... As of December 31, 2025, we own 93 experiential assets across a geographically diverse portfolio consisting of 54 gaming properties and 39 other experiential properties across the United States and Canada ...' }),
      sic('1705696', '6798', 'Real Estate Investment Trusts'),
    ]),
    availableAt: '2026-02-25', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NYSE:ELS': Object.freeze({
    id: 'B1-ELS-2026-12-30', symbol: 'NYSE:ELS', issuer: 'Equity LifeStyle Properties, Inc.', cik: '0000895417', ticker: 'ELS',
    business: { category: 'equity-reit', financial: false, description: 'Equity REIT owning land leased to manufactured-home and RV site customers.' },
    model: { route: 'industry-model-pending', applicability: 'pending', rationale: 'Equity REIT; the policy treats REITs as a pending industry model. No owner-model point estimate until the REIT model question is resolved.' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-18', accession: '0001628280-26-008722', url: sec('895417/000162828026008722/els-20251231.htm'), excerpt: 'Commencing with our taxable year ended December 31, 1993, we have elected to be taxed as a REIT ... We have a unique business model where we own the land which we lease to customers who own manufactured homes and cottages, RVs and/or boats ...' }),
      sic('895417', '6798', 'Real Estate Investment Trusts'),
    ]),
    availableAt: '2026-02-18', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NASDAQ:CME': Object.freeze({
    id: 'B1-CME-2026-12-30', symbol: 'NASDAQ:CME', issuer: 'CME Group Inc.', cik: '0001156375', ticker: 'CME',
    business: { category: 'derivatives-exchange-clearing', financial: false, description: 'Operates a derivatives marketplace and clearing house; fee-based market infrastructure rather than a bank, insurer or securities broker balance sheet.' },
    model: { route: 'owner-funding-consistent', applicability: 'verified', rationale: 'Primary business is an exchange/clearing platform, not a financial intermediary; owner-funding-consistent route retained.' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-26', accession: '0001156375-26-000009', url: sec('1156375/000115637526000009/cme-20251231.htm'), excerpt: 'Our integrated clearing function is designed to ensure the safety and the soundness of our derivatives markets by serving as the counterparty to every trade, becoming the buyer to each seller and the seller to each buyer, and limiting counterparty credit risk. ... The majority of clearing and transaction fees received from clearing firms represents charges for trades executed and cleared on behalf of their customers.' }),
      sic('1156375', '6200', 'Security & Commodity Brokers, Dealers, Exchanges & Services'),
    ]),
    availableAt: '2026-02-26', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NASDAQ:TW': Object.freeze({
    id: 'B1-TW-2026-12-30', symbol: 'NASDAQ:TW', issuer: 'Tradeweb Markets Inc.', cik: '0001758730', ticker: 'TW',
    business: { category: 'electronic-trading-platform', financial: false, description: 'Operates electronic marketplaces across rates, credit, equities and money markets.' },
    model: { route: 'owner-funding-consistent', applicability: 'verified', rationale: 'Primary business is an electronic marketplace platform, not a balance-sheet financial institution; owner path retained.' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-05', accession: '0001758730-26-000015', url: sec('1758730/000175873026000015/tw-20251231.htm'), excerpt: 'We are a leader in building and operating electronic marketplaces for our global network of clients across the financial ecosystem.' }),
      sic('1758730', '6200', 'Security & Commodity Brokers, Dealers, Exchanges & Services'),
    ]),
    availableAt: '2026-02-05', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
  'NYSE:TPL': Object.freeze({
    id: 'B1-TPL-2026-12-30', symbol: 'NYSE:TPL', issuer: 'Texas Pacific Land Corporation', cik: '0001811074', ticker: 'TPL',
    business: { category: 'land-and-oil-gas-royalty', financial: false, description: 'Owns land and oil and gas royalty interests; land and resource royalty business.' },
    model: { route: 'owner-funding-consistent', applicability: 'verified', rationale: 'Land and royalty operating business; the broad holding-investment SIC does not make it a financial intermediary. Owner path retained.' },
    sources: Object.freeze([
      filing({ form: '10-K', periodEnd: '2025-12-31', filedAt: '2026-02-18', accession: '0001811074-26-000018', url: sec('1811074/000181107426000018/tpl-20251231.htm'), excerpt: 'one of the largest landowners in the State of Texas with approximately 882,000 surface acres of land, principally concentrated in the Permian Basin. Additionally, we own a 1/128th nonparticipating perpetual oil and gas royalty interest ... under approximately 85,000 acres of land ...' }),
      sic('1811074', '6792', 'Oil Royalty Traders'),
    ]),
    availableAt: '2026-02-18', reviewedAt: '2026-12-30', reviewStatus: 'candidate-primary-source-reviewed',
  }),
})

export const ISSUER_ROUTE_EVIDENCE_SYMBOLS = Object.freeze(Object.keys(ISSUER_ROUTE_EVIDENCE))

export function issuerRouteEvidence (symbol) {
  return ISSUER_ROUTE_EVIDENCE[symbol] || null
}
