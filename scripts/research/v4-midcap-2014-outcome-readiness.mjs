import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { buildTenYearOutcome, classifyTenYearCash } from './v4-ten-year-safety-margin.mjs'
import { policyDiscountRate } from '../../src/lib/policy.js'
const p=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-v4-entry-replay-2014-partial.json','utf8'))
const f=JSON.parse(gunzipSync(fs.readFileSync('scripts/research/v4-evidence/midcap-400-companyfacts-asof-2014.json.gz')))
const o=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-ownership-cash-2013.json','utf8'))
const fb=new Map(f.issuers.map(x=>[Number(x.cik),x])); const om=new Map(o.issuers.map(x=>[Number(x.cik),x]))
const disc=policyDiscountRate(2.69)
const est=p.rows.filter(r=>r.v3?.status==='ok')
const es=issuer=>{const a=issuer?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares||[]; a.sort((x,y)=>y.end.localeCompare(x.end)||y.filed.localeCompare(x.filed)); return a.find(x=>x.filed<'2014-01-30'&&x.end<'2014-01-30')?.val??null}
let resolved=0, cls={}, unresolvedReasons={}
for(const r of est){ const issuer=fb.get(Number(r.cik)); const own=om.get(Number(r.cik)); const shares=es(issuer); let outcome=null; if(own&&shares){ const obs=own.filings.filter(x=>x.periodEnd>'2014-01-30').map(x=>({periodStart:x.periodStart,periodEnd:x.periodEnd,availableAt:x.filed,ocf:x.cfoUSD!=null?Number(x.cfoUSD):null,capex:x.capexUSD!=null?Number(x.capexUSD):null})); outcome=buildTenYearOutcome({ticker:r.ticker,cik:r.cik,decisionAt:'2014-01-30',entryAt:'2014-01-30',entryShares:shares,status:'eligible',corporateActionAttribution:{status:'resolved'}},obs,disc,{requireFullDecade:true,decoupleEligibility:true}); }
 if(outcome?.status==='resolved'){resolved++; const c=classifyTenYearCash(r.price,outcome.values); cls[c]=(cls[c]||0)+1} else { const k=outcome?.reasons?.join(',')||'no-ownership-or-shares'; unresolvedReasons[k]=(unresolvedReasons[k]||0)+1 } }
const out={schemaVersion:1,role:'midcap-400-2014-outcome-readiness-probe',decisionAt:'2014-01-30',status:'partial-readiness-from-2013-ownership-evidence-only',estimated:est.length,withOwnershipEvidence:est.filter(r=>om.has(Number(r.cik))).length,resolved,unresolved:est.length-resolved,classification:cls,unresolvedReasons,notes:['Uses the 2013 ownership-cash evidence rows filtered to periodEnd > 2014-01-30; claim paths and 2014-specific repairs not applied yet.','Discount rate uses DGS10 2.69% from 2014-01-29.']}
fs.writeFileSync('scripts/research/v4-evidence/midcap-400-v4-outcome-readiness-2014.json',JSON.stringify(out,null,2)+'\n')
console.log(JSON.stringify(out,null,2))