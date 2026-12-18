import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { policyDiscountRate } from '../../src/lib/policy.js'
import { buildTenYearOutcome, classifyTenYearCash } from './v4-ten-year-safety-margin.mjs'
const read=(p)=>{const b=readFileSync(new URL(p,import.meta.url)); return JSON.parse(p.endsWith('.gz')?gunzipSync(b):b)}
const entries=read('./v4-evidence/select-sector-v4-entry-replay-2015.json')
const ownership=read('./v4-evidence/select-sector-ownership-cash-evidence-2015.json')
const facts=read('./v4-evidence/select-sector-companyfacts-asof-2015.json.gz')
const repairs=read('./v4-evidence/select-sector-outcome-capex-repairs-2015.json')
const decisionAt=entries.decisionAt
const factsByCik=new Map(facts.issuers.map(x=>[x.cik,x])); const ownershipByCik=new Map(ownership.issuers.map(x=>[x.cik,x])); const repairByKey=new Map(repairs.repairs.map(x=>[`${x.cik}:${x.periodEnd}`,x]))
const entrySharesFor=i=>{const a=(i?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares??[]).filter(r=>r.filed<decisionAt&&r.end<decisionAt).sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed)); return a[0]?.val??null}
const classify=entry=>{const fact=factsByCik.get(entry.cik), own=ownershipByCik.get(entry.cik); if(!own) return {ticker:entry.ticker,cik:entry.cik,status:'no-outcome-evidence',classification:'insufficient-evidence',reasons:['V4_RESEARCH_INPUT_MISSING'],outcomeYears:0}; const entryShares=entrySharesFor(fact); const observations=own.filings.map(f=>{const rr=repairByKey.get(`${entry.cik}:${f.periodEnd}`); return {periodStart:f.periodStart,periodEnd:f.periodEnd,availableAt:f.filed,source:f.source,ocf:Number(f.cfoUSD),capex:f.capexUSD!=null?Number(f.capexUSD):rr?rr.capexUSD:null}}); const outcome=buildTenYearOutcome({ticker:entry.ticker,cik:entry.cik,decisionAt,entryAt:decisionAt,entryShares,status:'eligible',corporateActionAttribution:{status:'resolved'}},observations,policyDiscountRate(2),{requireFullDecade:true,decoupleEligibility:true}); const classification=outcome.status==='resolved'?classifyTenYearCash(entry.price,outcome.values):'insufficient-evidence'; return {ticker:entry.ticker,cik:entry.cik,price:entry.price,entryShares,outcomeYears:outcome.outcomeYears,status:outcome.status,reasons:outcome.reasons,classification}}
const anchored=r=>{const v=r.v4?.pointEstimateAllowed===true?r.v4?.value:r.v3?.value; return Number.isFinite(v)&&v>0&&r.price>0&&(v-r.price)/v>=0.05}
const v3=r=>r.v3?.status==='ok'&&r.price>0&&r.v3.value>r.price
const estimates=entries.rows.filter(r=>r.v3?.status==='ok'&&r.price>0)
const sa=estimates.filter(anchored), sb=estimates.filter(v3)
const ca=sa.map(classify), cb=sb.map(classify)
const tally=rr=>{const c={}; for(const r of rr)c[r.classification]=(c[r.classification]||0)+1; return c}
const report={schemaVersion:1,role:'select-sector-2015-anchoredCoverageV4-outcome-preview',decisionAt,status:'diagnostic-preview-unsealed',candidate:{id:'anchoredCoverageV4',policyVersion:'v4-coverage-anchor-1',threshold:0.05},estimates:estimates.length,anchored:{signals:sa.length,classification:tally(ca),rows:ca},baseline:{signals:sb.length,classification:tally(cb),rows:cb},notes:['Reuses the 2015 select-sector ownership-cash preview and policyDiscountRate(2).','The 2015 select-sector sample was previewed for the old symmetricBlend candidate; this is a third post-outcome temporal check for anchoredCoverageV4, not an untouched independent confirmation.']}
writeFileSync('scripts/research/v4-evidence/select-sector-2015-anchored-coverage-preview.json',JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify({estimates:estimates.length,anchored:report.anchored.classification,baseline:report.baseline.classification},null,2))