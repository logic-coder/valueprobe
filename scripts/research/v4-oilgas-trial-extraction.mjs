import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const EVIDENCE_PATH = resolve(ROOT, 'docs/evidence/v4-oilgas-trial-extraction-2026-12-29.json')
const FILINGS_PATH = resolve(ROOT, 'scripts/research/v4-evidence/v4-oilgas-trial-filings-2026-12-29.json')
const COMPANYFACTS_DIR = resolve(ROOT, 'tmp-oilgas-trial-2026-12-29/raw/companyfacts')

const filings = JSON.parse(readFileSync(FILINGS_PATH, 'utf8'))

// ---- XBRL capex / hedge values verified against companyfacts (tag + accession pinned) ----
// These are the cash-flow-statement / income-statement values as tagged in the first-filed 10-K.
const xbrl = {
  EOG: {
    2014: {
      capexOilAndGasPropertyAndEquipment: { tag: 'PaymentsToAcquireOilAndGasPropertyAndEquipment', value: 7519667000, accession: '0000821189-15-000010', unit: 'USD' },
      capexOtherPropertyPlantAndEquipment: { tag: 'PaymentsToAcquireOtherPropertyPlantAndEquipment', value: 727138000, accession: '0000821189-15-000010', unit: 'USD' },
      hedgeMtmIncomeStatement: { tag: 'UnrealizedGainLossOnDerivativesAndCommodityContracts (income-statement mark-to-market line)', value: 834273000, accession: '0000821189-15-000010', unit: 'USD' },
    },
    2016: {
      capexOilAndGasPropertyAndEquipment: { tag: 'PaymentsToAcquireOilAndGasPropertyAndEquipment', value: 2489756000, accession: '0000821189-17-000017', unit: 'USD' },
      capexOtherPropertyPlantAndEquipment: { tag: 'PaymentsToAcquireOtherPropertyPlantAndEquipment', value: 93039000, accession: '0000821189-17-000017', unit: 'USD' },
      hedgeMtmIncomeStatement: { tag: 'UnrealizedGainLossOnDerivativesAndCommodityContracts (income-statement mark-to-market line)', value: -99608000, accession: '0000821189-17-000017', unit: 'USD' },
    },
  },
  DVN: {
    2014: {
      capitalExpenditures: { tag: 'PaymentsToAcquireProductiveAssets', cashFlowLine: 'Capital expenditures', value: 6988000000, accession: '0001193125-15-056497', unit: 'USD' },
      acquisitionsOfPropertyEquipmentAndBusinesses: { tag: 'PaymentsToAcquirePropertyPlantAndEquipment', cashFlowLine: 'Acquisitions of property, equipment and businesses', value: 6462000000, accession: '0001193125-15-056497', unit: 'USD' },
      hedgeIncomeStatement: { tag: 'GainLossOnOilAndGasHedgingActivity', value: 1989000000, accession: '0001193125-15-056497', unit: 'USD' },
    },
    2016: {
      capitalExpenditures: { tag: 'PaymentsToAcquireProductiveAssets', cashFlowLine: 'Capital expenditures', value: 2330000000, accession: '0001564590-17-001607', unit: 'USD' },
      acquisitionsOfPropertyEquipmentAndBusinesses: { tag: 'PaymentsToAcquirePropertyPlantAndEquipment', cashFlowLine: 'Acquisitions of property, equipment and businesses', value: 1641000000, accession: '0001564590-17-001607', unit: 'USD' },
      hedgeIncomeStatement: { tag: 'GainLossOnOilAndGasHedgingActivity', value: -201000000, accession: '0001564590-17-001607', unit: 'USD' },
    },
  },
  FANG: {
    2014: {
      capexOilAndGasProperty: { tag: 'PaymentsToAcquireOilAndGasProperty', value: 845826000, accession: '0001539838-15-000005', unit: 'USD' },
      hedgeDerivativeNetIncomeStatement: { tag: 'DerivativeInstrumentsNotDesignatedAsHedgingInstrumentsGainLossNet (fair-value component)', value: 117109000, accession: '0001539838-15-000005', unit: 'USD' },
    },
    2016: {
      capexOilAndGasProperty: { tag: 'PaymentsToAcquireOilAndGasProperty', value: 611280000, accession: '0001539838-17-000009', unit: 'USD' },
      hedgeDerivativeNetIncomeStatement: { tag: 'DerivativeInstrumentsNotDesignatedAsHedgingInstrumentsGainLossNet (fair-value component)', value: -25345000, accession: '0001539838-17-000009', unit: 'USD' },
    },
  },
}

