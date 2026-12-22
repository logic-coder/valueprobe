import fs from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
const CUTOFF='2011-11-29'
const q=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence-corrected.json','utf8'))
const ciks=[...new Set(q.securities.map(r=>Number(r.cik)))].sort((a,b)=>a-b)
const ck='scripts/research/v4-evidence/spy-500-outcomefacts-2011q3.partial.json.gz'
let state=fs.existsSync(ck)?JSON.parse(gunzipSync(fs.readFileSync(ck))):{issuers:{},errors:[]}
const KEEP=['NetCashProvidedByUsedInOperatingActivities','NetCashProvidedByUsedInOperatingActivitiesContinuingOperations','PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets','PaymentsToAcquireOtherPropertyPlantAndEquipment','PaymentsToAcquireOtherProductiveAssets']
for(const cik of ciks){ if(state.issuers[cik]) continue
 const url='https://data.sec.gov/api/xbrl/companyfacts/CIK'+String(cik).padStart(10,'0')+'.json'
 let p=null
 for(let a=0;a<4&&!p;a++){try{const r=await fetch(url,{headers:{'User-Agent':'ValueProbeResearch research@example.com','Accept':'application/json'}}); if(r.ok)p=await r.json(); else if(![429,503].includes(r.status))state.errors.push({cik,status:r.status})}catch(e){state.errors.push({cik,error:String(e)})} if(!p) await new Promise(r=>setTimeout(r,1000+a*1500))}
 if(!p) continue
 const usg={}
 for(const tag of KEEP){ const body=p.facts?.['us-gaap']?.[tag]; if(!body) continue; const units={}; for(const [u,rows] of Object.entries(body.units||{})){ const f=rows.filter(x=>x.filed&&x.filed>=CUTOFF&&x.filed<='2026-12-31'); if(f.length) units[u]=f } if(Object.keys(units).length) usg[tag]={units} }
 state.issuers[cik]={cik,entityName:p.entityName||null,facts:{'us-gaap':usg}}
 if(Object.keys(state.issuers).length%10===0){fs.writeFileSync(ck+'.tmp',gzipSync(JSON.stringify(state))); fs.renameSync(ck+'.tmp',ck); console.log('checkpoint',Object.keys(state.issuers).length,'errors',state.errors.length)}
 await new Promise(r=>setTimeout(r,120))
}
const out={schemaVersion:1,role:'post-entry-companyfacts-for-2011q3-spy-outcomes',decisionAt:CUTOFF,filingStart:CUTOFF,filingEnd:'2026-12-31',factsFilter:'us-gaap OCF and CAPEX tags only: '+KEEP.join(','),issuers:Object.values(state.issuers).sort((a,b)=>a.cik-b.cik),errors:state.errors}
const finalPath='scripts/research/v4-evidence/spy-500-outcomefacts-2011q3.json.gz'
fs.writeFileSync(finalPath+'.tmp',gzipSync(JSON.stringify(out))); fs.renameSync(finalPath+'.tmp',finalPath)
console.log('DONE',out.issuers.length,'of',ciks.length,'errors',out.errors.length,'sha',createHash('sha256').update(fs.readFileSync(finalPath)).digest('hex'),'bytes',fs.statSync(finalPath).size)
try{fs.unlinkSync(ck)}catch{/* best-effort cleanup */}