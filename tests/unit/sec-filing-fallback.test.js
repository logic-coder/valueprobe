import { describe, expect, it } from 'vitest'
import { filingFactsFor, mergeFilingEps, parseSecReport, reportYears } from '../../scripts/lib/sec-filing-fallback.mjs'

const header = (years) => `<tr><th class="th" colspan="${years.length}">12 Months Ended</th></tr>`
  + '<tr>' + years.map(year => `<th class="th"><div>Dec. 31, ${year}</div></th>`).join('') + '</tr>'
const row = (label, concept, cells, member = '') => `<tr class="re"><td class="pl">${label}${member}</td>`
  + `<a onclick="Show.showAR( this, 'defref_us-gaap_${concept}', window )"></a>`
  + cells.map(cell => `<td class="nump">${cell}</td>`).join('') + '</tr>'

const earningsHtml = header([2025, 2024])
  + row('', 'StatementClassOfStockAxis=brka_EquivalentClassAMember', ['', '', ''], 'Equivalent Class A [Member]')
  + row('Net earnings per average equivalent', 'EarningsPerShareBasic', ['$ 46,563', '$ 61,900'])
  + row('Average equivalent shares outstanding', 'WeightedAverageNumberOfSharesOutstandingBasic', ['1,438,223', '1,437,720'])
  + row('', 'StatementClassOfStockAxis=brka_EquivalentClassBMember', ['', '', ''], 'Equivalent Class B [Member]')
  + row('Net earnings per average equivalent', 'EarningsPerShareBasic', ['$ 31.04', '$ 41.27'])
  + row('Average equivalent shares outstanding', 'WeightedAverageNumberOfSharesOutstandingBasic', ['2,157,335,139', '2,156,580,296'])

const cashHtml = header([2025, 2024])
  + row('Net cash flows from operating activities', 'NetCashProvidedByUsedInOperatingActivities', ['45,969', '<td class="fn"></td>30,592'])
  + row('Purchases of property, plant and equipment', 'PaymentsToAcquirePropertyPlantAndEquipment', ['-20,927', '<td class="fn"></td>-18,976'])

const summaryHtml = '<FilingSummary>'
  + '<Report><ShortName>Consolidated Statements of Earnings</ShortName><HtmlFileName>R4.htm</HtmlFileName></Report>'
  + '<Report><ShortName>Consolidated Statements of Cash Flows</ShortName><HtmlFileName>R8.htm</HtmlFileName></Report>'
  + '</FilingSummary>'

const submissions = {
  name: 'BERKSHIRE HATHAWAY INC',
  filings: { recent: {
    form: ['10-K'], filingDate: ['2026-03-02'], reportDate: ['2025-12-31'],
    accessionNumber: ['0001193125-26-083899'], primaryDocument: ['brka-20251231.htm'],
  } },
}
const readText = async (url) => {
  if (url.endsWith('FilingSummary.xml')) return summaryHtml
  if (url.endsWith('R4.htm')) return earningsHtml
  if (url.endsWith('R8.htm')) return cashHtml
  throw new Error('unexpected ' + url)
}