// ---- Document-extracted values (production / pre-hedge price / cash settlement) ----
// Extracted by targeted parsing of the first-filed 10-K HTML tables (Item 1 wellhead volumes and prices /
// Item 7 MD&A / derivative note / cash-flow statement). Each carries source location, period, unit and caliber.
const doc = {
  EOG: {
    2014: {
      productionSource: 'Item 1 "Wellhead Volumes and Prices" and Item 7 MD&A production table (Total row)',
      production: { crudeOilAndCondensate: 288.9, ngl: 80.3, naturalGas: 1353, boe: 594.7, totalMMBoe: 217.1 },
      productionUnit: 'crude/NGL in MBbld (thousand barrels per day, daily); natural gas in MMcfd (daily); BOE in MBoed (daily) and MMBoe (annual)',
      priceSource: 'Item 1 "Wellhead Volumes and Prices" average prices table (Composite row); footnote (4): excludes the impact of financial commodity derivative instruments',
      pricePreHedge: { crudeOilPerBbl: 92.58, nglPerBbl: 31.91, naturalGasPerMcf: 3.88 },
      priceUnit: '$/Bbl (crude, NGL), $/Mcf (gas); composite (all areas)',
      settlementSource: 'Consolidated Statements of Cash Flows, line "Net Cash (Payments) Received from Settlements of Commodity Derivative Contracts"',
      cashSettlement: 34007000,
      settlementCaliber: 'net cash received from settlements of commodity derivative contracts (settled/realized), USD; EOG marks commodity derivatives to market through income, so this cash-flow line is the settlement figure',
    },
    2016: {
      productionSource: 'Item 1 "Wellhead Volumes and Prices" and Item 7 MD&A production table (Total row)',
      production: { crudeOilAndCondensate: 103.4, ngl: 29.9, naturalGas: 430, boe: 205.0, totalMMBoe: null },
      productionUnit: 'crude/NGL in MMBbl (million barrels, annual); natural gas in Bcf (annual); BOE in MMBoe (annual) — note EOG switched from daily (2014) to annual (2016) units',
      priceSource: 'Item 1 "Wellhead Volumes and Prices" average prices table (Composite row); footnote (4): excludes the impact of financial commodity derivative instruments',
      pricePreHedge: { crudeOilPerBbl: 41.76, nglPerBbl: 14.63, naturalGasPerMcf: 1.73 },
      priceUnit: '$/Bbl (crude, NGL), $/Mcf (gas); composite (all areas)',
      settlementSource: 'Consolidated Statements of Cash Flows, line "Net Cash (Payments) Received from Settlements of Commodity Derivative Contracts"',
      cashSettlement: -22219000,
      settlementCaliber: 'net cash (payments) received from settlements of commodity derivative contracts (settled/realized), USD',
    },
  },
  DVN: {
    2014: {
      productionSource: 'Item 7 MD&A production table (Total North America row), by product',
      production: { oil: 158, bitumen: 56, naturalGas: 1920, ngl: 139, totalBoe: 673 },
      productionUnit: 'oil/bitumen/NGL in MBbls/d (thousand barrels per day, daily); gas in MMcf/d (daily); total in MBoe/d (daily)',
      priceSource: 'Item 7 MD&A realized-price table, "Realized price without hedges" row (pre-hedge, by product)',
      pricePreHedge: { oilPerBbl: 82.47, bitumenPerBbl: 55.88, naturalGasPerMcf: 3.90, nglPerBbl: 24.89, boePerBoe: 40.33 },
      priceUnit: '$/Bbl (oil, bitumen, NGL), $/Mcf (gas), $/Boe (combined)',
      settlementSource: 'Item 7 MD&A "Oil, Gas and NGL Derivatives" table (In millions): "Total cash settlements" row $55; "Total gains (losses) on fair value changes" row $1,934; sum "Oil, gas and NGL derivatives" $1,989 (agrees with the income-statement "gain (loss) on oil and gas hedging activity", XBRL GainLossOnOilAndGasHedgingActivity). Per-unit "Cash settlements of hedges" row in the realized-price table kept as a separate unit view.',
      cashSettlement: 55000000,
      fairValueChange: 1934000000,
      cashSettlementPerUnit: { oilPerBbl: 1.56, naturalGasPerMcf: -0.05, nglPerBbl: 0.02, boePerBoe: 0.22 },
      settlementCaliber: 'FY2014 "Total cash settlements" of $55 million is the amount recognized as a component of revenues in the period (MD&A "Oil, Gas and NGL Derivatives" table); fair-value changes on open derivatives of $1,934 million are presented separately. $55m + $1,934m = $1,989m equals the income-statement "gain (loss) on oil and gas hedging activity". This is the period-recognized settlement amount; the timing of actual cash receipts/payments can differ. Per-unit "Cash settlements of hedges" kept as a separate unit view.',
    },
    2016: {
      productionSource: 'Item 7 MD&A production table (Total row), by product',
      production: { oil: 151, bitumen: 109, naturalGas: 1413, ngl: 116, totalBoe: 611 },
      productionUnit: 'oil/bitumen/NGL in MBbls/d (daily); gas in MMcf/d (daily); total in MBoe/d (daily)',
      priceSource: 'Item 7 MD&A realized-price table, "Realized price without hedges" row (pre-hedge, by product)',
      pricePreHedge: { oilPerBbl: 36.72, bitumenPerBbl: 19.82, naturalGasPerMcf: 1.84, nglPerBbl: 9.81, boePerBoe: 18.72 },
      priceUnit: '$/Bbl (oil, bitumen, NGL), $/Mcf (gas), $/Boe (combined)',
      settlementSource: 'Item 7 MD&A "Oil, Gas and NGL Derivatives" table (In millions): "Total cash settlements" row $(11); "Total gains (losses) on fair value changes" row $(190); sum "Oil, gas and NGL derivatives" $(201) (agrees with the income-statement "gain (loss) on oil and gas hedging activity", XBRL GainLossOnOilAndGasHedgingActivity). Per-unit "Cash settlements of hedges" row in the realized-price table kept as a separate unit view.',
      cashSettlement: -11000000,
      fairValueChange: -190000000,
      cashSettlementPerUnit: { oilPerBbl: -0.74, naturalGasPerMcf: 0.07, nglPerBbl: -0.11, boePerBoe: -0.05 },
      settlementCaliber: 'FY2016 "Total cash settlements" of $(11) million is the amount recognized as a component of revenues in the period; fair-value changes on open derivatives of $(190) million are presented separately. $(11)m + $(190)m = $(201)m equals the income-statement "gain (loss) on oil and gas hedging activity". Period-recognized settlement amount; timing of actual cash receipts/payments can differ. Per-unit view kept separately.',
    },
  },
  FANG: {
    2014: {
      productionSource: 'Item 7 MD&A / Item 1 production and average-price table (annual volumes and daily combined)',
      production: { oil: 5381576, naturalGas: 4345916, ngl: 1001991, combinedBoe: 7107886, dailyCombinedBoe: 19474 },
      productionUnit: 'oil/NGL in Bbl (annual), gas in Mcf (annual), combined in BOE (annual) and BOE/d (daily)',
      priceSource: 'Item 7 MD&A production table, "Average Prices" row (pre-hedge); a separate "hedged" price line is disclosed for later years',
      pricePreHedge: { oilPerBbl: 83.48, naturalGasPerMcf: 4.15, nglPerBbl: 28.39, combinedPerBoe: 69.74 },
      priceUnit: '$/Bbl (oil, NGL), $/Mcf (gas), $/BOE (combined)',
      settlementSource: 'Item 7 MD&A: "cash gain on settlement of derivative instruments"',
      cashSettlement: 10400000,
      settlementCaliber: 'cash gain on settlement of derivative instruments (settled/realized), USD; Diamondback does not designate commodity derivatives as hedges, so income also carries a fair-value change on open positions',
      disclosedTotalCapex: 1403400000,
      disclosedCapexSource: 'Item 7 MD&A: "total capital expenditures, including expenditures for leasehold acquisitions, drilling and infrastructure, were approximately $1,403.4 million"',
      capexComponents: { drillingCompletionAndInfrastructure: 499848000, acquisitionOfLeaseholdInterests: 845826000, acquisitionOfMineralInterests: 57689000, componentsTotal: 1403363000, componentsRoundsToDisclosedTotal: true },
      capexComponentsSource: 'Item 7 MD&A "Investing Activities" summary table ("Our investing activities for the years ended December 31, 2014, 2013 and 2012 are summarized in the following table"; in thousands): "Drilling, completion and infrastructure" $(499,848); "Acquisition of leasehold interests" $(845,826); "Acquisition of mineral interests" $(57,689). The three items total $1,403,363 thousand = $1,403.363 million, rounding to the disclosed approximately $1,403.4 million.',
      xbrlTagCaliber: 'PaymentsToAcquireOilAndGasProperty equals the "Acquisition of leasehold interests" line, $(845,826) thousand in FY2014',
    },
    2016: {
      productionSource: 'Item 7 MD&A / Item 1 production and average-price table (annual volumes and daily combined)',
      production: { oil: 11561921, naturalGas: 10728442, ngl: 2399441, combinedBoe: 15749436, dailyCombinedBoe: 43031 },
      productionUnit: 'oil/NGL in Bbl (annual), gas in Mcf (annual), combined in BOE (annual) and BOE/d (daily)',
      priceSource: 'Item 7 MD&A production table, "Average Prices" row (pre-hedge); separate "Oil, hedged" / "Average price, hedged" lines are post-hedge',
      pricePreHedge: { oilPerBbl: 40.70, naturalGasPerMcf: 2.10, nglPerBbl: 14.20, combinedPerBoe: 33.47 },
      priceUnit: '$/Bbl (oil, NGL), $/Mcf (gas), $/BOE (combined)',
      settlementSource: 'Item 7 MD&A: "cash gain on settlement of derivative instruments"',
      cashSettlement: 1200000,
      settlementCaliber: 'cash gain on settlement of derivative instruments (settled/realized), USD',
      disclosedTotalCapex: 1180100000,
      disclosedCapexSource: 'Item 7 MD&A: "total capital expenditures, including expenditures for leasehold acquisitions, drilling and infrastructure, were approximately $1,180.1 million"',
      xbrlTagCaliber: 'PaymentsToAcquireOilAndGasProperty equals the "Acquisition of leasehold interests" line, $(611,280) thousand in FY2016 (same MD&A investing-activities summary table)',
    },
  },
}

