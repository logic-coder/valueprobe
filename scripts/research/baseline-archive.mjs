// Frozen production baseline for historical replay. Historical scripts read
// these pinned bytes instead of the live production artifacts; production
// gates read the live files. See docs/V4_REMEDIATION_ROUND1.md.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export const BASELINE_DIR = 'scripts/research/baseline-2026-12-20'
export const BASELINE_MANIFEST = BASELINE_DIR + '/manifest.json'
export const BASELINE_FILES_DIR = BASELINE_DIR + '/files'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

export function readBaselineManifest (root = process.cwd()) {
  return JSON.parse(readFileSync(resolve(root, BASELINE_MANIFEST), 'utf8'))
}

export function baselineEntry (root, relativePath) {
  const entry = readBaselineManifest(root).files.find((file) => file.path === relativePath)
  if (!entry) throw new Error('Baseline archive has no entry for ' + relativePath)
  return entry
}

export function baselineBytes (root, relativePath) {
  const entry = baselineEntry(root, relativePath)
  const bytes = readFileSync(resolve(root, BASELINE_FILES_DIR, relativePath))
  if (bytes.length !== entry.bytes || sha256(bytes) !== entry.sha256) {
    throw new Error('Baseline archive bytes do not match manifest: ' + relativePath)
  }
  return bytes
}

export function baselineJson (root, relativePath) {
  return JSON.parse(baselineBytes(root, relativePath).toString('utf8'))
}

export function baselineSha256 (root, relativePath) {
  return baselineEntry(root, relativePath).sha256
}

export function verifyBaselineArchive (root = process.cwd()) {
  const manifest = readBaselineManifest(root)
  const problems = []
  for (const entry of manifest.files) {
    const file = resolve(root, BASELINE_FILES_DIR, entry.path)
    let bytes
    try { bytes = readFileSync(file) } catch { problems.push({ path: entry.path, reason: 'missing' }); continue }
    if (bytes.length !== entry.bytes) problems.push({ path: entry.path, reason: 'size', expected: entry.bytes, actual: bytes.length })
    else if (sha256(bytes) !== entry.sha256) problems.push({ path: entry.path, reason: 'sha256', expected: entry.sha256, actual: sha256(bytes) })
  }
  return { ok: problems.length === 0, baselineCommit: manifest.baselineCommit, files: manifest.files.length, problems }
}

export function materializeBaseline (root = process.cwd(), outDir) {
  const manifest = readBaselineManifest(root)
  for (const entry of manifest.files) {
    const bytes = baselineBytes(root, entry.path)
    const target = resolve(outDir, entry.path)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, bytes)
  }
  return { outDir: resolve(outDir), files: manifest.files.length, baselineCommit: manifest.baselineCommit }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('baseline-archive.mjs')) {
  const args = process.argv.slice(2)
  if (args.includes('--check')) {
    const report = verifyBaselineArchive(process.cwd())
    process.stdout.write(JSON.stringify(report) + '\n')
    if (!report.ok) process.exitCode = 1
  } else {
    const outIndex = args.indexOf('--materialize')
    if (outIndex < 0 || !args[outIndex + 1]) {
      process.stderr.write('usage: node scripts/research/baseline-archive.mjs --check | --materialize <dir>\n')
      process.exitCode = 2
    } else {
      const report = materializeBaseline(process.cwd(), args[outIndex + 1])
      process.stdout.write(JSON.stringify(report) + '\n')
    }
  }
}
