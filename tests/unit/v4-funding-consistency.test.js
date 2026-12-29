import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fundingConsistentOwnerEarnings } from '../../src/lib/dcf.js'

const artifact = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const valued = Object.values(artifact.entries).filter((entry) => entry.status === 'ok')
const owner = valued.filter((entry) => entry.inputs.valuationPath === 'owner-funding-consistent')

describe('v4 funding-consistent owner path', () => {
  it('caps both growth stages at funding ROE so no published owner value depends on external equity', () => {
    expect(owner.length).toBeGreaterThan(0)
    for (const entry of owner) {
      const i = entry.inputs
      expect(i.growth, entry.symbol).toBeLessThanOrEqual(i.fundingRoe)
      expect(i.terminalGrowthRate, entry.symbol).toBeLessThanOrEqual(i.fundingRoe)
      expect(i.externalFunding, entry.symbol).toBe(false)
      expect(i.externalEquityFundingPv, entry.symbol).toBe(0)
      if (i.growthCappedByFundingRoe) expect(i.growthRequested, entry.symbol).toBeGreaterThan(i.fundingRoe)
      if (i.terminalGrowthCappedByFundingRoe) expect(i.terminalGrowthRequested, entry.symbol).toBeGreaterThan(i.fundingRoe)
    }
    expect(owner.filter((entry) => entry.inputs.growthCappedByFundingRoe)).toHaveLength(14)
    expect(owner.filter((entry) => entry.inputs.terminalGrowthCappedByFundingRoe)).toHaveLength(31)
  })

  it('never lets a terminal share fall outside [0,1] or a capped scenario be a point estimate', () => {
    expect(valued.filter((entry) => Number.isFinite(entry.terminalShare) && (entry.terminalShare < 0 || entry.terminalShare > 1))).toEqual([])
    expect(valued.filter((entry) => entry.inputs.comparability === 'comparable' && (entry.inputs.growthCappedByFundingRoe || entry.inputs.terminalGrowthCappedByFundingRoe))).toEqual([])
  })

  it('pins the SMIC H-share terminal cap and explains the remaining A/H input mismatch', () => {
    const h = artifact.entries['HKSE:00981']
    expect(h.value).toBeGreaterThan(0)
    expect(h.terminalShare).toBe(0)
    expect(h.inputs.terminalGrowthRequested).toBe(4)
    expect(h.inputs.terminalGrowthRate).toBe(3.1518)
    expect(h.inputs.terminalGrowthCappedByFundingRoe).toBe(true)
    const smic = artifact.crossListing.find((row) => row.id === 'SMIC')
    expect(smic.status).toBe('input-mismatch')
    expect(smic.reasons).toEqual(expect.arrayContaining(['EPS_BASIS', 'VALUE_GAP']))
    expect(smic.aPointEstimateAllowed).toBe(false)
    expect(smic.hPointEstimateAllowed).toBe(false)
  })

  it('treats the exact g=ROE boundary as zero payout, not external funding', () => {
    const boundary = fundingConsistentOwnerEarnings({ base: 10, fundingRoe: 3.15, growth: 0, terminalGrowthRate: 3.15, discountRate: 10, years: 10, yearsOfTerminalGrowth: 10 })
    expect(boundary.externalFunding).toBe(false)
    expect(boundary.externalEquityPv).toBe(0)
    expect(boundary.payoutTerminal).toBe(0)
    expect(boundary.terminalShare).toBe(0)
  })
})
