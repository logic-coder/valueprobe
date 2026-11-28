import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildV4ResearchValidation, validateV4ResearchArtifact } from './v4-research-validation-lib.mjs'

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
const holdoutPath = option('holdout', 'scripts/research/v4-research-holdout-2018.json')
const out = option('out', 'public/research/v4-research-validation.json')
const check = args.includes('--check')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const panel = readJson(panelPath)
const riskBudget = riskBudgetPath ? readJson(riskBudgetPath) : null
const holdoutPanel = holdoutPath ? readJson(holdoutPath) : null
const report = buildV4ResearchValidation(panel, { riskBudget, holdoutPanel })
report.input = { panel: panelPath, riskBudget: riskBudgetPath, holdout: holdoutPath }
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
if (!check && report.status === 'blocked') process.exitCode = 1
