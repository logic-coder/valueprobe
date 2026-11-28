import { runV4Validation } from './v4-validation-lib.mjs'

const option = (name, fallback) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) || fallback

runV4Validation({
  check: process.argv.includes('--check'),
  panel: option('panel', 'scripts/research/cash-path-inputs.json'),
  out: option('out', 'public/research/v4-validation-2006.json'),
})
