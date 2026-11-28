import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PIT_FACT_UNITS } from './pit-panel-2015.mjs'

const root = process.cwd()
const source = process.env.VALUEPROBE_FACTS_DIR || 'tmp-historical-facts'
const output = resolve(root, 'scripts/research/pit-facts')
const roster = {
  ...JSON.parse(readFileSync(resolve(root, 'scripts/research/dia-2015.json'), 'utf8')),
  ...JSON.parse(readFileSync(resolve(root, 'scripts/research/sectors-2015.json'), 'utf8')),
}
mkdirSync(output, { recursive: true })
let bytes = 0
for (const cik of new Set(Object.values(roster))) {
  const rawBytes = readFileSync(resolve(root, source, cik + '.json'))
  const raw = JSON.parse(rawBytes)
  if (Number(raw.cik) !== cik) throw Error('Unexpected CIK for ' + cik)
  const facts = { 'us-gaap': {} }
  for (const [concept, unit] of Object.entries(PIT_FACT_UNITS)) {
    const rows = raw.facts?.['us-gaap']?.[concept]?.units?.[unit]?.filter((fact) => fact.form === '10-K') || []
    if (rows.length) facts['us-gaap'][concept] = { units: { [unit]: rows } }
  }
  const shares = raw.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares?.filter((fact) => fact.form === '10-K') || []
  if (shares.length) facts.dei = { EntityCommonStockSharesOutstanding: { units: { shares } } }
  const body = JSON.stringify({ cik: raw.cik, entityName: raw.entityName, sourceFactsSha256: createHash('sha256').update(rawBytes).digest('hex'), facts }) + '\n'
  writeFileSync(resolve(output, cik + '.json'), body)
  bytes += Buffer.byteLength(body)
}
console.log(JSON.stringify({ files: new Set(Object.values(roster)).size, bytes }))
