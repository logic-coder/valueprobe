import fs from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
const CUTOFF='2015-12-01'
const q=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2015-quote-evidence.json','utf8'))
const ciks=[...new Set(q.securities.map(r=>Number(r.cik)))].sort((a,b)=>a-b)
const ck='scripts/research/v4-evidence/spy-500-outcomefacts-2015.partial.json.gz'
let state= fs.existsSync(ck)? JSON.parse(gunzipSync(fs.readFileSync(ck))) : {issuers:{},errors:[]}
const KEEP=new Set(['NetCashProvidedByUsedInOperatingActivities','NetCashProvidedByUsedInOperatingActivitiesContinuingOperations','PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets','PaymentsToAcquireOtherPropertyPlantAndEquipment','PaymentsToAcquireOtherProductiveAssets'])
let removed=0
for(const v of Object.values(state.issuers)){ const f=v.facts?.['us-gaap']||{}; const nf={}; for(const tag of Object.keys(f)) if(KEEP.has(tag)) nf[tag]=f[tag]; removed+=Object.keys(f).length-Object.keys(nf).length; v.facts={'us-gaap':nf} }
fs.writeFileSync(ck+'.trim.tmp',gzipSync(JSON.stringify(state))); fs.renameSync(ck+'.trim.tmp',ck)
console.log('trimmed issuers',Object.keys(state.issuers).length,'removed tags',removed,'trimmed gz bytes',fs.statSync(ck).size)
for(const cik of ciks){ if(state.issuers[cik]) continue
 const url='https://data.sec.gov/api/xbrl/companyfacts/CIK'+String(cik).padStart(10,'0')+'.json'
 let p=null
 for(let a=0;a<4&&!p;a++){try{const r=await fetch(url,{headers:{'User-Agent':'ValueProbeResearch research@example.com'}}); if(r.ok)p=await r.json(); else if(![429,503].includes(r.status))state.errors.push({cik,status:r.status})}catch(e){state.errors.push({cik,error:String(e)})} if(!p) await new Promise(r=>setTimeout(r,1000+a*1500))}
 if(!p) continue
 const facts={}; const usg={}
 for(const tag of KEEP){ const body=p.facts?.['us-gaap']?.[tag]; if(!body) continue; const units={}; for(const [u,rows] of Object.entries(body.units||{})){ const f=rows.filter(x=>x.filed&&x.filed>=CUTOFF&&x.filed<='2026-12-31'); if(f.length) units[u]=f } if(Object.keys(units).length) usg[tag]={units} }
 facts['us-gaap']=usg
 state.issuers[cik]={cik,entityName:p.entityName||null,facts}
 if(Object.keys(state.issuers).length%10===0){fs.writeFileSync(ck+'.tmp',gzipSync(JSON.stringify(state))); fs.renameSync(ck+'.tmp',ck); console.log('checkpoint',Object.keys(state.issuers).length,'errors',state.errors.length)}
 await new Promise(r=>setTimeout(r,120))
}
const out={schemaVersion:1,role:'post-entry-companyfacts-for-2015-spy-outcomes',decisionAt:'2015-12-01',filingStart:CUTOFF,filingEnd:'2026-12-31',factsFilter:['us-gaap:'+[...KEEP].join(',').replaceAll(',','|us-gaap:')],issuers:Object.values(state.issuers).sort((a,b)=>a.cik-b.cik),errors:state.errors}
const finalPath='scripts/research/v4-evidence/spy-500-outcomefacts-2015.json.gz'
fs.writeFileSync(finalPath+'.tmp',gzipSync(JSON.stringify(out))); fs.renameSync(finalPath+'.tmp',finalPath)
const sha=createHash('sha256').update(fs.readFileSync(finalPath)).digest('hex')
try{fs.unlinkSync(ck)}catch{/* best-effort cleanup */}
console.log('DONE',out.issuers.length,'of',ciks.length,'errors',out.errors.length,'sha',sha,'bytes',fs.statSync(finalPath).size)
