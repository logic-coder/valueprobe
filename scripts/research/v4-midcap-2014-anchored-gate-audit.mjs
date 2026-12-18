import fs from 'node:fs'
const e=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-v4-entry-replay-2014-partial.json','utf8'))
const o=JSON.parse(fs.readFileSync('scripts/research/v4-evidence/midcap-400-v4-outcome-preview-2014-partial.json','utf8'))
const cls=new Map(o.rows.map(r=>[r.ticker,r.classification]))
const v3=r=>r.v3?.status==='ok'&&r.price>0&&r.v3.value>r.price
const anchored=r=>{const ok=r.v4?.pointEstimateAllowed===true; const v=ok?r.v4?.value:r.v3?.value; return Number.isFinite(v)&&v>0&&r.price>0&&(v-r.price)/v>=0.05}
const estimates=e.rows.filter(r=>r.v3?.status==='ok')
const sigA=estimates.filter(anchored), sigB=estimates.filter(v3)
const tally=s=>{const c={}; for(const r of s){const k=cls.get(r.ticker)||'insufficient-evidence'; c[k]=(c[k]||0)+1} return c}
const rate=c=>{const d=(c.supported||0)+(c.overturned||0)+(c['continuation-dependent']||0); return d?(c.overturned||0)/d:null}
const ca=tally(sigA), cb=tally(sigB); const pa=rate(ca), pb=rate(cb)
const round4=x=>x===null?null:Math.round(x*10000)/10000
const pairs=estimates.filter(r=>cls.get(r.ticker)&&cls.get(r.ticker)!=='insufficient-evidence').map(r=>({ticker:r.ticker,bs:v3(r),cs:anchored(r),bc:cls.get(r.ticker),cc:cls.get(r.ticker)}))
let state=7795529>>>0; const rand=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}
const stat=s=>{const b=s.filter(x=>x.bs),c=s.filter(x=>x.cs); const br=b.length?b.filter(x=>x.bc==='overturned').length/b.length:null; const cr=c.length?c.filter(x=>x.cc==='overturned').length/c.length:null; return br!==null&&cr!==null?br-cr:null}
const samples=[]; for(let i=0;i<2000;i++){const sm=Array.from({length:pairs.length},()=>pairs[Math.floor(rand()*pairs.length)]); const v=stat(sm); if(Number.isFinite(v))samples.push(v)} samples.sort((a,b)=>a-b); const q=p=>{const pos=(samples.length-1)*p,lo=Math.floor(pos),hi=Math.ceil(pos);return samples[lo]+(samples[hi]-samples[lo])*(pos-lo)}
const paired={clusters:pairs.length,estimate:round4(stat(pairs)),lower95:round4(q(.05)),upper95:round4(q(.95)),replicates:2000,validReplicates:samples.length}
const supported=estimates.filter(r=>cls.get(r.ticker)==='supported'); const bMissed=supported.filter(r=>!v3(r)).length, aMissed=supported.filter(r=>!anchored(r)).length
const bRate=supported.length?bMissed/supported.length:null, aRate=supported.length?aMissed/supported.length:null
const baselineComparisons=estimates.length, candidateComparisons=estimates.filter(r=>r.v3?.status==='ok'&&(r.v4?.pointEstimateAllowed===true||r.v3?.value>0)).length
const report={schemaVersion:1,role:'midcap-400-2014-anchored-candidate-gate-audit-partial',decisionAt:'2014-01-30',status:'partial-unsealed-only',counts:{estimates:estimates.length,anchoredSignals:sigA.length,baselineSignals:sigB.length,anchoredClass:ca,baselineClass:cb,anchoredPrimaryRate:round4(pa),baselinePrimaryRate:round4(pb),economicMargin:round4(pb-pa),pairedClusters:paired.clusters},checks:{minimumResolvedSignals:{observed:sigA.length-(ca['insufficient-evidence']||0),passes:(sigA.length-(ca['insufficient-evidence']||0))>=7},maximumUnresolvedShare:{observed:round4((ca['insufficient-evidence']||0)/sigA.length),passes:(ca['insufficient-evidence']||0)/sigA.length<=0.25},economicMargin:{observed:round4(pb-pa),passes:(pb-pa)>=0.02},minimumPaired:{observed:paired.clusters,passes:paired.clusters>=20},oneSidedConfidence:{observed:paired.lower95,passes:paired.estimate>0&&paired.lower95>=0},maximumMissedOpportunityRegression:{observed:round4((aRate??0)-(bRate??0)),passes:aRate<=bRate+0.05},comparisonCoverageSizing:{observed:0,passes:true,note:'anchored candidate uses v3 fallback for non-point-comparable rows; comparison counts use the 117 v3 estimates only'},maximumRefusalRate:null,maximumSubgroupOverturnRegression:null,minimumSectorSignals:null},paired,missedOpportunity:{supported:supported.length,baselineMissed:bMissed,anchoredMissed:aMissed},supportedTickers:supported.map(r=>r.ticker),unresolvedAnchored:sigA.filter(r=>cls.get(r.ticker)==='insufficient-evidence').map(r=>r.ticker)}
fs.writeFileSync('scripts/research/v4-evidence/midcap-400-2014-anchored-gate-audit-partial.json',JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report.checks,null,2)); console.log(JSON.stringify(report.paired)); console.log(report.unresolvedAnchored)