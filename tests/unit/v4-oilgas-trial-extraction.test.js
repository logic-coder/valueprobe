import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EVIDENCE_PATH } from '../../scripts/research/v4-oilgas-trial-extraction.mjs'

const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8'))
const record = (ticker, year) => evidence.records.find((r) => r.ticker === ticker && r.fiscalYear === year)

describe('v4 oil and gas trial extraction', () => {
  it('is a trial/diagnostic artifact that changes no published value or signal', () => {
    expect(evidence.role).toBe('v4-oilgas-trial-extraction')
    expect(evidence.evidenceUse).toBe('trial-collection-extraction')
    expect(evidence.confirmatory).toBe(false)
    expect(evidence.notValidation).toBe(true)
    expect(evidence.publicClaimEffect).toBe('none')
    expect(evidence.futureOutcomeRead).toBe(false)
  })

  it('covers exactly EOG, DVN and FANG for the high (2014) and low (2016) price years', () => {
    expect(evidence.records).toHaveLength(6)
    const keys = evidence.records.map((r) => r.ticker + ':' + r.fiscalYear).sort()
    expect(keys).toEqual(['DVN:2014', 'DVN:2016', 'EOG:2014', 'EOG:2016', 'FANG:2014', 'FANG:2016'])
    expect(evidence.yearSelection.highPriceYear).toBe(2014)
    expect(evidence.yearSelection.lowPriceYear).toBe(2016)
  })

  it('verified FANG as Diamondback Energy, not NMI Holdings', () => {
    expect(evidence.identityVerification.resolved.FANG.cik).toBe('0001539838')
    expect(evidence.identityVerification.resolved.FANG.entity).toBe('Diamondback Energy, Inc.')
    expect(evidence.identityVerification.rejected).toContain('NMI Holdings')
  })

  it('records every data point with a source, unit and caliber', () => {
    for (const r of evidence.records) {
      expect(r.filing.accession, r.ticker).toBeTruthy()
      expect(r.filing.sha256, r.ticker).toMatch(/^[0-9a-f]{64}$/)
      expect(r.productionByProduct.status).toBe('extracted')
      expect(r.productionByProduct.source, r.ticker).toBeTruthy()
      expect(r.productionByProduct.unit, r.ticker).toBeTruthy()
      expect(r.realizedPricePreHedge.status).toBe('extracted')
      expect(r.realizedPricePreHedge.source, r.ticker).toBeTruthy()
      expect(r.hedgeSettlementPnl.status).toBe('extracted')
      expect(r.hedgeSettlementPnl.source, r.ticker).toBeTruthy()
      expect(r.totalCapex.status).toBe('extracted')
      expect(r.totalCapex.caliber, r.ticker).toBeTruthy()
    }
  })

  it('categorises maintenance capex as unavailable-without-model, never inferred', () => {
    for (const r of evidence.records) {
      expect(r.maintenanceCapex.status).toBe('not-company-disclosed')
      expect(r.maintenanceCapex.categorization).toBe('unavailable-without-model')
    }
  })

  it('flags the FANG capex caliber gap and records the drilling-vs-leasehold split', () => {
    const fang2014 = record('FANG', 2014)
    expect(fang2014.totalCapex.components.disclosedTotal).toBe(1403400000)
    expect(fang2014.totalCapex.components.xbrlOilAndGasProperty).toBe(845826000)
    expect(fang2014.totalCapex.components.drillingAndInfrastructure).toBe(498300000)
    expect(fang2014.totalCapex.components.leaseholdAndMineralRightsAcquisitions).toBe(903500000)
    expect(fang2014.totalCapex.caliber).toContain('caliber gap')
  })

  it('records DVN capital expenditures and acquisitions as separate lines', () => {
    const dvn2014 = record('DVN', 2014)
    expect(dvn2014.totalCapex.components.capitalExpenditures).toBe(6988000000)
    expect(dvn2014.totalCapex.components.acquisitionsOfPropertyEquipmentAndBusinesses).toBe(6462000000)
    expect(dvn2014.totalCapex.components.capitalExpendituresCashFlowLine).toBe('Capital expenditures')
    expect(dvn2014.totalCapex.components.acquisitionsCashFlowLine).toBe('Acquisitions of property, equipment and businesses')
    const dvn2016 = record('DVN', 2016)
    expect(dvn2016.totalCapex.components.capitalExpenditures).toBe(2330000000)
    expect(dvn2016.totalCapex.components.acquisitionsOfPropertyEquipmentAndBusinesses).toBe(1641000000)
  })

  it('captures pre-hedge realized prices that bracket the cycle', () => {
    expect(record('EOG', 2014).realizedPricePreHedge.values.crudeOilPerBbl).toBe(92.58)
    expect(record('EOG', 2016).realizedPricePreHedge.values.crudeOilPerBbl).toBe(41.76)
    expect(record('DVN', 2014).realizedPricePreHedge.values.boePerBoe).toBe(40.33)
    expect(record('DVN', 2016).realizedPricePreHedge.values.boePerBoe).toBe(18.72)
    expect(record('FANG', 2014).realizedPricePreHedge.values.oilPerBbl).toBe(83.48)
    expect(record('FANG', 2016).realizedPricePreHedge.values.oilPerBbl).toBe(40.70)
  })

  it('rebuilds deterministically and passes its own check', async () => {
    const { checkEvidence } = await import('../../scripts/research/v4-oilgas-trial-extraction.mjs')
    const result = checkEvidence()
    expect(result.ok).toBe(true)
    expect(result.issues).toEqual([])
  })
})
