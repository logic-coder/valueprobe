import fs from 'node:fs'
import { createHash } from 'node:crypto'
const e=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-v4-entry-replay-2015q1.json','utf8'))
const ciks=[...new Set(e.rows.map(r=>Number(r.cik)))].sort((a,b)=>a-b)
const ck='scripts/research/v4-evidence/spy-500-sector-map-2015q1.partial.json.gz'
import { gzipSync, gunzipSync } from 'node:zlib'
let state=fs.existsSync(ck)?JSON.parse(gunzipSync(fs.readFileSync(ck))):{fetched:{},errors:[]}
const sectorFor = (sic) => sic === null ? 'Unclassified' : sic < 1000 ? 'Agriculture' : sic < 1500 ? 'Mining' : sic < 1800 ? 'Construction' : sic < 4000 ? 'Manufacturing' : sic < 4900 ? 'Utilities' : sic < 5200 ? 'Wholesale' : sic < 6000 ? 'Retail' : sic < 6800 ? 'Financials' : sic < 9000 ? 'Services' : 'Public administration'
for(const cik of ciks){ if(state.fetched[cik]) continue
 const url='https://data.sec.gov/submissions/CIK'+String(cik).padStart(10,'0')+'.json'
 let j=null, buf=null
 for(let a=0;a<4&&!j;a++){try{const r=await fetch(url,{headers:{'User-Agent':'ValueProbeResearch research@example.com','Accept':'application/json'}}); if(r.ok){buf=await r.text(); j=JSON.parse(buf)} else if(![429,503].includes(r.status))state.errors.push({cik,status:r.status})}catch(err){state.errors.push({cik,error:String(err)})} if(!j)await new Promise(r=>setTimeout(r,1000+a*1500))}
 if(!j) continue
 const sic=(j.sic!==null&&j.sic!==undefined&&j.sic!==''&&Number.isFinite(Number(j.sic)))?Number(j.sic):null
 state.fetched[cik]={cik,ticker:e.rows.find(r=>Number(r.cik)===cik)?.ticker??null,secName:j.name??null,sic,sicDescription:j.sicDescription??null,sicMajorGroup:sic===null?null:String(sic).padStart(4,'0').slice(0,2),secDivision:sectorFor(sic),tickers:j.tickers??[],exchanges:j.exchanges??[],fetchedAt:new Date().toISOString(),responseSha256:createHash('sha256').update(buf).digest('hex'),sourceUrl:url}
 if(Object.keys(state.fetched).length%20===0){fs.writeFileSync(ck+'.tmp',gzipSync(JSON.stringify(state))); fs.renameSync(ck+'.tmp',ck); console.log('checkpoint',Object.keys(state.fetched).length,'errors',state.errors.length)}
 await new Promise(r=>setTimeout(r,160))
}
const entries=Object.values(state.fetched).sort((a,b)=>a.cik-b.cik)
const out={schemaVersion:1,role:'spy-500-2015q1-entry-issuer-sec-sic-sector-map',status:'current-sec-submissions-sic-snapshot-not-point-in-time',decisionAt:'2015-06-04',generatedAt:new Date().toISOString(),source:{endpointTemplate:'https://data.sec.gov/submissions/CIK##########.json',requestHeaders:{'User-Agent':'ValueProbeResearch research@example.com',Accept:'application/json'},method:'One JSON GET per entry quote-matched CIK, 160 ms pacing, retries on transient HTTP failure. Current registrant snapshot fetched 2026-12-18, not the 2015 filing-time snapshot. sic and sicDescription copied verbatim; secDivision and sicMajorGroup derived.'},input:{entryReplay:'scripts/research/v4-evidence/spy-500-v4-entry-replay-2015q1.json',entryRows:229,estimateCiks:ciks.length},sectorDefinition:{primary:'SEC SIC division from SIC numeric bands, reusing sectorFor(sic) thresholds in scripts/research/v4-release-outcome-panel.mjs: <1000 Agriculture, <1500 Mining, <1800 Construction, <4000 Manufacturing, <4900 Utilities, <5200 Wholesale, <6000 Retail, <6800 Financials, <9000 Services, else Public administration.',sensitivities:['SIC 2-digit major group (sicMajorGroup)','4-digit SIC (sic)']},counts:{requested:ciks.length,mapped:entries.length,missingSic:entries.filter(x=>x.sic===null).length,secDivisionCounts:entries.reduce((a,x)=>{a[x.secDivision]=(a[x.secDivision]||0)+1;return a},{})},entries,errors:state.errors}
fs.writeFileSync('scripts/research/v4-evidence/spy-500-sector-map-2015q1.json',JSON.stringify(out,null,2)+'\n')
try{fs.unlinkSync(ck)}catch{/* best-effort cleanup */}
console.log('DONE',entries.length,'of',ciks.length,'errors',out.errors.length,JSON.stringify(out.counts.secDivisionCounts))