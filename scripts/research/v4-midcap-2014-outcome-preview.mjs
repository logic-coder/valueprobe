import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { buildTenYearOutcome, classifyTenYearCash } from './v4-ten-year-safety-margin.mjs'
import { policyDiscountRate } from '../../src/lib/policy.js'
const p=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-v4-entry-replay-2014-partial.json','utf8'))
const f=JSON.parse(gunzipSync(fs.readFileSync('scripts/research/v4-evidence/midcap-400-outcomefacts-2014.json.gz')))
const pre=JSON.parse(gunzipSync(fs.readFileSync('scripts/research/v4-evidence/midcap-400-companyfacts-asof-2014.json.gz')))
const fb=new Map(f.issuers.map(x=>[Number(x.cik),x])); const pb=new Map(pre.issuers.map(x=>[Number(x.cik),x]))
const es=cik=>{const a=pb.get(cik)?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares||[]; a.sort((x,y)=>y.end.localeCompare(x.end)||y.filed.localeCompare(x.filed)); return a.find(x=>x.filed<'2014-01-30'&&x.end<'2014-01-30')?.val??null}
const OCF_TAGS=['NetCashProvidedByUsedInOperatingActivities','NetCashProvidedByUsedInOperatingActivitiesContinuingOperations']
const CAPEX_TAGS=['PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets','PaymentsToAcquireOtherPropertyPlantAndEquipment','PaymentsToAcquireOtherProductiveAssets']
const best=(iss,tags)=>{const by={}; for(const tag of tags){for(const r of (iss.facts['us-gaap']?.[tag]?.units?.USD||[]).filter(r=>r.form==='10-K'&&r.start&&r.end>'2014-01-30'&&r.filed>='2014-01-30').sort((a,b)=>a.filed.localeCompare(b.filed))){const y=r.end.slice(0,4); if(!(y in by))by[y]=r}} return by}
const repairA=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-outcome-repairs-2013.json','utf8')).repairs||[]
const repairB=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-baseline-claim-paths-2013.json','utf8')).repairs||[]
const repairByTicker=new Map(); for(const x of [...repairA,...repairB]){ if(x.ticker&&x.ocfUSD!=null&&x.capexUSD!=null){ const arr=repairByTicker.get(x.ticker)||[]; arr.push(x); repairByTicker.set(x.ticker,arr) } }
const est=p.rows.filter(r=>r.v3?.status==='ok')
let resolved=0, cls={}, reasons={}; const rows=[]
for(const r of est){ const cik=Number(r.cik), iss=fb.get(cik), shares=es(cik); let outcome=null; if(iss&&shares){ const o=best(iss,OCF_TAGS); const c=best(iss,CAPEX_TAGS); for(const x of (repairByTicker.get(r.ticker)||[])){ if(x.periodEnd>'2014-01-30'){ const y=x.periodEnd.slice(0,4); o[y]={start:x.periodStart,end:x.periodEnd,filed:x.filed,val:x.ocfUSD}; c[y]={val:x.capexUSD}; } } const obs=Object.keys(o).sort().filter(y=>c[y]).map(y=>({periodStart:o[y].start,periodEnd:o[y].end,availableAt:o[y].filed,ocf:o[y].val,capex:c[y].val})); outcome=buildTenYearOutcome({ticker:r.ticker,cik,cik,decisionAt:'2014-01-30',entryAt:'2014-01-30',entryShares:shares,status:'eligible',corporateActionAttribution:{status:'resolved'}},obs,policyDiscountRate(2.69),{requireFullDecade:true,decoupleEligibility:true}); }
 if(outcome?.status==='resolved'){resolved++; const k=classifyTenYearCash(r.price,outcome.values); cls[k]=(cls[k]||0)+1; rows.push({ticker:r.ticker,cik,classification:k,outcomeYears:outcome.outcomeYears,reasons:[]}) } else { const k=outcome?.reasons?.join(',')||'no-facts-or-shares'; reasons[k]=(reasons[k]||0)+1; rows.push({ticker:r.ticker,cik,classification:'insufficient-evidence',outcomeYears:outcome?.outcomeYears??0,reasons:outcome?.reasons||['no-facts-or-shares']}) } }
const out={schemaVersion:1,role:'midcap-400-2014-partial-outcome-preview',decisionAt:'2014-01-30',status:'partial-after-2014-outcome-facts-not-sealed',estimated:est.length,resolved,unresolved:est.length-resolved,classification:cls,unresolvedReasons:reasons,rows,notes:['Uses restored 2014-2024 outcomefacts; first-filed annual 10-K OCF and capex; UFS and DLX 2013-diagnostic repairs applied where the period falls in the 2014 horizon; other claim paths not yet applied.','No outcome was read before 2014 sample registration.']}
fs.writeFileSync('scripts/research/v4-evidence/midcap-400-v4-outcome-preview-2014-partial.json',JSON.stringify(out,null,2)+'\n')
console.log(JSON.stringify({estimated:est.length,resolved,classification:cls,unresolvedReasons:reasons},null,2))