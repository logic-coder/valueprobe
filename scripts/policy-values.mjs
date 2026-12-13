// Write public/data/intrinsic/<version>.json and public/data/manifest.json from the
// committed snapshots, then fail loudly on any problem the build found.
//   npm run intrinsic        (current policy, with manifest and publish state)
//   npm run intrinsic:v3     (frozen v3 baseline artifact only)
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { ARTIFACT_PATH, DATA_DIR, MANIFEST_PATH, buildArtifacts } from './lib/policy-artifact.mjs'
import { PUBLISH_PATH, committedPublish, previousRelease, publishState } from './lib/publish-gate.mjs'
import { POLICY_V1, policyValue } from '../src/lib/policy.js'

const root = process.cwd()
const v3 = process.argv.includes('--v3')
const { artifact, manifest, problems } = v3
  // buildArtifacts passes (stock, annual, options); policyValue takes options as its second argument.
  ? buildArtifacts({ root, policyVersion: POLICY_V1.version, valueAt: (stock, _annual, options) => policyValue(stock, options) })
  : buildArtifacts({ root })
if (problems.length) throw new Error(problems.join('\n'))

const artifactPath = v3 ? DATA_DIR + '/intrinsic/' + POLICY_V1.version + '.json' : ARTIFACT_PATH
mkdirSync(dirname(resolve(root, artifactPath)), { recursive: true })
writeFileSync(resolve(root, artifactPath), JSON.stringify(artifact, null, 2) + '\n')
if (!v3) {
  const prior = await previousRelease(resolve(root, DATA_DIR))
  for (const path of [MANIFEST_PATH, PUBLISH_PATH]) mkdirSync(dirname(resolve(root, path)), { recursive: true })
  writeFileSync(resolve(root, MANIFEST_PATH), JSON.stringify(manifest, null, 2) + '\n')
  const publish = publishState({ status: 'rebuilt', mode: 'intrinsic', scope: 'all', rates: { requested: false },
    generatedAt: artifact.generatedAt, upstreamCheckedAt: prior.publish?.upstreamCheckedAt ?? null, artifact, manifest,
    previous: committedPublish(root) ?? prior.publish })
  writeFileSync(resolve(root, PUBLISH_PATH), JSON.stringify(publish, null, 2) + '\n')
}

const coverage = artifact.coverage
console.log('intrinsic ' + artifact.policyVersion + ' -> ' + artifactPath)
console.log('  universe ' + artifact.universe.declared + ' declared / ' + artifact.universe.snapshots + ' snapshots / ' + artifact.universe.missing.length + ' missing')
console.log('  values ' + coverage.valued + ' / refused ' + coverage.refused + '  reasons ' + JSON.stringify(coverage.reasons) + '  warnings ' + JSON.stringify(coverage.warnings))
console.log('  rates ' + JSON.stringify(artifact.rates))
console.log('ok   artifacts written')
