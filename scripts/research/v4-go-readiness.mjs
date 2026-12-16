/**
 * v4 GO Readiness Gate
 *
 * Collects ALL unmet conditions and exits non-zero with a JSON summary.
 * Does NOT short-circuit on the first failure.
 *
 * Usage:
 *   node scripts/research/v4-go-readiness.mjs
 *   npm run research:v4:go-gate
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..', '..')

const readJson = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'))
const sha256 = (p) => createHash('sha256').update(readFileSync(resolve(root, p))).digest('hex')

// Only the immutable inputs reviewed before sign-off belong here. The risk budget
// and validation report are rewritten while approval is recorded, so hashing
// them inside the approval record would be self-referential.
const REVIEW_ARTIFACT_FILES = {
  freeze: 'scripts/research/v4-diagnostic-sample-freeze.json',
  panel: 'scripts/research/v4-release-outcome-panel-2015.json',
  score: 'public/research/v4-release-sample-outcome-score.json',
}

export function reviewArtifactHashes () {
  return Object.fromEntries(Object.entries(REVIEW_ARTIFACT_FILES).map(([key, path]) => [key, sha256(path)]))
}

const REQUIRED_RELEASE_GATES = [
  'minimumResolvedSignals',
  'maximumUnresolvedShare',
  'economicMargin',
  'maximumRefusalRate',
  'coverageNonInferiority',
  'maximumMissedOpportunityRegression',
  'minimumPaired',
  'pairedNull',
  'maximumSubgroupOverturnRegression',
  'comparisonCoverageNonInferiority',
]

/**
 * Run freeze hash verification and return the result.
 * Returns { pass: boolean, mismatches: [...] }
 */
function verifyFreezeHashes () {
  const freeze = readJson('scripts/research/v4-diagnostic-sample-freeze.json')
  const mismatches = []
  let total = 0
  let passed = 0

  for (const [key, entry] of Object.entries(freeze.hashes ?? {})) {
    total += 1
    try {
      const actual = sha256(entry.file)
      if (actual === entry.sha256) {
        passed += 1
      } else {
        mismatches.push({ key, file: entry.file, expected: entry.sha256, actual })
      }
    } catch (err) {
      mismatches.push({ key, file: entry.file, error: err.message })
    }
  }

  for (const [index, shard] of (freeze.outcomeFactsShards ?? []).entries()) {
    total += 1
    try {
      const actual = sha256(shard.file)
      if (actual === shard.sha256) {
        passed += 1
      } else {
        mismatches.push({ key: `outcomeFactsShard[${index}]`, file: shard.file, expected: shard.sha256, actual })
      }
    } catch (err) {
      mismatches.push({ key: `outcomeFactsShard[${index}]`, file: shard.file, error: err.message })
    }
  }

  return { pass: mismatches.length === 0, total, passed, mismatches }
}

/**
 * Validate independent review evidence structure.
 * Returns { valid: boolean, issues: [...] }
 */
export function validateIndependentReviewEvidence (report, { expectedArtifacts = reviewArtifactHashes() } = {}) {
  const issues = []
  const evidence = report.riskBudget?.engineeringEvidence?.independentApproval

  if (!evidence || evidence === null) {
    issues.push('independentReview evidence missing')
    return { valid: false, issues }
  }

  if (!evidence.reviewer || typeof evidence.reviewer !== 'string') {
    issues.push('independentReview evidence missing reviewer')
  } else {
    // Reviewer must not be the project owner or implementer
    const reviewerLower = evidence.reviewer.toLowerCase()
    if (reviewerLower.includes('project owner') || reviewerLower.includes('implementer') || reviewerLower.includes('owner')) {
      issues.push('independentReview reviewer is the project owner/implementer, not independent')
    }
  }

  if (!evidence.independence || typeof evidence.independence !== 'string') {
    issues.push('independentReview evidence missing independence statement')
  }

  if (!evidence.at || typeof evidence.at !== 'string') {
    issues.push('independentReview evidence missing date')
  }

  if (!Array.isArray(evidence.commands) || evidence.commands.length === 0) {
    issues.push('independentReview evidence missing commands')
  }

  if (!evidence.result || typeof evidence.result !== 'string') {
    issues.push('independentReview evidence missing result')
  }

  if (evidence.policyHash !== report.releaseCandidatePolicySha256) {
    issues.push('independentReview policyHash does not match validation report')
  }

  if (evidence.protocolHash !== report.protocolHash) {
    issues.push('independentReview protocolHash does not match validation report')
  }

  // Must include SHA-256 references to the immutable reviewed inputs and match them now.
  if (!evidence.artifactHashes || typeof evidence.artifactHashes !== 'object') {
    issues.push('independentReview evidence missing artifactHashes')
  } else {
    for (const [key, expected] of Object.entries(expectedArtifacts)) {
      if (evidence.artifactHashes[key] !== expected) {
        issues.push(`independentReview artifactHash mismatch: ${key}`)
      }
    }
  }

  return { valid: issues.length === 0, issues }
}

