import { describe, expect, it } from 'vitest'
import { shareAdjustment, yearRow } from '../../scripts/research/pit-panel-2015.mjs'
import { entryStockFromCompany } from '../../scripts/research/forecast-validation-lib.mjs'

const fact = (val, end, filed, extra = {}) => ({ val, end, filed, accn: '0000000000-15-000001', form: '10-K', ...extra })
const raw = {
  facts: {
    'us-gaap': {
      NetIncomeLoss: { units: { USD: [fact(1200, '2014-12-31', '2015-02-01', { start: '2014-01-01' }), fact(9999, '2014-12-31', '2017-02-01', { start: '2014-01-01' })] } },
      WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [fact(100, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } },
      StockholdersEquity: { units: { USD: [
        fact(5000, '2014-12-31', '2015-02-01'), fact(4500, '2013-12-31', '2014-02-01'),
        fact(9000, '2015-09-30', '2015-10-28', { start: null, form: '10-Q' }),
      ] } },
      Goodwill: { units: { USD: [fact(500, '2014-12-31', '2015-02-01')] } },
      IntangibleAssetsNetExcludingGoodwill: { units: { USD: [fact(200, '2014-12-31', '2015-02-01')] } },
      NetCashProvidedByUsedInOperatingActivities: { units: { USD: [fact(800, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } },
      PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: [fact(300, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } },
      Revenues: { units: { USD: [fact(10000, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } },
      OperatingIncomeLoss: { units: { USD: [fact(1500, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } },
      CommonStockDividendsPerShareDeclared: { units: { 'USD/shares': [fact(2, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } },
    },
    dei: { EntityCommonStockSharesOutstanding: { units: { shares: [fact(100, '2014-12-31', '2015-02-01')] } } },
  },
}

describe('frozen PIT panel extraction', () => {
  it('excludes later restatements and quarterly book values from annual entry assumptions', () => {
    const row = yearRow(raw, 1, 'TEST', 2014, { visibleOnly: true })
    expect(row.availableAt).toBe('2015-02-01')
    expect(row.income).toBe(1200)
    expect(row.eps).toBe(12)
    expect(row.fcf).toBe(5)
    expect(row.bookPerShare).toBe(43)
    expect(row.dividendsPerShare).toBe(2)
  })

  it('uses the prior annual close for opening equity in a 52/53-week fiscal year', () => {
    const fiscalRaw = structuredClone(raw)
    fiscalRaw.facts['us-gaap'].NetIncomeLoss.units.USD[0].start = '2013-12-28'
    fiscalRaw.facts['us-gaap'].StockholdersEquity.units.USD.push(fact(4500, '2013-11-29', '2014-02-01'))
    const row = yearRow(fiscalRaw, 1, 'TEST', 2014, { visibleOnly: true })
    expect(row.openingEquity).toBe(4500)
    expect(row.equity).toBe(5000)
    expect(row.bookPerShare).toBe(43)
  })

  it('normalizes pre-entry and post-entry splits to the entry share basis', () => {
    expect(shareAdjustment('AAPL', '2013-12-31')).toBe(7)
    expect(shareAdjustment('AAPL', '2014-12-31')).toBe(1)
    expect(shareAdjustment('AAPL', '2020-12-31')).toBe(4)
    expect(shareAdjustment('AAPL', '2013-12-31', null, { asOf: '2005-12-31' })).toBe(1)
    expect(shareAdjustment('AAPL', '2020-12-31', null, { asOf: '2005-12-31' })).toBe(28)
    expect(shareAdjustment('AAPL', '2004-12-31', null, { asOf: '2005-12-31' })).toBe(1)
  })

  it('uses the selected cohort cutoff instead of the 2015 default', () => {
    expect(yearRow(raw, 1, 'TEST', 2014, { visibleOnly: true }, null, {
      asOf: '2015-01-31', cutoff: '2015-01-31T23:59:59Z',
    })).toBeNull()
    expect(yearRow(raw, 1, 'TEST', 2014, { visibleOnly: true }, null, {
      asOf: '2015-02-01', cutoff: '2015-02-01T23:59:59Z',
    }).income).toBe(1200)
  })

  it('preserves explicit financial routing from the frozen roster', () => {
    const stock = entryStockFromCompany({
      ticker: 'TEST', financialInstitution: true, tangibleBook: 20,
      epsSeries: [{ fy: 2014, val: 2, periodEnd: '2014-12-31', availableAt: '2015-02-01' }],
    }, { asOf: '2015-10-30' })
    expect(stock).toMatchObject({ financial_institution: true, classification_basis: 'industry', tangible_book: 20 })
  })
})
