import fs from 'node:fs'
import { createHash } from 'node:crypto'
const htmlPath = 'scripts/research/v4-evidence/spy-2013-09-30-n30d.htm'
const html = fs.readFileSync(htmlPath, 'utf8')
const source = 'https://www.sec.gov/Archives/edgar/data/884394/000119312513457894/d623691dn30d.htm'
const start = html.indexOf('Schedule of Investments')
const end = html.indexOf('Total Common Stocks')
if (start < 0 || end <= start) throw Error('Schedule of Investments boundary not found')
const clean = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#145;|&#146;|&#8217;/g, "'").replace(/&#151;|&#8212;/g, '-').replace(/\s+/g, ' ').trim()
const span = html.slice(start, end + 2000)
const holdings = []
for (const m of span.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/ig)) {
  const cells = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/ig)].map((x) => clean(x[1]))
  const nums = cells.filter((c) => /^[0-9,]+$/.test(c))
  if (nums.length < 2) continue
  const name = cells.find((c) => c && !/^[0-9,]+$/.test(c) && c !== '$')
  if (!name) continue
  const shares = Number(nums[nums.length - 2].replace(/,/g, ''))
  const marketValueUSD = Number(nums[nums.length - 1].replace(/,/g, ''))
  holdings.push({ securityName: name, shares, marketValueUSD, nonIncomeProducing: false })
}
const total = holdings.reduce((a, h) => a + h.marketValueUSD, 0)
if (holdings.length !== 500 || total !== 144553504942) throw Error('holdings reconcile failed: ' + holdings.length + ' ' + total)
const out = { schemaVersion: 1, role: 'spy-500-holdings-2013-09-30', filerCik: 884394, accession: '0001193125-13-457894', observedAt: '2013-09-30', fundTicker: 'SPY', source, sourceSha256: createHash('sha256').update(html).digest('hex'), totalCommonStockUSD: total, columns: ['securityName', 'shares', 'marketValueUSD', 'nonIncomeProducing'], holdings }
fs.writeFileSync('scripts/research/v4-evidence/spy-2013-09-30-holdings.json', JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ count: holdings.length, total, sourceSha256: out.sourceSha256 }))
