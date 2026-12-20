import fs from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
const CUTOFF='2014-01-30'
const q=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-quote-evidence-2014.json','utf8'))
const ciks=[...new Set(q.securities.map(r=>Number(r.cik)))].sort((a,b)=>a-b)
const ck='scripts/research/v4-evidence/midcap-400-outcomefacts-2014.partial.json.gz'
let state= fs.existsSync(ck)? JSON.parse(gunzipSync(fs.readFileSync(ck))) : {issuers:{},errors:[]}
for(const cik of ciks){
 if(state.issuers[cik]) continue
 const url='https://data.sec.gov/api/xbrl/companyfacts/CIK'+String(cik).padStart(10,'0')+'.json'
 let p=null
 for(let a=0;a<4&&!p;a++){try{const r=await fetch(url,{headers:{'User-Agent':'ValueProbeResearch research@example.com'}}); if(r.ok)p=await r.json(); else if(![429,503].includes(r.status))state.errors.push({cik,status:r.status})}catch(e){state.errors.push({cik,error:String(e)})} if(!p) await new Promise(r=>setTimeout(r,1000+a*1500))}
 if(!p) continue
 const facts={}
 for(const tx of ['us-gaap','dei']){const out={}; for(const [tag,body] of Object.entries(p.facts?.[tx]||{})){const units={}; for(const [u,rows] of Object.entries(body.units||{})){const f=rows.filter(x=>x.filed&&x.filed>=CUTOFF&&x.filed<='2025-01-01'); if(f.length)units[u]=f} if(Object.keys(units).length)out[tag]={units}} facts[tx]=out}
 state.issuers[cik]={cik,entityName:p.entityName||null,facts}
 if(Object.keys(state.issuers).length%10===0){fs.writeFileSync(ck+'.tmp',gzipSync(JSON.stringify(state))); fs.renameSync(ck+'.tmp',ck); console.log('checkpoint',Object.keys(state.issuers).length,'errors',state.errors.length)}
 await new Promise(r=>setTimeout(r,120))
}
const out={schemaVersion:1,role:'post-entry-companyfacts-for-2014-midcap-outcomes',decisionAt:'2014-01-30',filingStart:CUTOFF,filingEnd:'2025-01-01',issuers:Object.values(state.issuers).sort((a,b)=>a.cik-b.cik),errors:state.errors}
fs.writeFileSync('scripts/research/v4-evidence/midcap-400-outcomefacts-2014.json.gz',gzipSync(JSON.stringify(out)))
for(const f of [ck]) try{fs.unlinkSync(f)}catch{/* best-effort cleanup */}
console.log('DONE',out.issuers.length,'of',ciks.length,'errors',out.errors.length)
