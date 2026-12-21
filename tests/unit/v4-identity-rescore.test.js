import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildRescoreSummary,
  verifyRescoreSummary,
} from '../../scripts/research/v4-identity-rescore-summary.mjs'

const root = process.cwd()
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const summary = buildRescoreSummary(root)

describe('2013Q1 corrected identity re-score (provisional WIKI same-date close)', () => {
  it('replaces exactly the five wrong settlement rows and keeps the rest of the evidence intact', () => {
    const corrected = read('scripts/research/v4-evidence/spy-500-2013q1-corrected-quote-evidence.json')
    expect(corrected.correctionsApplied).toHaveLength(5)
    const tickers = new Set(corrected.securities.map((row) => row.ticker))
    for (const ticker of ['CMCSA', 'BK', 'PRU', 'SLM', 'BHI']) expect(tickers.has(ticker)).toBe(true)
    for (const ticker of ['CCZ', 'BNY', 'PFH', 'SLMBP', 'BKR']) expect(tickers.has(ticker)).toBe(false)
    expect(corrected.securities).toHaveLength(149)
    const by = Object.fromEntries(corrected.securities.map((row) => [row.ticker, row]))
    expect(by.CMCSA).toMatchObject({ cik: 1166691, cusip: '20030N101', previousCloseUSD: 40.165 })
    expect(by.BK).toMatchObject({ cik: 1390777, previousCloseUSD: 30.06 })
    expect(by.PRU).toMatchObject({ cik: 1137774, previousCloseUSD: 68.97 })
    expect(by.SLM).toMatchObject({ cik: 1032033, cusip: '78442P106', previousCloseUSD: 23.74 })
    expect(by.BHI).toMatchObject({ cik: 808362, cusip: '057224107', previousCloseUSD: 45.48 })
    expect(by.CMCSA.priceSource.splitRatio).toBe(1)
  })

  it('uses the verified WIKI archive as a same-date alternative and records its cross-check limits', () => {
    const wiki = read('scripts/research/v4-evidence/spy-500-2013q1-wiki-close-evidence.json')
    expect(wiki.archiveVerified).toBe(true)
    expect(wiki.source.archiveObjectMd5).toBe('351e06d74790417d90fadbe8ed2b642d')
    expect(wiki.source.archiveObjectSha256).toBe('adfd226694c6f3ec2c56b585d973764180a39a3ec516601721e90096dc1de94f')
    expect(wiki.source.field).toBe('close')
    expect(wiki.source.adjusted).toBe(false)
    expect(wiki.counts).toMatchObject({ verifiedCommonChecked: 144, verifiedCommonMatchesWithinHalfCent: 133, verifiedCommonMissing: 2, verifiedCommonDiffering: 9 })
    expect(wiki.verifiedCommonMissing.sort()).toEqual(['AA', 'NWSA'])
    expect(wiki.verifiedCommonDiffering.map((row) => row.ticker)).toContain('AMZN')
    for (const ticker of ['CMCSA', 'BK', 'PRU', 'SLM', 'BHI']) expect(wiki.bars[ticker]['2013-05-31'].split_ratio).toBe(1)
    for (const ticker of ['CCZ', 'BNY', 'PFH', 'SLMBP', 'BKR']) expect(wiki.bars[ticker]).toBeUndefined()
  })

  it('rebuilds corrected entry and outcome rows without touching the original artifacts', () => {
    const entry = read('scripts/research/v4-evidence/spy-500-v4-entry-replay-2013q1-corrected.json')
    const outcome = read('scripts/research/v4-evidence/spy-500-v4-outcome-preview-2013q1-corrected.json')
    expect(entry.counts).toMatchObject({ quoteMatchedRows: 149, restoredFactsCiks: 150, v3Estimates: 125, v4Outputs: 125, v4PointEstimates: 88, v4PositiveSignals: 35, v3PositiveSignalsWithPrice: 48 })
    expect(outcome.counts ?? { estimated: outcome.estimated, resolved: outcome.resolved }).toMatchObject({ estimated: 125, resolved: 113 })
    const byTicker = Object.fromEntries(outcome.rows.map((row) => [row.ticker, row.classification]))
    expect(byTicker.CMCSA).toBe('continuation-dependent')
    expect(byTicker.BK).toBe('continuation-dependent')
    expect(byTicker.PRU).toBe('insufficient-evidence')
    expect(byTicker.SLM).toBe('insufficient-evidence')
    expect(byTicker.BHI).toBe('insufficient-evidence')
    expect(outcome.rows.find((row) => row.ticker === 'BHI').reasons).toContain('no-facts-or-shares')
    expect(outcome.rows.find((row) => row.ticker === 'BK').classification).toBe('continuation-dependent')
  })

  it('keeps the corrected verdict shadow/GO, reports all gate changes and preserves the primary estimate', () => {
    expect(summary.status).toBe('provisional-corrected-rescore-using-verified-wiki-same-date-close')
    expect(summary.correctedScore.decision).toBe('shadow')
    expect(summary.correctedScore.failedGates).toEqual([])
    expect(summary.correctedScore.primary).toMatchObject({
      estimate: 0.08550724637681162, lower95: 0.0059970014992503096, upper95: 0.17210144927536236, clusters: 46, passes: true,
    })
    expect(summary.changed.primaryEstimateSame).toBe(true)
    expect(summary.changed.v3Estimates).toEqual([124, 125])
    expect(summary.changed.v3PositiveSignals).toEqual([49, 48])
    expect(summary.changed.v43Signals).toEqual([32, 31])
    expect(summary.changed.supportedOpportunities).toEqual([5, 4])
    expect(summary.changed.missedOpportunityRate).toEqual([0.6, 0.5])
    expect(summary.changed.failedGates).toEqual([[], []])
    expect(summary.correctedScore.missedOpportunity.candidateMissed).toEqual(['EOG', 'TRIP'])
    expect(summary.correctedScore.sample.v43UnresolvedShare).toBeCloseTo(0.03225806451612903, 12)
    expect(summary.correctedScore.gates.maximumRefusalRate.observed).toBeCloseTo(0.1610738255033557, 12)
    expect(summary.conclusion.primaryStillPasses).toBe(true)
    expect(summary.conclusion.caveats.join(' ')).toContain('cnsfails201306a.zip')
  })

  it('verifies byte-for-byte and leaves the original score unchanged', () => {
    expect(verifyRescoreSummary(root)).toMatchObject({ ok: true })
    const audit = read('scripts/research/v4-evidence/spy-500-2013q1-identity-audit-2026-12-20.json')
    expect(summary.originalArtifacts.originalScore.sha256).toBe(audit.originalArtifactsSha256.score)
    expect(summary.originalArtifacts.originalEntry.sha256).toBe(audit.originalArtifactsSha256.entryReplay)
    expect(summary.originalArtifacts.originalOutcome.sha256).toBe(audit.originalArtifactsSha256.outcomePreview)
    expect(summary.conclusion.caveats.join(' ')).toContain('Original protocol, score, decision and evidence files are unchanged')
  })
})
