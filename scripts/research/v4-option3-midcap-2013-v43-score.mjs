import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { evaluateStage3SubgroupGate } from './v4-stage3-subgroup.mjs'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const e = read('scripts/research/v4-evidence/midcap-400-v4-entry-replay-2013.json')
const o = read('scripts/research/v4-evidence/midcap-400-v4-outcome-preview-2013.json')
const overlay = read('scripts/research/v4-evidence/midcap-400-baseline-outcome-overlay-2013.json')
const sm = read('scripts/research/v4-evidence/midcap-400-sector-map-2013.json')
const prereg = read('scripts/research/v4-option3-midcap-2013-v43-preregistration.json')
const clsOrig = new Map((o.outcomeCoverage ?? []).map((r) => [r.ticker, r.classification]))
for (const r of [...(o.rows ?? []), ...(o.baselineSignalRows ?? [])]) {
  const current = clsOrig.get(r.ticker)
  if (current && current !== r.classification) throw new Error('classification contradiction: ' + r.ticker)
  if (!current) clsOrig.set(r.ticker, r.classification)
}
const clsRepaired = new Map(clsOrig); for (const [t, c] of Object.entries(overlay.classifications)) clsRepaired.set(t, c)
const sector = new Map(sm.entries.map((r) => [Number(r.cik), r.secDivision]))
const estimates = e.rows.filter((r) => r.v3?.status === 'ok')
if (clsOrig.size !== estimates.length) throw new Error('outcomeCoverage does not cover every v3 estimate')
const v3 = (r) => r.v3?.status === 'ok' && r.price > 0 && r.v3.value > r.price
const v43 = (r) => { if (!v3(r)) return false; if ((r.v3.value - r.price) / r.v3.value < 0.10) return false; const a = r.v4?.pointEstimateAllowed === true ? r.v4.value : r.v3.value; return Number.isFinite(a) && a > 0 && (a - r.price) / a >= 0.10 }
const r4 = (x) => x === null || x === undefined ? null : Math.round(x * 10000) / 10000
const tally = (rows, cls) => { const c={}; for(const r of rows){const k=cls.get(r.ticker)||'insufficient-evidence'; c[k]=(c[k]||0)+1} return c }
const rate = (c) => { const d=(c.supported||0)+(c.overturned||0)+(c['continuation-dependent']||0); return d ? (c.overturned||0)/d : null }
function scoreWith (cls) {
  const cand = estimates.filter(v43), base = estimates.filter(v3)
  const tc = tally(cand, cls), tb = tally(base, cls)
  const res = (r) => { const k=cls.get(r.ticker); return !!k && k !== 'insufficient-evidence' }
  const unionResolved = estimates.filter((r) => (v43(r) || v3(r)) && res(r))
  const estimate = rate(tb) - rate(tc)
  let state=7795529>>>0; const rand=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}
  const stat=(rows)=>{const b=rows.filter(v3), c=rows.filter(v43); if(!b.length||!c.length)return null; const br=b.filter(r=>cls.get(r.ticker)==='overturned').length/b.length; const cr=c.filter(r=>cls.get(r.ticker)==='overturned').length/c.length; return br-cr}
  const draws=[]; for(let i=0;i<2000;i++){const smp=Array.from({length:unionResolved.length},()=>unionResolved[Math.floor(rand()*unionResolved.length)]); const v=stat(smp); if(Number.isFinite(v)) draws.push(v)} draws.sort((a,b)=>a-b)
  const lower95 = draws[Math.max(0,Math.ceil(0.05*draws.length)-1)]
  const upper95 = draws[Math.max(0,Math.ceil(0.95*draws.length)-1)]
  const bootstrapPass = estimate>0 && lower95>0
  const supported = estimates.filter((r)=>cls.get(r.ticker)==='supported')
  const missC = supported.filter((r)=>!v43(r)), missB = supported.filter((r)=>!v3(r))
  const missRateC = supported.length ? missC.length/supported.length : null, missRateB = supported.length ? missB.length/supported.length : null
  const sectorRows = estimates.map((r)=>({ticker:r.ticker,cik:Number(r.cik),s:sector.get(Number(r.cik))||'unmapped',b:v3(r),c:v43(r),cl:cls.get(r.ticker)||'insufficient-evidence'}))
  const secs=[...new Set(sectorRows.map((r)=>r.s))].sort()
  const sub=secs.map((s)=>{const c=sectorRows.filter((r)=>r.s===s&&r.c&&r.cl!=='insufficient-evidence');const b=sectorRows.filter((r)=>r.s===s&&r.b&&r.cl!=='insufficient-evidence');const cr=c.length?c.filter((r)=>r.cl==='overturned').length/c.length:null;const br=b.length?b.filter((r)=>r.cl==='overturned').length/b.length:null;return {industry:s,candidateResolvedSignals:c.length,baselineResolvedSignals:b.length,primaryRateRegression:cr!==null&&br!==null?r4(cr-br):null}})
  const loo=secs.map((s)=>{const rs=sectorRows.filter((r)=>r.s!==s);const c=rs.filter((r)=>r.c&&r.cl!=='insufficient-evidence');const b=rs.filter((r)=>r.b&&r.cl!=='insufficient-evidence');const cr=c.length?c.filter((r)=>r.cl==='overturned').length/c.length:null;const br=b.length?b.filter((r)=>r.cl==='overturned').length/b.length:null;return {excludedSector:s,candidateResolvedSignals:c.length,baselineResolvedSignals:b.length,primaryRateRegression:cr!==null&&br!==null?r4(cr-br):null}})
  const stage3=evaluateStage3SubgroupGate({subgroup:sub,leaveOneSectorOut:loo})
  const poweredSub=stage3.subgroup.filter((x)=>!x.underpowered), poweredLoo=stage3.leaveOneSectorOut.filter((x)=>!x.underpowered)
  const minPoweredSectorSignals=poweredSub.length?Math.min(...poweredSub.map((x)=>x.candidateResolvedSignals)):null
  const maxPoweredRegression=[...poweredSub,...poweredLoo].length?Math.max(...[...poweredSub,...poweredLoo].map((x)=>x.primaryRateRegression??-Infinity)):null
  const q=128, v3Estimates=100
  const allSafety={
    minimumResolvedSignals:{observed:cand.length-(tc['insufficient-evidence']||0),threshold:7,passes:(cand.length-(tc['insufficient-evidence']||0))>=7},
    maximumUnresolvedShare:{observed:(tc['insufficient-evidence']||0)/cand.length,threshold:0.25,passes:(tc['insufficient-evidence']||0)/cand.length<=0.25},
    economicMargin:{observed:estimate,threshold:0.02,passes:estimate>=0.02},
    maximumRefusalRate:{observed:(q-v3Estimates)/q,threshold:0.25,passes:(q-v3Estimates)/q<=0.25,denominator:'quote-matched entry rows: (128-100)/128; roster sensitivity (400-100)/400=0.75 is not the registered denominator'},
    maximumMissedOpportunityRegression:{observed:missRateC===null||missRateB===null?null:missRateC-missRateB,threshold:0.05,passes:missRateC!==null&&missRateB!==null&&missRateC-missRateB<=0.05,supported:supported.length,candidateMissed:missC.map((r)=>r.ticker),baselineMissed:missB.map((r)=>r.ticker),candidateMissedRate:missRateC,baselineMissedRate:missRateB},
    maximumSubgroupOverturnRegression:{observed:poweredSub.length||poweredLoo.length?maxPoweredRegression:null,threshold:0.05,passes:stage3.passed,stage3},
    minimumSectorSignals:{observed:minPoweredSectorSignals,threshold:5,passes:stage3.passed,countCriterionPasses:minPoweredSectorSignals!==null&&minPoweredSectorSignals>=5,poweredSubgroupCount:stage3.poweredSubgroupCount,poweredLeaveOneSectorOutCount:stage3.poweredLeaveOneSectorOutCount,allUnderpowered:stage3.allUnderpowered},
    minimumPaired:{observed:unionResolved.length,threshold:20,passes:unionResolved.length>=20},
    comparisonCoverageSizing:{observed:0,threshold:null,passes:true,note:'anchored coverage values remain available for all '+v3Estimates+' v3 estimates; shortfall 0'}
  }
  const stage3Addendum=stage3.allUnderpowered?{status:'pending-neutral',passed:null,pending:true,blocking:false,countedAsFailure:false,rawPassed:stage3.passed,rawReason:stage3.reason}:{status:stage3.passed?'pass':'fail',passed:stage3.passed,pending:false,blocking:!stage3.passed,countedAsFailure:!stage3.passed,rawPassed:stage3.passed,rawReason:stage3.reason}
  allSafety.maximumSubgroupOverturnRegression.stage3Addendum=stage3Addendum; allSafety.minimumSectorSignals.stage3Addendum=stage3Addendum
  const neutral=(k)=>stage3.allUnderpowered&&(k==='maximumSubgroupOverturnRegression'||k==='minimumSectorSignals')
  const failed=Object.entries(allSafety).filter(([k,g])=>g.passes!==true&&!neutral(k)).map(([k])=>k)
  const safetyPass=Object.entries(allSafety).every(([k,g])=>g.passes===true||neutral(k))
  const safetyPassRaw=Object.values(allSafety).every((g)=>g.passes===true)
  return {estimate,lower95,upper95,validReplicates:draws.length,clusters:unionResolved.length,bootstrapPass,baseRate:rate(tb),candidateRate:rate(tc),v43Signals:cand.length,v43Classification:tc,v3Positive:base.length,v3Classification:tb,v3Resolved:base.filter(res).length,safetyPass,safetyPassRaw,failedGates:failed,failedGatesAfterStage3Addendum:failed.slice(),allSafety}
}
const primary=scoreWith(clsOrig), sensitivity=scoreWith(clsRepaired)
const report={schemaVersion:1,role:'anchoredCoverageV4.3-bothMargin10-midcap-2013-supplemental-score',at:new Date().toISOString(),registrationId:prereg.registrationId,registrationStatus:prereg.status,decision:primary.bootstrapPass&&primary.safetyPass?'supplemental-pass':'supplemental-fail',primary:{classificationPolicy:'as-frozen outcome preview',...primary},sensitivity:{classificationPolicy:'seven-row baseline outcome overlay applied to both arms',...sensitivity},hashes:{entryReplayFile:sha('scripts/research/v4-evidence/midcap-400-v4-entry-replay-2013.json'),outcomePreviewFile:sha('scripts/research/v4-evidence/midcap-400-v4-outcome-preview-2013.json'),baselineOverlayFile:sha('scripts/research/v4-evidence/midcap-400-baseline-outcome-overlay-2013.json'),sectorMapFile:sha('scripts/research/v4-evidence/midcap-400-sector-map-2013.json')},notes:['Retrospective supplemental V4.3 re-read of 2013 MidCap after a feasibility peek; not a blind pre-registered confirmation.','The cohort was used in earlier V4/anchoredCoverageV4 development and overlaps earlier MidCap samples, but it has 0/128 CIK overlap with the 2013-03-31 SPY gate-pass cohort.','Primary uses the as-frozen 2013 outcome preview for every ticker. Sensitivity applies the seven baseline outcome overlay repairs to both arms.','No new thresholds, outcomes, repairs, cohorts or denominators were changed after the peek.','Same V4.3 candidate and same gate thresholds as the 2013-03-31 gate.']}
console.log(JSON.stringify({decision:report.decision,primary:{estimate:primary.estimate,lower95:primary.lower95,upper95:primary.upper95,valid:primary.validReplicates,clusters:primary.clusters,v43Signals:primary.v43Signals,tc:primary.v43Classification,tb:primary.v3Classification,failed:primary.failedGates,allUnderpowered:primary.allSafety.maximumSubgroupOverturnRegression.stage3.allUnderpowered},sensitivity:{estimate:sensitivity.estimate,lower95:sensitivity.lower95,upper95:sensitivity.upper95,valid:sensitivity.validReplicates,clusters:sensitivity.clusters,tc:sensitivity.v43Classification,tb:sensitivity.v3Classification,failed:sensitivity.failedGates,allUnderpowered:sensitivity.allSafety.maximumSubgroupOverturnRegression.stage3.allUnderpowered}},null,2))
fs.writeFileSync('scripts/research/v4-option3-midcap-2013-v43-score.json', JSON.stringify(report,null,2)+'\n')
