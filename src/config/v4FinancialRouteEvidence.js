// V4-only financial-route evidence. Deliberately separate from the shared
// industryEvidence map: the frozen v3 comparator must not be reclassified.
// Each row cites a 2025 annual filing / results page that identifies the issuer
// as a bank or insurer; the source URL was already used for the reporting
// currency evidence in the 2026-12-24 snapshot batch.
export const V4_FINANCIAL_ROUTE_EVIDENCE = Object.freeze({
  'HKSE:00005': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.hsbc.com/investors/results-and-announcements/annual-report' }),
  'HKSE:00939': Object.freeze({ industry: 'bank', financial: true, source: 'http://ebank3.ccb.cn/chn/home/investor/summary/cwzy/index.shtml' }),
  'HKSE:01288': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.abchina.com/cn/aboutabc/investor_relations/report/am/202603/P020260330775691624018.pdf' }),
  'HKSE:01299': Object.freeze({ industry: 'insurance', financial: true, source: 'https://www.aia.com/content/dam/group-wise/en/docs/investor-relations/2025/AIA%20Co%20-%20Financial%20Statements%202025%20(signed).pdf' }),
  'HKSE:01398': Object.freeze({ industry: 'bank', financial: true, source: 'https://icbc.com.cn/icbcltd/%e6%8a%95%e8%b5%84%e8%80%85%e5%85%b3%e7%b3%bb/%e6%8a%95%e8%b5%84%e4%bb%b7%e5%80%bc/%e6%88%91%e4%bb%ac%e7%9a%84%e6%88%90%e5%b0%b1/' }),
  'HKSE:02318': Object.freeze({ industry: 'insurance', financial: true, source: 'https://cnfin.com/announ/detail/index.html?dannoun=lcdetail&id=827890053131' }),
  'HKSE:02601': Object.freeze({ industry: 'insurance', financial: true, source: 'https://paper.cnstock.com/html/2026-03/27/content_2192460.htm' }),
  'HKSE:02628': Object.freeze({ industry: 'life-insurance', financial: true, reason: 'life', source: 'https://paper.cnstock.com/html/2026-03/26/content_2192246.htm' }),
  'HKSE:03328': Object.freeze({ industry: 'bank', financial: true, source: 'https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0327/2026032700674.pdf' }),
  'HKSE:03988': Object.freeze({ industry: 'bank', financial: true, source: 'https://www.bankofchina.com/big5/aboutboc/bi1/202603/t20260330_25657386.html' }),
})