describe('SEC 10-K fallback fundamentals', () => {
  it('reads class-tagged EPS and shares without misreading footnote columns', () => {
    expect(reportYears(earningsHtml)).toEqual([2025, 2024])
    const parsed = parseSecReport(earningsHtml)
    const eps = parsed.rows.filter(row => /EarningsPerShare/i.test(row.concept) && row.values.some(value => value != null))
    expect(eps.map(row => [row.member, row.values.filter(value => value != null)])).toEqual([
      ['A', [46563, 61900]],
      ['B', [31.04, 41.27]],
    ])
  })

  it('accepts ordinary-issuer EPS after a common-stock heading without confusing it with a class', () => {
    const ordinaryHtml = header([2025, 2024])
      + row('Common stock', 'StatementClassOfStockAxis=us-gaap_CommonStockMember', ['', '', ''], 'Common stock [Member]')
      + row('Net income per share - diluted', 'EarningsPerShareDiluted', ['4.34', '10.92'])
    const parsed = parseSecReport(ordinaryHtml)
    expect(parsed.rows.find(row => /EarningsPerShareDiluted/.test(row.concept)).member).toBe('unknown')
  })

  it('builds B-class per-share facts with the A/B ratio from the filing', async () => {
    const pack = await filingFactsFor({ symbol: 'NYSE:BRK.B', cik: 1067983, submissions, shareClass: 'B', readText })
    expect(pack.fields.ttm_eps).toBe(31.04)
    expect(pack.fields.eps_as_of).toBe('2025-12-31')
    expect(pack.filingShares).toBeCloseTo(2_157_335_139 + 1_438_223 * 1500, 0)
    expect(pack.fields.free_cash_flow_per_share).toBeCloseTo((45_969 - 20_927) * 1e6 / pack.filingShares, 4)
    expect(pack.financials.annual.map(row => row.date)).toEqual(['2024-12', '2025-12'])
    expect(pack.fields.earning_growth_1y).not.toBeNull()
    expect(pack.fields).toMatchObject({
      reporting_currency: null,
      reporting_currency_source: 'edgar-rendered-filing-currency-unverified',
      per_share_currency: null,
      unit_unreconciled: true,
    })
  })
  it('keeps the rendered statement currency evidence instead of assuming USD', async () => {
    const titled = (name, html) => '<table><tr><th class="tl" colspan="2"><strong>' + name + ' - USD ($)<br> $ in Millions</strong></th></tr>' + html + '</table>'
    expect(parseSecReport(earningsHtml).currency).toBeNull()
    const usdText = async (url) => {
      if (url.endsWith('R4.htm')) return titled('Consolidated Statements of Earnings', earningsHtml)
      if (url.endsWith('R8.htm')) return titled('Consolidated Statements of Cash Flows', cashHtml)
      return readText(url)
    }
    const pack = await filingFactsFor({ symbol: 'NYSE:BRK.B', cik: 1067983, submissions, shareClass: 'B', readText: usdText })
    expect(pack.fields).toMatchObject({ reporting_currency: 'USD', per_share_currency: 'USD', unit_unreconciled: false })
    expect(pack.fields.reporting_currency_source).toContain('/R8.htm')
  })
})

describe('filing EPS merge preserves companyfacts evidence', () => {
  it('fills missing EPS by fiscal year without replacing quality or totals', () => {
    const built = {
      fields: { ttm_eps: null, ttm_eps_nri: null, eps_as_of: null, eps_period: 'FY', ttm_quality_as_of: '2025-12-31', free_cash_flow_per_share: 8.1901 },
      financials: {
        annual: [
          { date: '2024-12', eps_without_nri: null, net_income: 2221239000, quality_facts_searched: true, free_cash_flow_per_share: 8.65 },
          { date: '2025-12', eps_without_nri: null, net_income: 883259000, quality_facts_searched: true, free_cash_flow_per_share: 8.19 },
        ],
        ttm: [{ date: '2025-12', eps_without_nri: null, free_cash_flow_per_share: 8.19 }],
      },
    }
    const fallback = {
      earningsSource: 'https://www.sec.gov/Archives/edgar/data/0000047111/example/R3.htm',
      fields: { ttm_eps: 4.34, eps_as_of: '2025-12-31' },
      financials: { annual: [{ date: '2025-12', eps_without_nri: 4.34 }, { date: '2024-12', eps_without_nri: 10.92 }] },
    }
    const merged = mergeFilingEps(built, fallback)
    expect(merged.financials.annual.map((row) => row.eps_without_nri)).toEqual([10.92, 4.34])
    expect(merged.financials.annual[1]).toMatchObject({ net_income: 883259000, quality_facts_searched: true, free_cash_flow_per_share: 8.19 })
    expect(merged.fields.ttm_eps).toBe(4.34)
    expect(merged.fields.ttm_eps_nri).toBe(4.34)
    expect(merged.fields.eps_as_of).toBe('2025-12-31')
    expect(merged.fields.free_cash_flow_per_share).toBe(8.1901)
    expect(merged.financials.ttm[0].eps_without_nri).toBe(4.34)
  })

  it('returns the pack unchanged when no reported EPS year matches', () => {
    const built = { fields: { ttm_eps: null }, financials: { annual: [{ date: '2025-12', eps_without_nri: null }] } }
    expect(mergeFilingEps(built, { fields: {}, financials: { annual: [{ date: '2020-12', eps_without_nri: 1 }] } })).toBe(built)
  })
})
