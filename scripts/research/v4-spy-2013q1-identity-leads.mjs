import fs from 'node:fs'
const ct=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json','utf8')).data.map(r=>({cik:r[0],name:r[1],ticker:r[2],exchange:r[3]}))
const id15=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2015-identity-leads.json','utf8'))
const id14=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2014-identity-leads.json','utf8'))
const id13=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2013-identity-leads.json','utf8'))
const id15q1=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2015q1-identity-leads.json','utf8'))
const id16q1=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2016q1-identity-leads.json','utf8'))
const id12q3=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2012q3-identity-leads.json','utf8'))
const id15map=new Map([...id15.rows, ...id14.rows, ...id13.rows, ...id15q1.rows, ...id16q1.rows, ...id12q3.rows].filter(r=>r.cik).map(r=>[r.securityName,r.cik]))
const h=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-2013-03-31-holdings.json','utf8'))
const norm=(s)=>{let x=s.normalize('NFKD').toLowerCase(); x=x.replace(/\(a\)|\(b\)|\(c\)|\(d\)/g,' '); x=x.replace(/\b(class|series)\s+[a-z0-9]+\b/g,' '); x=x.replace(/&/g,' and '); x=x.replace(/[^a-z0-9]+/g,' ').trim(); const toks=x.split(/\s+/); const suf=new Set(['inc','incorporated','corp','corporation','co','company','ltd','limited','plc','sa','nv','holdings','holding','group','the']); while(toks.length>1&&suf.has(toks[toks.length-1]))toks.pop(); if(toks[0]==='the')toks.shift(); return toks.join(' ') }
const byName=new Map(); for(const r of ct){const k=norm(r.name); if(!byName.has(k))byName.set(k,[]); byName.get(k).push(r)}
let matched=0; const rows=[]; const methods={currentSecUniqueName:0,currentSecSameCik:0,priorYearSameName:0}
for(const r of h.holdings){
  const a=byName.get(norm(r.securityName))||[]; const uc=[...new Set(a.map(x=>x.cik))]
  let cik=null, method=null
  if(uc.length===1){cik=uc[0]; method='currentSecUniqueName'}
  else if(uc.length>1&&id15map.has(r.securityName)){cik=id15map.get(r.securityName); method='priorYearSameName'}
  if(cik===null&&id15map.has(r.securityName)){cik=id15map.get(r.securityName); method='priorYearSameName'}
  if(method)methods[method]++
  if(cik!==null)matched++
  rows.push({securityName:r.securityName,shares:r.shares,marketValueUSD:r.marketValueUSD,cik, matchStatus:cik!==null?'matched':'unmatched'})
}
const out={schemaVersion:1,role:'spy-500-2013q1-identity-leads',observedAt:'2013-03-31',decisionAt:'2013-05-31',counts:{holdings:h.holdings.length,matched,unmatched:h.holdings.length-matched},methods,notes:['Exact normalized-name match to the current SEC company_tickers_exchange snapshot, with the 2015 SPY CIK reused only for same-name rows (no ticker or price information used).','Normalization removes (a)-(d) footnotes, class/series tokens, punctuation, and common corporate suffixes; same-name multi-row CIK duplicates resolved when all candidate rows share one CIK.','Identity is a lead only; the quote evidence further matches by ticker/CUSIP-like settlement data.'],rows}
fs.writeFileSync('scripts/research/v4-evidence/spy-500-2013q1-identity-leads.json',JSON.stringify(out)+'\n')
console.log(JSON.stringify({matched,unmatched:h.holdings.length-matched,methods}))