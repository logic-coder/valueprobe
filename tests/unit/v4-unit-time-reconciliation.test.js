import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { filingAvailability, loadFilingTimes } from '../../scripts/research/filing-availability.mjs'
import { yearRow } from '../../scripts/research/pit-panel-2015.mjs'
import { selectDecisionDailyClose } from '../../scripts/research/fetch-v4-decision-market-inputs.mjs'
import { decodeArchivedFact } from '../../scripts/research/v4-source-facts.mjs'

const annualFact = (val, end, filed, extra = {}) => ({
  val, end, filed, accn: '0000000000-15-000001', form: '10-K', acceptanceDateTime: `${filed}T15:00:00Z`, ...extra,
})

function annualRaw ({ income = 1200, eps = 12, diluted = 100, cover = 100, filed = '2015-02-02', end = '2014-12-31' } = {}) {
  const start = `${end.slice(0, 4)}-01-01`
  return {
    facts: {
      'us-gaap': {
        NetIncomeLoss: { units: { USD: [annualFact(income, end, filed, { start })] } },
        EarningsPerShareDiluted: { units: { 'USD/shares': [annualFact(eps, end, filed, { start })] } },
        WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [annualFact(diluted, end, filed, { start })] } },
        NetCashProvidedByUsedInOperatingActivities: { units: { USD: [annualFact(800, end, filed, { start })] } },
        PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: [annualFact(300, end, filed, { start })] } },
      },
      dei: { EntityCommonStockSharesOutstanding: { units: { shares: [annualFact(cover, end, filed)] } } },
    },
  }
}

