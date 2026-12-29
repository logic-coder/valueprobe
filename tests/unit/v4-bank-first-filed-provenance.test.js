import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildProvenance, checkProvenance, PROVENANCE_PATH, SOURCE_PATH } from '../../scripts/research/v4-bank-first-filed-provenance.mjs'

const evidence = JSON.parse(readFileSync(PROVENANCE_PATH, 'utf8'))
const source = JSON.parse(readFileSync(SOURCE_PATH, 'utf8'))
const bank = (symbol) => evidence.banks.find((item) => item.symbol === symbol)
const field = (symbol, name, fiscalYear) => bank(symbol).fields.find((row) => row.field === name && row.fiscalYear === fiscalYear)
const share = (symbol, fiscalYear) => bank(symbol).shares.find((row) => row.fiscalYear === fiscalYear)

describe('three-bank first-filed scoring provenance', () => {
  it('is development-only, covers only the promised three-bank slice, and uses no later accession', () => {
    expect(evidence.role).toBe('v4-bank-first-filed-scoring-provenance-minimal')
    expect(evidence.evidenceUse).toBe('development-only')
    expect(evidence.confirmatory).toBe(false)
    expect(evidence.notValidation).toBe(true)
    expect(evidence.publicClaimEffect).toBe('none')
    expect(evidence.banks.map((item) => item.symbol)).toEqual(['NASDAQ:CBSH', 'NYSE:BNY', 'NYSE:PB'])
    expect(evidence.checks).toMatchObject({ banks: 3, scoreFieldsPerBank: 26, shareRowsPerBank: 6, firstFilingAccessionViolations: [], unresolvedScoreFields: [] })
    expect(evidence.sourceData.file).toBe(SOURCE_PATH)
    expect(evidence.sourceData.sha256).toBe(createHash('sha256').update(readFileSync(SOURCE_PATH)).digest('hex'))
    expect(source.banks).toHaveLength(3)
    for (const item of evidence.banks) {
      expect(Object.keys(item.filings).map(Number).sort()).toEqual([2014, 2015, 2016, 2017, 2018, 2019])
      for (const row of [...item.fields, ...item.shares]) {
        expect(row.filingAccession, item.symbol + ' ' + row.field + ' ' + row.fiscalYear).toBe(item.filings[row.fiscalYear].accession)
        for (const sourceRow of row.sources) {
          expect(sourceRow.accession, item.symbol + ' ' + row.field).toBe(item.filings[row.fiscalYear].accession)
          expect(sourceRow.form).toBe('10-K')
          expect(sourceRow.filed).toMatch(/^\d{4}-\d{2}-\d{2}$/)
          expect(sourceRow.filingIndexUrl).toContain(sourceRow.accession)
          expect(sourceRow).toHaveProperty('statement')
          expect(sourceRow).toHaveProperty('lineLabel')
          expect(sourceRow).toHaveProperty('period')
        }
      }
    }
  })

  it('recomputes every score row from converted source values and signed source amounts', () => {
    for (const item of evidence.banks) {
      for (const row of item.fields) {
        expect(row.unit).toBe('USD')
        expect(row.sources.length).toBeGreaterThan(0)
        const recalculated = row.sources.reduce((total, sourceRow) => total + sourceRow.scoringValue, 0)
        expect(recalculated, item.symbol + ' ' + row.field + ' ' + row.fiscalYear).toBe(row.valueUSD)
        for (const sourceRow of row.sources) {
          expect(sourceRow.scoringValue, item.symbol + ' ' + row.field).toBeCloseTo(sourceRow.sourceType === 'first-filed-filing-absence' ? 0 : Math.max(0, sourceRow.value) * (sourceRow.component === 'preferredStock' || sourceRow.component === 'goodwill' || sourceRow.component === 'intangibleAssetsNet' || sourceRow.component === 'treasuryShares' ? -1 : 1), 6)
          expect(sourceRow.reportedValue * sourceRow.scaleToUSD).toBeCloseTo(sourceRow.value, 6)
        }
      }
      for (const year of [2014, 2015, 2016, 2017, 2018, 2019]) {
        const tce = item.fields.find((row) => row.field === 'tangibleCommonEquity' && row.fiscalYear === year).valueUSD
        const shares = item.shares.find((row) => row.fiscalYear === year)
        expect(shares.unit).toBe('shares')
        expect(shares.period.instant).toBe(year + '-12-31')
        expect(shares.sources.reduce((total, sourceRow) => total + sourceRow.scoringValue, 0)).toBe(shares.value)
        const metric = item.perShareMetrics.find((row) => row.fiscalYear === year)
        expect(metric.periodEndBookPerShareActual).toBeCloseTo(tce / shares.value, 5)
        expect(shares.coverPage.period.instant).toBe(shares.coverPage.sources[0].period.instant)
        expect(shares.coverPage.asOf).not.toBe(year + '-12-31')
      }
    }
  })

  it('uses same-date actual shares for period-end BVPS and retains the cover-page difference', () => {
    expect(bank('NASDAQ:CBSH').summary.shareCounts).toMatchObject({ baseActualSharesOutstanding: 96463490, endActualSharesOutstanding: 112349653, baseCoverPageSharesOutstanding: 96443657, endCoverPageSharesOutstanding: 112086942 })
    expect(bank('NASDAQ:CBSH').summary.bookPerShare).toMatchObject({ baseActual: 21.137925, endActual: 25.291088 })
    expect(bank('NYSE:BNY').summary.shareCounts).toMatchObject({ baseActualSharesOutstanding: 1118227559, endActualSharesOutstanding: 900683038 })
    expect(bank('NYSE:BNY').summary.bookPerShare).toMatchObject({ baseActual: 12.415183, endActual: 19.371965 })
    expect(bank('NYSE:PB').summary.shareCounts).toMatchObject({ baseActualSharesOutstanding: 69779565, endActualSharesOutstanding: 94746019 })
    expect(bank('NYSE:PB').summary.bookPerShare).toMatchObject({ baseActual: 18.797595, endActual: 28.08308 })
    expect(bank('NASDAQ:CBSH').summary.fiveYear.perShareCapitalGrowthPct).toBe(52.7044)
    expect(bank('NYSE:BNY').summary.fiveYear.perShareCapitalGrowthPct).toBe(56.0345)
    expect(bank('NYSE:PB').summary.fiveYear.perShareCapitalGrowthPct).toBe(49.3972)
  })

  it('corrects the PB repurchase aggregate and keeps LegacyTexas shares out of cash issuance', () => {
    const pb = bank('NYSE:PB')
    expect(pb.summary.fiveYear).toMatchObject({ commonDividendsPaidUSD: 493325000, commonShareRepurchasesUSD: 145541000, commonShareIssuanceUSD: 1216000, distributionsPctOfBeginningTCE: 48.6129 })
    expect(pb.summary.priorComparison).toMatchObject({ priorRepurchases5yUSD: 247655000, repurchasesDeltaUSD: -102114000, priorActualDistributionsPct: 56.3979, distributionsDeltaPp: -7.785 })
    expect(field('NYSE:PB', 'commonShareRepurchases', 2015).valueUSD).toBe(0)
    expect(field('NYSE:PB', 'commonShareRepurchases', 2016).valueUSD).toBe(51057000)
    expect(field('NYSE:PB', 'commonShareRepurchases', 2019).valueUSD).toBe(94484000)
    expect(pb.acquisition).toMatchObject({ date: '2019-11-01', target: 'LegacyTexas Financial Group, Inc.', sharesIssued: 26228148, considerationUSD: 1797944000, accession: '0001564590-20-007837' })
    expect(pb.acquisition.shareRollForward.equation).toContain('69,846,825 + 26,228,148 + 144,277 − 1,473,231 = 94,746,019')
    expect(pb.acquisition.note).toContain('excluded from commonShareIssuance')
  })

  it('flags the CBSH XBRL share defect and records the first-filed comparative-column selection', () => {
    const cbsh = bank('NASDAQ:CBSH')
    const shares2018 = share('NASDAQ:CBSH', 2018)
    expect(shares2018.value).toBe(111331350)
    expect(shares2018.sources[0]).toMatchObject({ value: 111886450, sourceType: 'first-filed-filing-text' })
    expect(shares2018.sources[0].note).toContain('11,886,450')
    expect(shares2018.sources[0].note).toContain('filing text is used')
    expect(cbsh.comparativeExample).toMatchObject({ field: 'commonDividendsPaid', fiscalYear: 2015, firstFiledAccession: '0000022356-16-000058', laterAccession: '0000022356-17-000009', valueUSD: 84961000 })
    expect(cbsh.summary.priorComparison.perShareCapitalGrowthDeltaPp).toBe(-0.3265)
    expect(evidence.checks.knownSourceIssues.join(' ')).toContain('CBSH FY2018')
  })

  it('rebuilds deterministically and passes its provenance check', () => {
    expect(JSON.stringify(buildProvenance(), null, 2) + '\n').toBe(readFileSync(PROVENANCE_PATH, 'utf8'))
    expect(checkProvenance()).toMatchObject({ ok: true, issues: [] })
  })
})