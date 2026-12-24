// Industry evidence for valuation-model routing, keyed by symbol. Missing provider
// columns (operating income, free cash flow) are a data gap, not a business model;
// they never decide the route on their own. Each row cites the filing that states
// the business. Add a row only with a citable source.
export const INDUSTRY_EVIDENCE = Object.freeze({
  // SEC SIC 6798, FY2025 10-K: mortgage REIT (agency MBS / repo financing); interest-spread business, financial route.
  'NASDAQ:AGNC': Object.freeze({ industry: 'mortgage-reit', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1423689/000142368926000043/agnc-20251231.htm' }),
  // SEC SIC 6798, FY2025 10-K: mortgage REIT; interest-spread business, financial route.
  'NYSE:NLY': Object.freeze({ industry: 'mortgage-reit', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1043219/000104321926000013/nly-20251231.htm' }),
  // SEC SIC 6798, FY2025 10-K: equity REIT (operating real-estate owner).
  'NYSE:BRX': Object.freeze({ industry: 'reit', financial: false, source: 'https://www.sec.gov/Archives/edgar/data/1581068/000158106826000007/brx-20251231.htm' }),
  // SEC SIC 6798, FY2025 10-K: equity REIT (operating real-estate owner).
  'NYSE:FR': Object.freeze({ industry: 'reit', financial: false, source: 'https://www.sec.gov/Archives/edgar/data/921825/000092182526000012/fr-20251231.htm' }),
  // SEC SIC 1040 (Gold and Silver Ores), FY2025 40-F: operating gold miner, not a financial institution.
  'NYSE:KGC': Object.freeze({ industry: 'mining', financial: false, source: 'https://www.sec.gov/Archives/edgar/data/701818/000110465926035268/kgc-20251231x40f.htm' }),
  // SEC SIC 6411 (Insurance Agents, Brokers & Service); 10-K 2026-02-27 0001823529-26-000060 primary document.
  'NASDAQ:ACT': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1823529/000182352926000060/act-20251231.htm' }),
  // SEC SIC (blank) (asset-manager filing); 10-K 2026-02-04 0001287750-26-000006 primary document.
  'NASDAQ:ARCC': Object.freeze({ industry: 'financial', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1287750/000128775026000006/arcc-20251231.htm' }),
  // SEC SIC 6021 (National Commercial Banks); 10-K 2026-02-18 0000875357-26-000013 primary document.
  'NASDAQ:BOKF': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/875357/000087535726000013/bokf-20251231.htm' }),
  // SEC SIC 6022 (State Commercial Banks); 10-K 2026-02-24 0000022356-26-000069 primary document.
  'NASDAQ:CBSH': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/22356/000002235626000069/cbsh-20251231.htm' }),
  // SEC SIC 6211 (Security Brokers, Dealers & Flotation Companies); 10-K 2026-02-27 0001381197-26-000062 primary document.
  'NASDAQ:IBKR': Object.freeze({ industry: 'broker', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1381197/000138119726000062/ibkr-20251231.htm' }),
  // SEC SIC 6021 (National Commercial Banks); 10-K 2026-02-26 0001193125-26-076496 primary document.
  'NASDAQ:UMBF': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/101382/000119312526076496/umbf-20251231.htm' }),
  // SEC SIC 6021 (National Commercial Banks); 10-K 2026-02-27 0000714310-26-000017 primary document.
  'NASDAQ:VLY': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/714310/000071431026000017/vly-20251231.htm' }),
  // SEC SIC 6331 (Fire, Marine & Casualty Insurance); 10-K 2026-02-27 0001214816-26-000097 primary document.
  'NYSE:AXS': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1214816/000121481626000097/axs-20251231.htm' }),
  // SEC SIC 6022 (State Commercial Banks); 10-K 2026-02-25 0001390777-26-000033 primary document.
  'NYSE:BNY': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1390777/000139077726000033/bk-20251231.htm' }),
  // SEC SIC 6021 (National Commercial Banks); 10-K 2026-02-24 0000037808-26-000007 primary document.
  'NYSE:FNB': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/37808/000003780826000007/fnb-20251231.htm' }),
  // SEC SIC 6361 (Title Insurance); 10-K 2026-02-26 0001331875-26-000026 primary document.
  'NYSE:FNF': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1331875/000133187526000026/fnf-20251231.htm' }),
  // SEC SIC 6022 (State Commercial Banks); 10-K 2026-02-27 0001331520-26-000051 primary document.
  'NYSE:HOMB': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1331520/000133152026000051/homb-20251231.htm' }),
  // SEC SIC 6311 (Life Insurance); 10-K 2026-02-24 0001822993-26-000022 primary document.
  'NYSE:JXN': Object.freeze({ industry: 'life-insurance', financial: true, life: true, source: 'https://www.sec.gov/Archives/edgar/data/1822993/000182299326000022/jxn-20251231.htm' }),
  // SEC SIC 6311 (Life Insurance); 10-K 2026-02-19 0000059558-26-000016 primary document.
  'NYSE:LNC': Object.freeze({ industry: 'life-insurance', financial: true, life: true, source: 'https://www.sec.gov/Archives/edgar/data/59558/000005955826000016/lnc-20251231.htm' }),
  // SEC SIC 6141 (Personal Credit Institutions); 10-K 2026-02-06 0001584207-26-000008 primary document.
  'NYSE:OMF': Object.freeze({ industry: 'consumer-finance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1584207/000158420726000008/omf-20251231.htm' }),
  // SEC SIC 6351 (Surety Insurance); 10-K 2026-02-26 0000074260-26-000008 primary document.
  'NYSE:ORI': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/74260/000007426026000008/ori-20251231.htm' }),
  // SEC SIC 6022 (State Commercial Banks); 10-K 2026-02-26 0001193125-26-077437 primary document.
  'NYSE:PB': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1068851/000119312526077437/pb-20251231.htm' }),
  // SEC SIC 6021 (National Commercial Banks); 10-K 2026-03-02 0002082866-26-000018 primary document.
  'NYSE:PNFP': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/2082866/000208286626000018/pnfp-20251231.htm' }),
  // SEC SIC 6311 (Life Insurance); 10-K 2026-02-27 0001193125-26-082233 primary document.
  'NYSE:PRI': Object.freeze({ industry: 'life-insurance', financial: true, life: true, source: 'https://www.sec.gov/Archives/edgar/data/1475922/000119312526082233/pri-20251231.htm' }),
  // SEC SIC 6331 (Fire, Marine & Casualty Insurance); 10-K 2026-02-11 0000913144-26-000012 primary document.
  'NYSE:RNR': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/913144/000091314426000012/rnr-20251231.htm' }),
  // SEC SIC 6022 (State Commercial Banks); 10-K 2026-02-20 0001104659-26-017884 primary document.
  'NYSE:SSB': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/764038/000110465926017884/ssb-20251231x10k.htm' }),
  // SEC SIC 6022 (State Commercial Banks); 10-K 2026-02-23 0001628280-26-010336 primary document.
  'NYSE:WAL': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1212545/000162828026010336/wal-20251231.htm' }),
  // Net-lease REIT (SEC SIC 6798): the provider files no operating-income or
  // FCF-per-share column, which used to route it to the bank model.
  'NYSE:O': Object.freeze({
    industry: 'reit',
    financial: false,
    source: 'https://www.sec.gov/Archives/edgar/data/726728/000072672826000011/o-20251231.htm',
  }),
  // Healthcare REIT (SEC SIC 6798), same missing columns as O.
  'NYSE:WELL': Object.freeze({
    industry: 'reit',
    financial: false,
    source: 'https://www.sec.gov/Archives/edgar/data/766704/000076670426000010/well-20251231.htm',
  }),
  // Downstream refiner (SEC SIC 2911), not a bank: no operating-income column either.
  'NYSE:PSX': Object.freeze({
    industry: 'refining',
    financial: false,
    source: 'https://www.sec.gov/Archives/edgar/data/1534701/000153470126000006/psx-20251231.htm',
  }),
  // Loews files under SIC 6331 because of CNA, but its FY2025 10-K describes a
  // holding company that also owns Boardwalk Pipelines and Loews Hotels, so it
  // stays on the owner model and is not routed by SIC or the quote name alone.
  'NYSE:L': Object.freeze({
    industry: 'holding-company',
    financial: false,
    source: 'https://www.sec.gov/Archives/edgar/data/60086/000006008626000008/l-20251231.htm',
  }),
  // US filers that used to be routed by the missing-column shape alone. The
  // SIC code and 10-K cover page state the business; all are financial.
  'NASDAQ:PFG': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1126328/000110465926017031/pfg-20251231x10k.htm' }), // SIC 6321
  'NYSE:APO': Object.freeze({ industry: 'asset-manager', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1858681/000185868126000013/apo-20251231.htm' }), // SIC 6282
  'NYSE:CB': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/896159/000089615926000005/cb-20251231.htm' }), // SIC 6331
  'NYSE:EG': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1095073/000109507326000006/eg-20251231.htm' }), // SIC 6331
  'NYSE:GS': Object.freeze({ industry: 'broker', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/886982/000088698226000091/gs-20251231.htm' }), // SIC 6211
  'NYSE:JPM': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/19617/000162828026008131/jpm-20251231.htm' }), // SIC 6021
  'NYSE:MS': Object.freeze({ industry: 'broker', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/895421/000089542126000086/ms-20251231.htm' }), // SIC 6211
  'NYSE:PNC': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/713676/000071367626000020/pnc-20251231.htm' }), // SIC 6021
  'NYSE:PRU': Object.freeze({ industry: 'insurance', financial: true, life: true, source: 'https://www.sec.gov/Archives/edgar/data/1137774/000113777426000048/pru-20251231.htm' }), // SIC 6311 Life Insurance
  // Underwriting insurers that previously lacked an evidence row. Brokers
  // (MRSH / AON / WTW, SIC 6411) are not added.
  'NYSE:PGR': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/80661/000008066126000086/pgr-20251231.htm' }), // SIC 6331
  'NYSE:TRV': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/86312/000008631226000065/trv-20251231.htm' }), // SIC 6331
  'NYSE:MET': Object.freeze({ industry: 'insurance', financial: true, life: true, source: 'https://www.sec.gov/Archives/edgar/data/1099219/000109921926000013/met-20251231.htm' }), // SIC 6311 Life Insurance
  'NYSE:AFL': Object.freeze({ industry: 'insurance', financial: true, life: true, source: 'https://www.sec.gov/Archives/edgar/data/4977/000162828026011402/afl-20251231.htm' }), // SIC 6321 Accident & Health
  'NYSE:HIG': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/874766/000087476626000012/hig-20251231.htm' }), // SIC 6331
  'NYSE:AIG': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/5272/000000527226000023/aig-20251231.htm' }), // SIC 6331
  'NYSE:ALL': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/899051/000089905126000031/all-20251231.htm' }), // SIC 6331
  // Assurant files under SIC 6399 (Insurance Carriers, NEC), not 6331, so the
  // earlier insurer sweep missed it and the owner model read its cash as owner earnings.
  'NYSE:AIZ': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1267238/000126723826000010/aiz-20251231.htm' }), // SIC 6399
  'NASDAQ:CINF': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/20286/000002028626000008/cinf-20251231.htm' }), // SIC 6331
  'NASDAQ:ACGL': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/947484/000094748426000017/acgl-20251231.htm' }), // SIC 6331
  'NYSE:SYF': Object.freeze({ industry: 'consumer-finance', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/1601712/000160171226000006/syf-20251231.htm' }), // SIC 6199
  'NYSE:TFC': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/92230/000009223026000030/tfc-20251231.htm' }), // SIC 6021
  'NYSE:USB': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/36104/000003610426000011/usb-20251231.htm' }), // SIC 6021
  'NYSE:WFC': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.sec.gov/Archives/edgar/data/72971/000007297126000133/wfc-20251231_d2.htm' }), // SIC 6021
})

export const FED_BANK_ROUTE_EVIDENCE = Object.freeze({
  source: 'https://www.federalreserve.gov/publications/2026-stress-test-scenarios.htm',
  availableAt: '2026-02-04',
  issuers: Object.freeze({
    'NASDAQ:FCNCA': 798941,
    'NASDAQ:HBAN': 49196,
    'NASDAQ:NTRS': 73124,
    'NYSE:ALLY': 40729,
    'NYSE:AXP': 4962,
    'NYSE:BAC': 70858,
    'NYSE:C': 831001,
    'NYSE:CFG': 759944,
    'NYSE:COF': 927628,
    'NYSE:FITB': 35527,
    'NYSE:KEY': 91576,
    'NYSE:MTB': 36270,
    'NYSE:RF': 1281761,
    'NYSE:SCHW': 316709,
    'NYSE:STT': 93751,
  }),
})

export function industryEvidence (symbol, stock, { pointInTimeIndustry = false } = {}) {
  // These publication overrides lack accession acceptance dates for historical replay.
  if (!pointInTimeIndustry && INDUSTRY_EVIDENCE[symbol]) return INDUSTRY_EVIDENCE[symbol]
  const { availableAt, issuers, source } = FED_BANK_ROUTE_EVIDENCE
  const cik = issuers[symbol]
  if (!cik || !/^\d{4}-\d{2}-\d{2}$/.test(stock?.as_of) || stock.as_of < availableAt) return null
  const filing = stock.eps_source || ''
  const factsURL = 'https://data.sec.gov/api/xbrl/companyfacts/CIK' + String(cik).padStart(10, '0') + '.json'
  const archivesRoot = 'https://www.sec.gov/Archives/edgar/data/' + cik + '/'
  // The regulator lists legal entities. Match the listed parent's SEC filing
  // identity so evidence cannot transfer to a different issuer using the ticker.
  if (filing !== factsURL && !(typeof filing === 'string' && filing.startsWith(archivesRoot))) return null
  return { industry: 'bank', financial: true, source }
}
