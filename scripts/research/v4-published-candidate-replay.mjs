import assert from 'node:assert/strict'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { POLICY_V4, POLICY_V4_HASH, POLICY_VERSION } from '../../src/lib/policy.js'
import { V4_PUBLICATION_CLAIM } from '../../src/lib/publicationClaim.js'
import { deriveV4PublicationClaim, publicationClaimIssue, V4_RELEASE_CLAIMS } from '../lib/release-claim.mjs'
import { validateIndependentReviewEvidence } from './v4-go-readiness.mjs'
import { preparePublishedInputs } from './v4-published-replay.mjs'
import { PUBLISHED_V4_CANDIDATE, scoreV4FinalHoldout } from './v4-ten-year-safety-margin.mjs'
import { V4_RESEARCH_PROTOCOL } from './v4-research-protocol.mjs'
import { validateV4ResearchArtifact } from './v4-research-validation-lib.mjs'

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const riskBudget = read('./v4-research-risk-budget.json')
assert.equal(POLICY_V4.revision.ownerModel, PUBLISHED_V4_CANDIDATE)
const comparisonWarnings = ['CASH_UNAVAILABLE', 'ROUTE_UNVERIFIED', 'MODEL_DISAGREEMENT', 'TINY_PRICED_BASE']

function requirePublicationClaim () {
  if (POLICY_VERSION === 'v3') {
    console.log(JSON.stringify({ policyVersion: POLICY_VERSION, claim: 'v3-baseline' }))
    return
  }
  const report = read('../../public/research/v4-research-validation.json')
  assert.ok(validateV4ResearchArtifact(report).valid, 'The research artifact failed its contract')
  assert.equal(V4_RESEARCH_PROTOCOL.evaluationCandidate, PUBLISHED_V4_CANDIDATE,
    'The registered release evaluation must score the published candidate')
  assert.equal(report.finalHoldout?.tenYearSafetyMargin?.candidate, PUBLISHED_V4_CANDIDATE,
    'The ten-year report must score the published candidate')
  assert.equal(report.releaseCandidatePolicySha256, POLICY_V4_HASH, 'Release validation must match the selected policy hash')
  if (report.riskBudget?.engineering?.independentApproval === true) {
    const review = validateIndependentReviewEvidence(report)
    assert.ok(review.valid, `Independent review is marked complete but its evidence is invalid: ${review.issues.join(', ')}`)
  }
  assert.ok(V4_RELEASE_CLAIMS.includes(V4_PUBLICATION_CLAIM), `Unknown published claim: ${V4_PUBLICATION_CLAIM}`)
  const supported = deriveV4PublicationClaim(report)
  assert.equal(publicationClaimIssue(report, V4_PUBLICATION_CLAIM), null)
  console.log(JSON.stringify({ policyVersion: POLICY_VERSION, publishedClaim: V4_PUBLICATION_CLAIM, supportedClaim: supported.claim, evidence: supported.evidence }, null, 2))
}

function replayPublishedCandidate () {
  const currentInputs = process.argv.includes('--current-inputs')
  const { panel, panelSha256, publishedValues, publishedOutcomes, claimEvidenceSha256 } = preparePublishedInputs({ currentInputs })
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

if (process.argv.includes('--check-claim') || process.argv.includes('--require-ready')) requirePublicationClaim()
else replayPublishedCandidate()
