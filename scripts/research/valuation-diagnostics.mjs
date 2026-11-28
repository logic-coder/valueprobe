import { run } from './valuation-diagnostics-lib.mjs'

run({ check: process.argv.includes('--check') })
