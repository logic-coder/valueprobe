import assert from 'node:assert/strict'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

const VALIDATION_REPORT_FILE = 'public/research/v4-research-validation.json'

function readValidationReport () {
  try {
    return read('../../' + VALIDATION_REPORT_FILE)
  } catch {
    return null
  }
}

function safeResearchArtifactContract (report) {
  try {
    const result = validateV4ResearchArtifact(report)
    return {
      valid: result?.valid === true,
      issues: Array.isArray(result?.issues) ? result.issues : ['V4_RESEARCH_CONTRACT_INVALID'],
    }
  } catch (error) {
    return { valid: false, issues: ['V4_RESEARCH_CONTRACT_UNREADABLE', String(error?.message ?? error)] }
  }
}

function safeDerivedPublicationClaim (report) {
  try {
    return deriveV4PublicationClaim(report)
  } catch {
    return null
  }
}

function currentPolicyBindingIssues (report, { protocol, publishedCandidate, policyVersion, policyV4Hash }) {
  const issues = []
  if (report?.releaseCandidatePolicySha256 !== policyV4Hash) issues.push('policy hash does not match the selected policy')
  if (report?.policyVersion !== policyVersion) issues.push('policy version does not match the selected policy')
  if (protocol?.evaluationCandidate !== publishedCandidate) issues.push('registered evaluation candidate mismatch')
  if (report?.finalHoldout?.tenYearSafetyMargin?.candidate !== publishedCandidate) issues.push('ten-year candidate mismatch')
  if (report?.riskBudget?.engineering?.independentApproval === true) {
    let review
    try {
      review = validateIndependentReviewEvidence(report)
    } catch (error) {
      review = { valid: false, issues: ['independent-review evidence unreadable: ' + String(error?.message ?? error)] }
    }
    if (!review.valid) issues.push(...review.issues)
  }
  return issues
}

export function evaluatePublicationClaim ({
  claim = V4_PUBLICATION_CLAIM,
  policyVersion = POLICY_VERSION,
  policyV4Hash = POLICY_V4_HASH,
  report = readValidationReport(),
  protocol = V4_RESEARCH_PROTOCOL,
  publishedCandidate = PUBLISHED_V4_CANDIDATE,
} = {}) {
  if (policyVersion === 'v3') return { policyVersion, claim: 'v3-baseline' }
  assert.ok(V4_RELEASE_CLAIMS.includes(claim), `Unknown published claim: ${claim}`)
  const reportPolicySha256 = report?.releaseCandidatePolicySha256 ?? null
  const matchesCurrentPolicy = reportPolicySha256 === policyV4Hash
  const contract = report ? safeResearchArtifactContract(report) : null
  const supported = matchesCurrentPolicy && contract?.valid === true ? safeDerivedPublicationClaim(report) : null
  const bindingIssues = report && matchesCurrentPolicy && contract?.valid === true
    ? currentPolicyBindingIssues(report, { protocol, publishedCandidate, policyVersion, policyV4Hash })
    : []
  const supportedForCurrentPolicy = matchesCurrentPolicy && contract?.valid === true && bindingIssues.length === 0 ? supported : null
  const reportSummary = {
    file: VALIDATION_REPORT_FILE,
    present: report !== null && report !== undefined,
    policySha256: reportPolicySha256,
    matchesCurrentPolicy,
    contractValid: contract ? contract.valid : null,
    contractIssues: report ? (contract?.issues ?? []) : null,
    bindingIssues: report ? bindingIssues : null,
    status: report?.status ?? null,
  }

  // research-preview is the weakest public claim: it asserts that long-horizon
  // validation is incomplete, not that a validation report supports a stronger
  // claim. A stale or absent report for the selected policy must therefore not
  // block publishing that honest preview. Record the mismatch instead.
  if (claim === 'research-preview') {
    return {
      policyVersion,
      publishedClaim: claim,
      currentPolicySha256: policyV4Hash,
      validationReport: reportSummary,
      supportedClaimForCurrentPolicy: supportedForCurrentPolicy ? supportedForCurrentPolicy.claim : null,
      evidenceForCurrentPolicy: supportedForCurrentPolicy ? supportedForCurrentPolicy.evidence : null,
      releaseAllowed: true,
      reason: !report
        ? 'No validation report present; research-preview makes no validated-evidence claim.'
        : !matchesCurrentPolicy
          ? 'No matching validation report for the selected policy; research-preview makes no validated-evidence claim.'
          : contract?.valid !== true
            ? 'The validation report for the selected policy fails its contract; research-preview is allowed without claiming its evidence.'
            : bindingIssues.length > 0
              ? 'The validation report cannot support the published candidate or valid independent-review binding; research-preview is allowed without claiming its evidence.'
              : 'Published claim is at or below the claim supported for the selected policy.',
    }
  }

  // validated: every layer must be complete, pass, and bind to the selected
  // policy. A report for another policy hash is not evidence for this policy.
  assert.ok(report, 'A validated claim requires a research validation report')
  assert.ok(contract.valid, `The research artifact failed its contract: ${contract.issues.join(', ')}`)
  assert.equal(protocol.evaluationCandidate, publishedCandidate,
    'The registered release evaluation must score the published candidate')
  assert.equal(report.finalHoldout?.tenYearSafetyMargin?.candidate, publishedCandidate,
    'The ten-year report must score the published candidate')
  assert.equal(report.policyVersion, policyVersion, 'Release validation must match the selected policy version')
  assert.equal(report.releaseCandidatePolicySha256, policyV4Hash, 'Release validation must match the selected policy hash')
  if (report.riskBudget?.engineering?.independentApproval === true) {
    let review
    try {
      review = validateIndependentReviewEvidence(report)
    } catch (error) {
      review = { valid: false, issues: ['independent-review evidence unreadable: ' + String(error?.message ?? error)] }
    }
    assert.ok(review.valid, `Independent review is marked complete but its evidence is invalid: ${review.issues.join(', ')}`)
  }
  assert.equal(publicationClaimIssue(report, claim), null)
  const validatedSupported = supported ?? safeDerivedPublicationClaim(report)
  assert.ok(validatedSupported, 'Validated claim evidence could not be derived')
  return {
    policyVersion,
    publishedClaim: claim,
    currentPolicySha256: policyV4Hash,
    validationReport: reportSummary,
    supportedClaimForCurrentPolicy: validatedSupported.claim,
    evidenceForCurrentPolicy: validatedSupported.evidence,
    releaseAllowed: true,
    reason: 'All empirical evidence layers passed for the selected policy and the independent review evidence is valid.',
  }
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

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-published-candidate-replay.mjs')) {
  if (process.argv.includes('--check-claim') || process.argv.includes('--require-ready')) {
    console.log(JSON.stringify(evaluatePublicationClaim(), null, 2))
  } else {
    replayPublishedCandidate()
  }
}
