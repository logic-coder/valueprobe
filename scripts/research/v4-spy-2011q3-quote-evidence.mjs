import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const zfile='tmp-cnsfails201111b.zip'
const ids=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2011q3-identity-leads.json','utf8'))
const cte=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json','utf8')).data
const byCik=new Map(); for(const r of cte){const c=Number(r[0]); if(!byCik.has(c))byCik.set(c,new Set()); byCik.get(c).add(String(r[2]).trim().toUpperCase())}
const pycode="import zipfile,csv,io,json; z=zipfile.ZipFile('"+zfile+"'); f=io.TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig',errors='replace',newline=''); rdr=csv.DictReader(f,delimiter='|'); out=[r for r in rdr if r['SETTLEMENT DATE']=='20111130']; print(json.dumps(out))"
const rows=JSON.parse(execFileSync('python',['-c',pycode],{maxBuffer:1024*1024*200}).toString())
const bySym=new Map(); for(const r of rows){const s=(r.SYMBOL||'').trim().toUpperCase(); if(!bySym.has(s))bySym.set(s,[]); bySym.get(s).push(r)}
const matched=[]; const unmatched=[]
for(const lead of ids.rows){ const cik=lead.cik; const tickers=cik?[...(byCik.get(Number(cik))||[])].sort():[]; let hit=null; for(const t of tickers){for(const r of (bySym.get(t)||[])){ if(r.PRICE && r.PRICE.trim()!=='.' && r.PRICE.trim()!==''){hit=r;break} } if(hit)break} if(hit){ matched.push({cik:Number(cik),ticker:hit.SYMBOL.trim(),previousCloseUSD:Number(hit.PRICE),settlementDate:hit['SETTLEMENT DATE'],cusip:hit.CUSIP,description:hit.DESCRIPTION,archive:'cnsfails201111b.zip'}) } else unmatched.push({cik:cik,securityName:lead.securityName,tickerCandidates:tickers}) }
const sha=createHash('sha256').update(fs.readFileSync(zfile)).digest('hex')
const out={schemaVersion:1,role:'spy-500-2011q3-entry-quote-evidence-from-settlement-previous-close',decisionAt:'2011-11-29',settlementDate:'20111130',source:{file:'cnsfails201111b.zip',url:'https://www.sec.gov/files/data/frequently-requested-foia-document-fails-deliver-data/cnsfails201111b.zip',sha256:sha},counts:{holdings:ids.rows.length,leadCiks:ids.counts.matched,matchedQuotes:matched.length,unmatchedLeads:unmatched.length},securities:matched,unmatched}
fs.writeFileSync('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence.json',JSON.stringify(out,null,2)+'\n')
console.log(JSON.stringify(out.counts)); console.log('sample',matched.slice(0,3))