describe('decision-date unit and filing-time reconciliation', () => {
  it('keeps AAPL FY2013 diluted EPS at the reported 5.68 after the 2015 restatement', () => {
    const archive = JSON.parse(readFileSync('scripts/research/v4-source-facts/manifest.json', 'utf8'))
    const apple = archive.files.find(entry => entry.cik === 320193)
    const raw = JSON.parse(decodeArchivedFact(readFileSync(apple.file), apple))
    const row = yearRow(raw, 320193, 'AAPL', 2013, { visibleOnly: true }, null, {
      asOf: '2015-10-30', cutoff: '2015-10-30T23:59:59Z', exchange: 'NASDAQ', filingTimes: loadFilingTimes(),
    })
    expect(row.eps).toBe(5.68)
    expect(row.unitAudit.eps).toMatchObject({ rawUnit: 'USD/shares', rawValue: 5.68, targetSharesPerRawShare: 1, value: 5.68 })
    expect(row.shares).toBe(899738000 * 7)
    expect(row.unitAudit.endingShares).toMatchObject({ rawValue: 899738000, targetSharesPerRawShare: 7 })
  })

  it('moves AAPL after-close acceptance off the same-day close', () => {
    const availability = filingAvailability({ accn: '0001193125-15-356351', filed: '2015-10-28' }, 'NASDAQ', loadFilingTimes())
    expect(availability).toMatchObject({
      acceptedAt: '2015-10-28T20:31:09.000Z', acceptedLocalAt: '2015-10-28T16:31:09',
      exchangeTimeZone: 'America/New_York', effectiveDate: '2015-10-29', sameDayCloseEligible: false,
    })
    const selected = selectDecisionDailyClose([
      { asOf: '2015-10-28', price: 119 },
      { asOf: '2015-10-29', price: 120 },
    ], { decisionAt: availability.effectiveDate, effectiveDate: availability.effectiveDate, selectionMode: 'on-or-after-effective' })
    expect(selected.selected.asOf).toBe('2015-10-29')
  })

  it('uses the conservative next-day rule for date-only filings and the following actual session', () => {
    const availability = filingAvailability({ accn: 'missing', filed: '2015-10-30' }, 'NYSE', new Map())
    expect(availability).toMatchObject({ precision: 'date-only', effectiveDate: '2015-10-31', sameDayCloseEligible: false, reason: 'V4_RESEARCH_FILING_TIME_MISSING' })
    const selected = selectDecisionDailyClose([
      { asOf: '2015-10-30', price: 100 },
      { asOf: '2015-11-02', price: 101 },
    ], { decisionAt: availability.effectiveDate, effectiveDate: availability.effectiveDate, selectionMode: 'on-or-after-effective' })
    expect(selected).toMatchObject({ selected: { asOf: '2015-11-02' }, quoteLagCalendarDays: 2 })
  })

  it('converts a forward split once for EPS, weighted shares and ending shares', () => {
    const raw = annualRaw({ income: 400000000, eps: 40, diluted: 10000000, cover: 9000000, filed: '2011-02-01', end: '2010-12-31' })
    const row = yearRow(raw, 1, 'FORWARD', 2010, { visibleOnly: true }, [{ date: '2014-06-09', factor: 7 }], { asOf: '2015-10-30', exchange: 'NYSE', filingTimes: new Map() })
    expect(row).toMatchObject({ eps: 40 / 7, dilutedShares: 70000000, shares: 63000000, unitReconciled: true })
    expect(row.unitAudit.eps.targetSharesPerRawShare).toBe(7)
    expect(row.unitAudit.weightedShares.targetSharesPerRawShare).toBe(7)
    expect(row.unitAudit.endingShares.targetSharesPerRawShare).toBe(7)
  })

  it('converts a reverse split in the opposite per-share direction', () => {
    const raw = annualRaw({ income: 40000000, eps: 4, diluted: 10000000, cover: 9000000, filed: '2015-02-02', end: '2014-12-31' })
    const row = yearRow(raw, 1, 'REVERSE', 2014, { visibleOnly: true }, [{ date: '2020-01-01', factor: 0.1 }], { asOf: '2020-06-30', exchange: 'NYSE', filingTimes: new Map() })
    expect(row).toMatchObject({ eps: 40, dilutedShares: 1000000, shares: 900000, unitReconciled: true })
    expect(row.unitAudit.eps.targetSharesPerRawShare).toBe(0.1)
    expect(row.unitAudit.endingShares.targetSharesPerRawShare).toBe(0.1)
  })

  it('reconciles thousand-scaled SEC share facts and cash per share', () => {
    const row = yearRow(annualRaw({ income: 1200000000, diluted: 100000, cover: 100000 }), 1, 'SCALED', 2014, { visibleOnly: true })
    expect(row).toMatchObject({ eps: 12, dilutedShares: 100000000, shares: 100000000, fcf: 0.000005, unitReconciled: true })
    expect(row.unitAudit.weightedShares.scaleFactor).toBe(1000)
    expect(row.unitAudit.endingShares.scaleFactor).toBe(1000)
    expect(row.fcf * row.shares).toBeCloseTo(row.ocf - row.capex, 8)
  })

  it('preserves a reason code and withholds per-share outputs when units conflict', () => {
    const row = yearRow(annualRaw({ eps: 99 }), 1, 'BROKEN', 2014, { visibleOnly: true })
    expect(row).toMatchObject({ eps: null, dilutedShares: null, shares: null, fcf: null, unitReconciled: false, unitReasons: ['V4_RESEARCH_UNIT_UNRECONCILED'] })
  })

  it('reconciles reported EPS to net income available to common for preferred/NCI issuers', () => {
    const raw = annualRaw({ income: 392098000, eps: 3.02, diluted: 122666292, cover: 123760391 })
    raw.facts['us-gaap'].NetIncomeLossAvailableToCommonStockholdersBasic = {
      units: { USD: [annualFact(370185000, '2014-12-31', '2015-02-02', { start: '2014-01-01' })] },
    }

    const frozenBasis = yearRow(raw, 1, 'CFX', 2014, { visibleOnly: true })
    expect(frozenBasis).toMatchObject({ eps: null, shares: null, unitReconciled: false, unitReasons: ['V4_RESEARCH_UNIT_UNRECONCILED'] })

    const availableToCommon = yearRow(raw, 1, 'CFX', 2014, { visibleOnly: true, epsIncomeBasis: 'available-to-common' })
    expect(availableToCommon).toMatchObject({ eps: 3.02, shares: 123760391, unitReconciled: true })
    expect(availableToCommon.unitReasons).toEqual([])
  })

  it('falls back to net income when available-to-common would still not reconcile', () => {
    const raw = annualRaw({ income: 1200, eps: 12, diluted: 100, cover: 100 })
    raw.facts['us-gaap'].NetIncomeLossAvailableToCommonStockholdersBasic = {
      units: { USD: [annualFact(1100, '2014-12-31', '2015-02-02', { start: '2014-01-01' })] },
    }
    const row = yearRow(raw, 1, 'FALLBACK', 2014, { visibleOnly: true, epsIncomeBasis: 'available-to-common' })
    expect(row).toMatchObject({ eps: 12, shares: 100, unitReconciled: true })
    expect(row.unitReasons).toEqual([])
  })

  it('accepts EPS reported to cents when the available-to-common income reconciles', () => {
    const raw = annualRaw({ income: 155000000, eps: 0.05, diluted: 619600000, cover: 619600000 })
    raw.facts['us-gaap'].NetIncomeLossAvailableToCommonStockholdersBasic = {
      units: { USD: [annualFact(32000000, '2014-12-31', '2015-02-02', { start: '2014-01-01' })] },
    }
    const frozen = yearRow(raw, 1, 'AGNC', 2014, { visibleOnly: true })
    expect(frozen.unitReconciled).toBe(false)
    const fixed = yearRow(raw, 1, 'AGNC', 2014, { visibleOnly: true, epsIncomeBasis: 'available-to-common' })
    expect(fixed).toMatchObject({ eps: 0.05, shares: 619600000, unitReconciled: true })
  })

  it('sums same-filing capex component tags only in the opt-in evidence version', () => {
    const raw = annualRaw({ income: 1200, eps: 12, diluted: 100, cover: 100 })
    delete raw.facts['us-gaap'].PaymentsToAcquirePropertyPlantAndEquipment
    raw.facts['us-gaap'].PaymentsToAcquireMachineryAndEquipment = {
      units: { USD: [annualFact(100, '2014-12-31', '2015-02-02', { start: '2014-01-01' })] },
    }
    raw.facts['us-gaap'].PaymentsToAcquireOtherProductiveAssets = {
      units: { USD: [annualFact(300, '2014-12-31', '2015-02-02', { start: '2014-01-01' })] },
    }

    const frozen = yearRow(raw, 1, 'GPK', 2014, { visibleOnly: true })
    expect(frozen).toMatchObject({ capex: null, fcf: null })

    const recovered = yearRow(raw, 1, 'GPK', 2014, { visibleOnly: true, capexComponents: true })
    expect(recovered).toMatchObject({ capex: 400, fcf: 4 })
  })
})
