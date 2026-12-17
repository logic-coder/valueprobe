/**
 * Freeze hash verification script.
 *
 * Reads v4-diagnostic-sample-freeze.json, recomputes SHA-256 for every
 * declared source artifact (hashes + outcomeFactsShards), and exits non-zero
 * if any mismatch is found.
 *
 * Usage:
 *   node scripts/research/verify-v4-diagnostic-freeze.mjs
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..', '..')

const freezePath = resolve(root, 'scripts/research/v4-diagnostic-sample-freeze.json')
const freeze = JSON.parse(readFileSync(freezePath, 'utf8'))

const sha256 = (filePath) => {
  const bytes = readFileSync(resolve(root, filePath))
  return createHash('sha256').update(bytes).digest('hex')
}

const results = []
let allPass = true

// Verify declared hashes
for (const [key, entry] of Object.entries(freeze.hashes ?? {})) {
  const actual = sha256(entry.file)
  const match = actual === entry.sha256
  if (!match) allPass = false
  results.push({ key, file: entry.file, expected: entry.sha256, actual, match })
}

// Verify outcomeFactsShards
for (const [index, shard] of (freeze.outcomeFactsShards ?? []).entries()) {
  const actual = sha256(shard.file)
  const match = actual === shard.sha256
  if (!match) allPass = false
  results.push({ key: `outcomeFactsShard[${index}]`, file: shard.file, expected: shard.sha256, actual, match })
}

const output = {
  total: results.length,
  passed: results.filter((r) => r.match).length,
  failed: results.filter((r) => !r.match).length,
  allPass,
  mismatches: results.filter((r) => !r.match),
}

console.log(JSON.stringify(output, null, 2))

if (!allPass) {
  process.exit(1)
}
