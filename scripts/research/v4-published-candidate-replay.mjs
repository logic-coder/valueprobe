import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { fundamentalsFromFacts } from '../../src/data/providers/edgar-xbrl.js'
import { POLICY_V4, POLICY_V4_HASH, POLICY_VERSION, policyDiscountRate, publishedValue } from '../../src/lib/policy.js'
import { toStock } from '../../src/lib/stockRecord.js'
import { buildFinalHoldoutPanel } from './build-v4-research-panel.mjs'
import { reconcilePublishedOutcome } from './v4-published-outcome.mjs'
import { PUBLISHED_V4_CANDIDATE, scoreV4FinalHoldout } from './v4-ten-year-safety-margin.mjs'
import { V4_RESEARCH_PROTOCOL } from './v4-research-protocol.mjs'
import { validateV4ResearchArtifact } from './v4-research-validation-lib.mjs'

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const riskBudget = read('./v4-research-risk-budget.json')
assert.equal(POLICY_V4.revision.ownerModel, PUBLISHED_V4_CANDIDATE)
const comparisonWarnings = ['CASH_UNAVAILABLE', 'ROUTE_UNVERIFIED', 'MODEL_DISAGREEMENT', 'TINY_PRICED_BASE']

function requireReleaseEvidence () {
  if (POLICY_VERSION === 'v3') return
  const report = read('../../public/research/v4-research-validation.json')
  assert.ok(validateV4ResearchArtifact(report).valid, 'The research artifact failed its contract')
  assert.equal(V4_RESEARCH_PROTOCOL.evaluationCandidate, PUBLISHED_V4_CANDIDATE,
    'The registered release evaluation must score the published candidate')
  assert.equal(report.finalHoldout?.tenYearSafetyMargin?.candidate, PUBLISHED_V4_CANDIDATE,
    'The ten-year report must score the published candidate')
  assert.equal(report.finalHoldout?.tenYearSafetyMargin?.passed, true,
    'The published candidate must pass ten-year validation before deployment')
  assert.ok(report.finalHoldout.tenYearSafetyMargin.checks?.some(check => check.gate === 'comparisonCoverageNonInferiority' && check.passed === true),
    'The published candidate must preserve safe price-comparison coverage before deployment')
  assert.equal(report.status, 'eligible-for-independent-review', 'The release validation gates must pass')
  assert.equal(report.releaseCandidatePolicySha256, POLICY_V4_HASH, 'Release validation must match the selected policy hash')
  assert.equal(riskBudget.engineering.independentApproval, true, 'The release requires independent approval')
}

function replayPublishedCandidate () {
  const currentInputs = process.argv.includes('--current-inputs')
  const publishedValues = new Map()
  const { panel, panelSha256 } = buildFinalHoldoutPanel({ check: true,
    onPreparedInputs (cik, stock, annual, options, { symbol, facts }) {
      assert.ok(!publishedValues.has(cik), `Duplicate replay for issuer ${cik}`)
      if (currentInputs) {
        const { fields, financials } = fundamentalsFromFacts(symbol, facts)
        const currentStock = toStock({ ...fields, financials, price: stock.price, as_of: options.generatedAt, quote_as_of: stock.quote_as_of })
        publishedValues.set(cik, publishedValue(currentStock, financials.annual, options))
        return
      }
      publishedValues.set(cik, publishedValue(stock, annual, options))
    } })
  const claimBytes = readFileSync(new URL('./v4-evidence/published-outcome-claim-corrections-2016.json', import.meta.url))
  const { distributions } = JSON.parse(claimBytes)
  const claimEvidenceSha256 = createHash('sha256').update(claimBytes).digest('hex')
  assert.ok(distributions.every(event => panel.companies.some(company => company.cik === event.cik)))
  const publishedOutcomes = new Map(panel.companies.map(company => {
    const forecast = company.v3Forecasts.find(row => row.decisionAt === company.decisionAt)
    const discountRatePct = Number.isFinite(forecast?.rate?.yieldPct) ? policyDiscountRate(forecast.rate.yieldPct) : null
    return [company.cik, reconcilePublishedOutcome(company, {
      decisionAt: company.decisionAt, entryAt: forecast?.entryAt ?? null, discountRatePct,
      claimEvents: distributions.filter(event => event.cik === company.cik),
    })]
  }))
  const { securities, ...assessment } = scoreV4FinalHoldout(panel, [], riskBudget, { publishedValues, publishedOutcomes })
  assert.equal(assessment.panelSha256, panelSha256)
  const { baseline, challenger, checks } = assessment
  const pointComparisonChange = Number((challenger.comparisonRate - baseline.comparisonRate).toFixed(4))
  const comparisonLosses = securities.filter(row => row.v3.quoteComparable && !row[PUBLISHED_V4_CANDIDATE].quoteComparable)
  const comparisonLossWarnings = Object.fromEntries(comparisonWarnings.map(code =>
    [code, comparisonLosses.filter(row => row[PUBLISHED_V4_CANDIDATE].warnings.includes(code)).length]))
  const outcomeCapacity = {
    maximumPairedWithCurrentComparisons: securities.filter(row => row.v3.quoteComparable && row[PUBLISHED_V4_CANDIDATE].quoteComparable).length,
    maximumResolvedSignalsWithCurrentComparisons: challenger.signalCount,
  }
  const report = {
    role: 'retrospective-published-candidate-diagnostic', candidate: PUBLISHED_V4_CANDIDATE,
    ...(currentInputs ? { candidateInputPreparation: 'current-edgar' } : {}),
    policySha256: POLICY_V4_HASH, diagnosticPanelSha256: panelSha256, claimEvidenceSha256,
    assessment: { passed: assessment.passed, supportedOpportunities: assessment.supportedOpportunities, checks, baseline, challenger },
    pointComparisonChange, comparisonLossWarnings, outcomeCapacity,
    issuers: securities.map(row => ({ cik: row.cik, ticker: row.ticker, price: row.price, outcome: row.outcome.classification,
      ownershipEvidence: row.outcome.ownershipEvidence,
      v3: row.v3, v4: row[PUBLISHED_V4_CANDIDATE] })),
  }
  const target = new URL(currentInputs ? './v4-evidence/published-candidate-current-edgar-2016.json'
    : './v4-evidence/published-candidate-replay-2016.json', import.meta.url)
  const body = JSON.stringify(report, null, 2) + '\n'
  if (process.argv.includes('--check')) assert.ok(readFileSync(target, 'utf8') === body, 'The published-candidate replay differs from the archived output')
  else {
    const temporary = new URL(`${target.href}.tmp`)
    writeFileSync(temporary, body)
    renameSync(temporary, target)
  }
  console.log(JSON.stringify({ candidate: report.candidate, diagnosticsPassed: assessment.passed,
    resolved: baseline.outcomeResolvedCount, paired: checks.find(row => row.gate === 'minimumPaired').observed,
    v3: { values: baseline.outputCount, comparisons: baseline.comparisonCount, positive: baseline.signalCount },
    v4: { values: challenger.outputCount, comparisons: challenger.comparisonCount, positive: challenger.signalCount },
    comparisonLossWarnings, outcomeCapacity, failed: checks.filter(row => !row.passed).map(row => row.gate) }, null, 2))
}

if (process.argv.includes('--require-ready')) requireReleaseEvidence()
else replayPublishedCandidate()
