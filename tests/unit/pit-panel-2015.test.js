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

  it('does not attach a different fiscal-year duration to a calendar-year row', () => {
    const transitionRaw = structuredClone(raw)
    transitionRaw.facts['us-gaap'].CommonStockDividendsPerShareDeclared.units['USD/shares'] = [
      fact(0.565, '2014-12-31', '2017-02-27', { start: '2013-12-31' }),
    ]
    const row = yearRow(transitionRaw, 1, 'TEST', 2014, { visibleOnly: false, outcomeVersion: 'first-as-filed' })
    expect(row.periodStart).toBe('2014-01-01')
    expect(row.dividendsPerShare).toBeNull()
    expect(row.inputEvidence.find((input) => input.inputRole === 'dividends-per-share')).toMatchObject({
      status: 'missing', periodStart: null, periodEnd: null,
    })
  })

  it('binds first-as-filed outcomes to one original annual accession', () => {
    const outcomeRaw = structuredClone(raw)
    const restated = fact(9999, '2014-12-31', '2017-02-01', { start: '2014-01-01', accn: '0000000000-17-000002' })
    outcomeRaw.facts['us-gaap'].NetIncomeLoss.units.USD.push(restated)
    outcomeRaw.facts['us-gaap'].NetCashProvidedByUsedInOperatingActivities.units.USD.push({ ...restated, val: 7000 })
    outcomeRaw.facts['us-gaap'].PaymentsToAcquirePropertyPlantAndEquipment.units.USD.push({ ...restated, val: 1000 })
    outcomeRaw.facts['us-gaap'].StockholdersEquity.units.USD.push(fact(7777, '2013-12-31', '2017-02-01', { accn: '0000000000-17-000002' }))
    const row = yearRow(outcomeRaw, 1, 'TEST', 2014, { visibleOnly: false, outcomeVersion: 'first-as-filed' })
    expect(row).toMatchObject({ income: 1200, ocf: 800, capex: 300, openingEquity: 4500, availableAt: '2015-02-01', outcomeVersion: 'first-as-filed' })
    expect(row.sources.every((url) => url.includes('000000000015000001'))).toBe(true)
  })

  it('retains cash outcomes when diluted shares are unavailable', () => {
    const outcomeRaw = structuredClone(raw)
    outcomeRaw.facts['us-gaap'].WeightedAverageNumberOfDilutedSharesOutstanding.units.shares = []
    expect(yearRow(outcomeRaw, 1, 'TEST', 2014, { visibleOnly: true })).toMatchObject({
      fy: 2014, ocf: 800, capex: 300, shares: 100, eps: 12, fcf: 5,
    })
  })

  it('falls back to a same-filing common-share count when the cover count is absent', () => {
    const outcomeRaw = structuredClone(raw)
    outcomeRaw.facts['us-gaap'].WeightedAverageNumberOfDilutedSharesOutstanding.units.shares = []
    outcomeRaw.facts.dei.EntityCommonStockSharesOutstanding.units.shares = []
    outcomeRaw.facts['us-gaap'].CommonStockSharesOutstanding = { units: { shares: [fact(100, '2014-12-31', '2015-02-01')] } }
    expect(yearRow(outcomeRaw, 1, 'TEST', 2014, { visibleOnly: true })).toMatchObject({ shares: 100, eps: 12 })
  })

  it('derives weighted shares from income and reported EPS when no share count exists', () => {
    const outcomeRaw = structuredClone(raw)
    outcomeRaw.facts['us-gaap'].WeightedAverageNumberOfDilutedSharesOutstanding.units.shares = []
    outcomeRaw.facts.dei.EntityCommonStockSharesOutstanding.units.shares = []
    outcomeRaw.facts['us-gaap'].EarningsPerShareDiluted = { units: { 'USD/shares': [fact(12, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } }
    expect(yearRow(outcomeRaw, 1, 'TEST', 2014, { visibleOnly: true })).toMatchObject({ shares: 100, eps: 12, fcf: 5 })
  })

  it('takes absolute capital spending from either addition or improvement concept', () => {
    for (const concept of ['PaymentsForCapitalImprovements', 'PropertyPlantAndEquipmentAdditions']) {
      const outcomeRaw = structuredClone(raw)
      delete outcomeRaw.facts['us-gaap'].PaymentsToAcquirePropertyPlantAndEquipment
      outcomeRaw.facts['us-gaap'][concept] = { units: { USD: [fact(-300, '2014-12-31', '2015-02-01', { start: '2014-01-01' })] } }
      expect(yearRow(outcomeRaw, 1, 'TEST', 2014, { visibleOnly: true })).toMatchObject({ capex: 300, fcf: 5 })
    }
  })

  it('stamps an early-January 52/53-week close into the prior fiscal year', () => {
    const janRaw = structuredClone(raw)
    const shift = (rows, from, to) => rows.forEach((row) => { if (row.start === from) row.start = to; if (row.end === '2014-12-31') row.end = to })
    const incomeEnd = '2015-01-02'
    for (const [concept, unit] of [['NetIncomeLoss', 'USD'], ['NetCashProvidedByUsedInOperatingActivities', 'USD'], ['PaymentsToAcquirePropertyPlantAndEquipment', 'USD'], ['Revenues', 'USD'], ['OperatingIncomeLoss', 'USD'], ['CommonStockDividendsPerShareDeclared', 'USD/shares'], ['WeightedAverageNumberOfDilutedSharesOutstanding', 'shares']]) {
      shift(janRaw.facts['us-gaap'][concept].units[unit], '2014-01-01', '2014-01-04')
      janRaw.facts['us-gaap'][concept].units[unit][0].end = incomeEnd
    }
    janRaw.facts['us-gaap'].StockholdersEquity.units.USD = [fact(5000, incomeEnd, '2015-02-01')]
    janRaw.facts.dei.EntityCommonStockSharesOutstanding.units.shares = [fact(100, incomeEnd, '2015-02-01')]
    expect(yearRow(janRaw, 1, 'TEST', 2014, { visibleOnly: true })).toMatchObject({ fy: 2014, periodEnd: incomeEnd, income: 1200 })
    expect(yearRow(janRaw, 1, 'TEST', 2015, { visibleOnly: true })).toBeNull()
  })

  it('uses the prior annual close for opening equity in a 52/53-week fiscal year', () => {
    const fiscalRaw = structuredClone(raw)
    fiscalRaw.facts['us-gaap'].NetIncomeLoss.units.USD[0].start = '2013-12-28'
    for (const concept of ['WeightedAverageNumberOfDilutedSharesOutstanding', 'NetCashProvidedByUsedInOperatingActivities', 'PaymentsToAcquirePropertyPlantAndEquipment', 'Revenues', 'OperatingIncomeLoss', 'CommonStockDividendsPerShareDeclared']) {
      fiscalRaw.facts['us-gaap'][concept].units[Object.keys(fiscalRaw.facts['us-gaap'][concept].units)[0]][0].start = '2013-12-28'
    }
    fiscalRaw.facts['us-gaap'].StockholdersEquity.units.USD.push(fact(4500, '2013-11-29', '2014-02-01'))
    const row = yearRow(fiscalRaw, 1, 'TEST', 2014, { visibleOnly: true })
    expect(row.openingEquity).toBe(4500)
    expect(row.equity).toBe(5000)
    expect(row.bookPerShare).toBe(43)
  })

  it('returns target shares per raw share for pre-entry and post-entry splits', () => {
    expect(shareAdjustment('AAPL', '2013-12-31')).toBe(7)
    expect(shareAdjustment('AAPL', '2014-12-31')).toBe(1)
    expect(shareAdjustment('AAPL', '2020-12-31', null, { asOf: '2015-10-30', filed: '2021-02-01' })).toBe(0.25)
    expect(shareAdjustment('AAPL', '2013-12-31', null, { asOf: '2005-12-31' })).toBe(1)
    expect(shareAdjustment('AAPL', '2020-12-31', null, { asOf: '2005-12-31', filed: '2021-02-01' })).toBe(1 / 28)
    expect(shareAdjustment('AAPL', '2004-12-31', null, { asOf: '2005-12-31' })).toBe(1)
  })

  it('uses the selected cohort cutoff instead of the 2015 default', () => {
    expect(yearRow(raw, 1, 'TEST', 2014, { visibleOnly: true }, null, {
      asOf: '2015-01-31', cutoff: '2015-01-31T23:59:59Z',
    })).toBeNull()
    expect(yearRow(raw, 1, 'TEST', 2014, { visibleOnly: true }, null, {
      asOf: '2015-02-02', cutoff: '2015-02-02T23:59:59Z',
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
