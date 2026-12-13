import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { preparePublishedInputs } from './v4-published-replay.mjs'
import { buildV4ResearchValidation, validateV4ResearchArtifact } from './v4-research-validation-lib.mjs'
import { scoreV4FinalHoldout } from './v4-ten-year-safety-margin.mjs'

const args = process.argv.slice(2)
const option = (name, fallback = null) => {
  const inline = args.find((arg) => arg.startsWith(`--${name}=`))
  if (inline) return inline.slice(name.length + 3)
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--') ? args[index + 1] : fallback
}
const root = process.cwd()
const panelPath = option('panel', 'scripts/research/v4-research-panel-2015.json')
const riskBudgetPath = option('risk-budget', 'scripts/research/v4-research-risk-budget.json')
const holdoutPath = option('holdout', 'scripts/research/v4-final-holdout-panel-2016.json')
const out = option('out', 'public/research/v4-research-validation.json')
const releaseScorePath = option('release-score', 'public/research/v4-release-sample-outcome-score.json')
const check = args.includes('--check')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const panel = readJson(panelPath)
const riskBudget = riskBudgetPath ? readJson(riskBudgetPath) : null
const holdoutPanel = holdoutPath ? readJson(holdoutPath) : null
// Score the sealed holdout the way the published policy writes, not through a
// flat ten-year proxy; the deploy gate reads this report.
const prepared = holdoutPanel ? preparePublishedInputs() : null
if (prepared) assert.deepEqual(JSON.parse(JSON.stringify(prepared.panel)), holdoutPanel, 'The sealed holdout panel is stale; rebuild it before validating')
const report = buildV4ResearchValidation(panel, { riskBudget, holdoutPanel,
  scoreTenYearHoldout: prepared
    ? (target, training, budget) => scoreV4FinalHoldout(target, training, budget,
      { publishedValues: prepared.publishedValues, publishedOutcomes: prepared.publishedOutcomes })
    : scoreV4FinalHoldout })
report.input = { panel: panelPath, riskBudget: riskBudgetPath, holdout: holdoutPath }
const historicalPanelPaths = [2010, 2011, 2012, 2013, 2014].map((year) => `scripts/research/pit-panel-${year}-issuer-cohort.json`).concat('scripts/research/pit-panel-2015-expanded.json')
report.historicalPanelInventory = {
  role: 'development-and-diagnostics-only',
  finalAcceptanceEligible: false,
  reason: 'Existing panels are reused issuer cohorts or survivor-only snapshots, not a new-company, new-period final holdout; histories shorter than ten years remain immature and missing data remains missing.',
  panels: historicalPanelPaths.map((path) => {
    const bytes = readFileSync(resolve(root, path))
    const historical = JSON.parse(bytes)
    const statuses = {}
    for (const company of historical.companies ?? []) statuses[company.status] = (statuses[company.status] ?? 0) + 1
    return { path, asOf: historical.asOf, companies: historical.companies?.length ?? 0, statuses, sha256: createHash('sha256').update(bytes).digest('hex'), membershipSemantics: path.includes('issuer-cohort') ? 'frozen-2015-issuer-cohort-not-historical-index-membership' : '2015-index-snapshot' }
  }),
}
// The sealed Russell 1000 release sample is scored outside the registered
// protocol; carry its outcome in the decision record without changing gates.
const releaseScoreBytes = readFileSync(resolve(root, releaseScorePath))
const releaseScore = JSON.parse(releaseScoreBytes)
report.releaseSample = {
  role: releaseScore.role,
  sealedBeforeOutcomes: true,
  score: releaseScorePath,
  scoreSha256: createHash('sha256').update(releaseScoreBytes).digest('hex'),
  panel: 'scripts/research/v4-release-outcome-panel-2015.json',
  panelSha256: releaseScore.panelSha256,
  passed: releaseScore.passed,
  powered: releaseScore.power?.powered ?? null,
  universe: releaseScore.universe,
  checks: releaseScore.checks,
  blockingReasons: (() => {
    const rows = (releaseScore.rows ?? []).filter((row) => row.model === 'symmetricBlend' && row.outputStatus === 'ok' && row.quoteComparable === false)
    const counts = {}
    const blocking = new Set(['CASH_UNAVAILABLE', 'ROUTE_UNVERIFIED', 'MODEL_DISAGREEMENT', 'TINY_PRICED_BASE'])
    for (const row of rows) {
      for (const reason of [...(row.warnings ?? []).filter((warning) => blocking.has(warning)), ...(row.entryEvidence?.reasons ?? [])]) {
        counts[reason] = (counts[reason] ?? 0) + 1
      }
    }
    return { outputs: (releaseScore.rows ?? []).filter((row) => row.model === 'symmetricBlend' && row.outputStatus === 'ok').length, blocked: rows.length, reasons: counts }
  })(),
}
const artifactContract = validateV4ResearchArtifact(report)
if (!artifactContract.valid) throw Error(`Invalid v4 research artifact: ${artifactContract.issues.join(',')}`)
const body = JSON.stringify(report, null, 2) + '\n'
if (check) {
  const committed = readFileSync(resolve(root, out), 'utf8')
  if (committed !== body) throw Error('V4 research validation differs from committed research artifact')
} else {
  writeFileSync(resolve(root, out), body)
}
console.log(JSON.stringify({
  status: report.status,
  promoted: report.promoted,
  dataContract: report.dataContract.valid,
  blockers: report.promotion.blockers,
  out,
}, null, 2))
