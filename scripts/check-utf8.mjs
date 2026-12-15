// UTF-8 strict validation script
// Scans text files under src/, scripts/, tests/, docs/ for invalid UTF-8 bytes.
import { readdirSync, readFileSync } from 'node:fs'
import { join, extname } from 'node:path'

const ROOT = process.cwd()
const DIRS = ['src', 'scripts', 'tests', 'docs']
const TEXT_EXTS = new Set(['.js', '.mjs', '.vue', '.json', '.md', '.css', '.html', '.ts', '.cjs', '.yaml', '.yml'])
const errors = []

function walk (dir) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue
      walk(full)
    } else if (entry.isFile()) {
      const ext = extname(entry.name)
      if (!TEXT_EXTS.has(ext)) continue
      const buf = readFileSync(full)
      // Validate UTF-8 by decoding with TextDecoder fatal mode
      const decoder = new TextDecoder('utf-8', { fatal: true })
      try {
        decoder.decode(buf)
      } catch (e) {
        errors.push({ file: full, error: e.message })
      }
    }
  }
}

for (const d of DIRS) {
  walk(join(ROOT, d))
}

if (errors.length > 0) {
  console.error(`UTF-8 validation FAILED: ${errors.length} file(s) with invalid bytes`)
  for (const e of errors) {
    console.error(`  ${e.file}: ${e.error}`)
  }
  process.exit(1)
} else {
  console.log('UTF-8 validation passed: all text files are valid UTF-8.')
}