export function evaluateGoReadiness ({ report, score, freeze, independentReviewEvidence, freezeVerification, scoreFileHash } = {}) {
  // Allow injecting mocks for testing; otherwise read from files
  report = report ?? readJson('public/research/v4-research-validation.json')
  score = score ?? readJson('public/research/v4-release-sample-outcome-score.json')
  freeze = freeze ?? readJson('scripts/research/v4-diagnostic-sample-freeze.json')
  independentReviewEvidence = independentReviewEvidence ?? validateIndependentReviewEvidence(report)
  freezeVerification = freezeVerification ?? verifyFreezeHashes()

  const blockers = []

  // 1. Release sample score file SHA-256 matches report
  const scorePath = 'public/research/v4-release-sample-outcome-score.json'
  scoreFileHash = scoreFileHash ?? sha256(scorePath)
  if (report.releaseSample?.scoreSha256 !== scoreFileHash) {
    blockers.push(`releaseSample scoreSha256 mismatch: report=${report.releaseSample?.scoreSha256}, file=${scoreFileHash}`)
  }

  // 2. Score file hash matches freeze record (the frozen hash must exist)
  const freezeScoreHash = freeze.hashes?.score?.sha256
  if (!freezeScoreHash) {
    blockers.push('freeze score hash missing')
  } else if (freezeScoreHash !== scoreFileHash) {
    blockers.push(`freeze score hash mismatch: freeze=${freezeScoreHash}, file=${scoreFileHash}`)
  }

  // 3. score.passed === true
  if (score.passed !== true) {
    blockers.push('releaseSample.passed=false')
  }

  // 4. Every check in score.checks passes
  const checks = Array.isArray(score.checks) ? score.checks : []
  const presentGates = new Set(checks.map((c) => c.gate))
  const missingGates = REQUIRED_RELEASE_GATES.filter((gate) => !presentGates.has(gate))
  if (missingGates.length > 0) {
    blockers.push(`missing release gates: ${missingGates.join(', ')}`)
  }
  const failedChecks = checks.filter((c) => !c.passed).map((c) => c.gate)
  if (failedChecks.length > 0) {
    blockers.push(`failed release gates: ${failedChecks.join(', ')}`)
  }

  // 5. score.power.powered === true
  if (score.power?.powered !== true) {
    blockers.push('releaseSample.power.powered=false')
  }

  // 6. report.releaseSample.passed === true
  if (report.releaseSample?.passed !== true) {
    blockers.push('report.releaseSample.passed=false')
  }

  // 7. report.finalHoldout.tenYearSafetyMargin.passed === true
  if (report.finalHoldout?.tenYearSafetyMargin?.passed !== true) {
    blockers.push('finalHoldout.tenYearSafetyMargin.passed=false')
  }

  // 8. report.status === 'eligible-for-independent-review' and no blockers
  if (report.status !== 'eligible-for-independent-review') {
    blockers.push(`report.status=${report.status} (expected eligible-for-independent-review)`)
  }

  if (Array.isArray(report.promotion?.blockers) && report.promotion.blockers.length > 0) {
    blockers.push(`report.promotion.blockers non-empty: ${report.promotion.blockers.join(', ')}`)
  }

  // 9. independentApproval === true and evidence is valid
  if (report.riskBudget?.engineering?.independentApproval !== true) {
    blockers.push('independentApproval=false')
  }

  if (!independentReviewEvidence.valid) {
    blockers.push(...independentReviewEvidence.issues)
  }

  // 10. Freeze hash verification
  if (!freezeVerification.pass) {
    blockers.push(`freeze hash verification failed: ${freezeVerification.mismatches.length} mismatch(es)`)
  }

  // 11. Future new sample pre-registration (TODO for stage 4)
  // Not yet enforced; left as a documented TODO

  return {
    ready: blockers.length === 0,
    blockers,
  }
}

// CLI entry point — always run when invoked directly via node
if (process.argv[1] && process.argv[1].endsWith('v4-go-readiness.mjs')) {
  const result = evaluateGoReadiness()
  console.log(JSON.stringify(result, null, 2))
  process.exit(result.ready ? 0 : 1)
}
