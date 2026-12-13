import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { reconcilePublishedOutcome } from '../../scripts/research/v4-published-outcome.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const panel = read('scripts/research/v4-final-holdout-panel-2016.json')
const claimEvents = read('scripts/research/v4-evidence/published-outcome-claim-corrections-2016.json').distributions
const evidence = ticker => structuredClone(panel.companies.find(row => row.ticker === ticker))

function outcome (company) {
  return reconcilePublishedOutcome(company, { decisionAt: company.decisionAt, entryAt: company.entryAt,
    discountRatePct: 10, claimEvents: claimEvents.filter(event => event.cik === company.cik) })
}

describe('published candidate outcome evidence', () => {
  it('uses verified outcome cash for a company with a short model-entry history', () => {
    const company = evidence('PYPL')
    expect(company.status).toBe('eligible')
    expect(outcome(company)).toMatchObject({ status: 'resolved', outcomeYears: 10,
      ownershipEvidence: { shareEvidence: true, cashEvidence: true, claimEvidence: true } })
  })

  it('requires timely entry shares and matched cash and capex filings', () => {
    const stale = evidence('KHC')
    expect(outcome(stale)).toMatchObject({ status: 'unresolved', ownershipEvidence: { shareEvidence: false } })
    const timely = evidence('PM')
    expect(outcome(timely)).toMatchObject({ status: 'resolved', ownershipEvidence: { shareEvidence: true } })
    const wrongFiling = evidence('PYPL')
    const capex = wrongFiling.observations[0].inputEvidence.find(row => row.inputRole === 'capital-expenditure')
    capex.source = 'https://www.sec.gov/Archives/edgar/another-filing'
    expect(outcome(wrongFiling)).toMatchObject({ status: 'unresolved', ownershipEvidence: { cashEvidence: false } })
  })

  it('withholds an outcome when a verified post-entry distribution changes the original claim', () => {
    const company = evidence('WDC')
    expect(company.corporateActionAttribution.status).toBe('resolved')
    expect(outcome(company)).toMatchObject({ status: 'unresolved', values: null,
      ownershipEvidence: { claimEvidence: false, distributions: [{ ticker: 'SNDK', effectiveAt: '2025-02-21' }] } })
  })
})