function verifyXbrl () {
  const issues = []
  if (!existsSync(COMPANYFACTS_DIR)) return { checked: false, skipped: true, issues: [] }
  for (const [ticker, years] of Object.entries(xbrl)) {
    const cik = filings.identityVerification.resolved[ticker].cik
    const path = resolve(COMPANYFACTS_DIR, 'CIK' + cik + '.json')
    if (!existsSync(path)) { issues.push(ticker + ' companyfacts missing'); continue }
    const facts = JSON.parse(readFileSync(path, 'utf8'))
    const gaap = (facts.facts && facts.facts['us-gaap']) || {}
    for (const [year, tags] of Object.entries(years)) {
      for (const ref of Object.values(tags)) {
        const baseTag = ref.tag.split(' ')[0].replace(/\s*\(.*/, '')
        const node = gaap[baseTag]
        if (!node) { issues.push(ticker + ' ' + year + ' ' + baseTag + ' absent'); continue }
        let found = false
        for (const unit of Object.keys(node.units || {})) {
          for (const fact of node.units[unit]) {
            if (fact.accn === ref.accession && fact.fy === Number(year) && fact.fp === 'FY' && fact.val === ref.value) found = true
          }
        }
        if (!found) issues.push(ticker + ' ' + year + ' ' + baseTag + ' value/accession mismatch')
      }
    }
  }
  return { checked: true, issues }
}

function buildEvidence () {
  const records = []
  for (const filing of filings.filings) {
    const { ticker, fiscalYear } = filing
    const d = doc[ticker][fiscalYear]
    const x = xbrl[ticker][fiscalYear]
    const isFang = ticker === 'FANG'
    const capexComponents = isFang
      ? { disclosedTotal: d.disclosedTotalCapex, xbrlOilAndGasProperty: x.capexOilAndGasProperty.value, xbrlTag: x.capexOilAndGasProperty.tag, xbrlTagCaliber: d.xbrlTagCaliber, xbrlAccession: x.capexOilAndGasProperty.accession }
      : ticker === 'DVN'
        ? { capitalExpenditures: x.capitalExpenditures.value, capitalExpendituresCashFlowLine: x.capitalExpenditures.cashFlowLine, capitalExpendituresTag: x.capitalExpenditures.tag, acquisitionsOfPropertyEquipmentAndBusinesses: x.acquisitionsOfPropertyEquipmentAndBusinesses.value, acquisitionsCashFlowLine: x.acquisitionsOfPropertyEquipmentAndBusinesses.cashFlowLine, acquisitionsTag: x.acquisitionsOfPropertyEquipmentAndBusinesses.tag, accession: x.capitalExpenditures.accession }
        : { oilAndGasPropertyAndEquipment: x.capexOilAndGasPropertyAndEquipment.value, otherPropertyPlantAndEquipment: x.capexOtherPropertyPlantAndEquipment.value, oilAndGasTag: x.capexOilAndGasPropertyAndEquipment.tag, otherTag: x.capexOtherPropertyPlantAndEquipment.tag, accession: x.capexOilAndGasPropertyAndEquipment.accession, total: x.capexOilAndGasPropertyAndEquipment.value + x.capexOtherPropertyPlantAndEquipment.value }
    if (isFang && d.capexComponents) {
      Object.assign(capexComponents, {
        drillingCompletionAndInfrastructure: d.capexComponents.drillingCompletionAndInfrastructure,
        acquisitionOfLeaseholdInterests: d.capexComponents.acquisitionOfLeaseholdInterests,
        acquisitionOfMineralInterests: d.capexComponents.acquisitionOfMineralInterests,
        componentsTotal: d.capexComponents.componentsTotal,
        componentsRoundsToDisclosedTotal: d.capexComponents.componentsRoundsToDisclosedTotal,
        componentsSource: d.capexComponentsSource,
        sourceUnits: 'USD thousands in the MD&A table; converted to dollars in this evidence',
      })
    }
    const totalCapex = {
      status: 'extracted',
      caliber: isFang
        ? 'company-disclosed total capital expenditures. FY2014: approximately $1,403.4 million, reconciled by the MD&A investing-activities summary table (in thousands) as Drilling, completion and infrastructure $499,848 + Acquisition of leasehold interests $845,826 + Acquisition of mineral interests $57,689 = $1,403,363 thousand = $1,403.363 million, which rounds to the disclosed total. The single XBRL tag PaymentsToAcquireOilAndGasProperty is the leasehold acquisition line ($845,826 thousand in FY2014; $611,280 thousand in FY2016), not the total. FY2016 disclosed total approximately $1,180.1 million is retained without a three-item split assertion.'
        : ticker === 'DVN'
          ? 'DVN cash-flow statement lists "Capital expenditures" (XBRL PaymentsToAcquireProductiveAssets) and "Acquisitions of property, equipment and businesses" (XBRL PaymentsToAcquirePropertyPlantAndEquipment) as SEPARATE lines; recorded separately, not merged. The non-GAAP "capitalized costs, including acquisitions" is the sum-of-both caliber, kept only as a cross-check.'
          : 'sum of PaymentsToAcquireOilAndGasPropertyAndEquipment and PaymentsToAcquireOtherPropertyPlantAndEquipment (gross cash capex); excludes business acquisitions',
      components: capexComponents,
    }
    const incomeStatementFigure = x.hedgeMtmIncomeStatement || x.hedgeIncomeStatement || x.hedgeDerivativeNetIncomeStatement || null
    const fairValueChange = d.fairValueChange !== undefined ? d.fairValueChange : null
    const settlementReconciliation = (d.cashSettlement !== undefined && fairValueChange !== null && incomeStatementFigure)
      ? { cashSettlement: d.cashSettlement, fairValueChange, sum: d.cashSettlement + fairValueChange, incomeStatementValue: incomeStatementFigure.value, matches: d.cashSettlement + fairValueChange === incomeStatementFigure.value }
      : null
    records.push({
      ticker, cik: filing.cik, fiscalYear,
      filing: { accession: filing.accession, filed: filing.filed, primaryDocument: filing.primaryDocument, url: filing.url, sha256: filing.sha256 },
      productionByProduct: { status: 'extracted', source: d.productionSource, values: d.production, unit: d.productionUnit, caliber: 'wellhead/net production as disclosed; BOE at 6:1 where stated' },
      realizedPricePreHedge: { status: 'extracted', source: d.priceSource, values: d.pricePreHedge, unit: d.priceUnit, caliber: 'pre-hedge average realized price (excludes derivative settlements)' },
      hedgeSettlementPnl: { status: 'extracted', source: d.settlementSource, caliber: d.settlementCaliber, cashSettlement: d.cashSettlement !== undefined ? d.cashSettlement : null, fairValueChange, cashSettlementPerUnit: d.cashSettlementPerUnit || null, incomeStatementFigure, settlementReconciliation },
      totalCapex,
      maintenanceCapex: { status: 'not-company-disclosed', categorization: 'unavailable-without-model', note: 'none of the six first-filed 10-Ks disclose maintenance capital expenditure; the word "maintenance" appears only as income-statement operating expense. A maintenance-capex figure would require a model estimate (e.g., D&A proxy or decline-based capex to hold production flat) and is therefore recorded as unavailable-without-model, never inferred silently.' },
    })
  }
  return {
    schemaVersion: 1,
    role: 'v4-oilgas-trial-extraction',
    generatedAt: '2026-12-29',
    evidenceUse: 'trial-collection-extraction',
    confirmatory: false,
    publicClaimEffect: 'none',
    notValidation: true,
    futureOutcomeRead: false,
    purpose: 'Public-source small-batch trial extraction for upstream oil and gas (EOG, DVN, FANG; FY2014 high / FY2016 low). Records production by product, pre-hedge realized price, hedge settlement gain/loss and total capex for each first-filed 10-K, with source, unit and caliber per value. Maintenance capex is categorised, not inferred. Diagnostic/trial only; no public valuation, policy or signal change.',
    identityVerification: filings.identityVerification,
    yearSelection: filings.yearSelection,
    dataPoints: filings.dataPoints,
    maintenanceCapexPolicy: filings.maintenanceCapexPolicy,
    extractionMethod: 'XBRL capex and hedge income-statement values were taken from SEC companyfacts and pinned by tag, accession and fiscal year; production, pre-hedge price and cash-settlement values were extracted by targeted parsing of the first-filed 10-K HTML tables (Item 1 wellhead volumes and prices, Item 7 MD&A, derivative note, cash-flow statement). Full cross-format automation is future work; values are pinned with provenance here.',
    xbrlSourceVerification: verifyXbrl(),
    records,
  }
}

function checkEvidence () {
  const issues = []
  const evidence = buildEvidence()
  if (!existsSync(EVIDENCE_PATH)) { return { ok: false, issues: ['evidence file missing'] } }
  const committed = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8'))
  const strip = (o) => { const c = JSON.parse(JSON.stringify(o)); delete c.xbrlSourceVerification; return c }
  if (JSON.stringify(strip(evidence)) !== JSON.stringify(strip(committed))) issues.push('rebuild differs from committed evidence')
  for (const issue of evidence.xbrlSourceVerification.issues) issues.push('xbrl: ' + issue)
  return { ok: issues.length === 0, issues, summary: { records: evidence.records.length, xbrlChecked: evidence.xbrlSourceVerification.checked } }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  if (process.argv.includes('--check')) {
    const result = checkEvidence()
    console.log(JSON.stringify(result, null, 2))
    process.exit(result.ok ? 0 : 1)
  }
  const evidence = buildEvidence()
  writeFileSync(EVIDENCE_PATH, JSON.stringify(evidence, null, 2) + '\n')
  console.log('wrote ' + EVIDENCE_PATH + ' records=' + evidence.records.length + ' xbrlChecked=' + evidence.xbrlSourceVerification.checked + ' issues=' + evidence.xbrlSourceVerification.issues.length)
}

export { buildEvidence, checkEvidence, EVIDENCE_PATH }
