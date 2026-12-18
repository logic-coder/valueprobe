import fs from 'node:fs'
const j=JSON.parse(fs.readFileSync('public/research/v4-release-sample-outcome-score.json','utf8'))
const rows=j.rows.filter(r=>r.model==='symmetricBlend'); const v3=new Map(j.rows.filter(r=>r.model==='v3').map(r=>[String(r.cik),r]));
const anchored=r=>{const v=r.comparability==='comparable'?r.fairValue:(v3.get(String(r.cik))?.fairValue??null); return Number.isFinite(v)&&v>0&&r.price>0&&(v-r.price)/v>=0.05}
const anch=rows.filter(anchored); const base=rows.filter(r=>v3.get(String(r.cik))?.signal===true)
const tally=s=>{const c={};for(const r of s){const k=r.classification||'insufficient-evidence';c[k]=(c[k]||0)+1};return c}
const cr=tally(anch), cb=tally(base); const rate=c=>{const d=(c.supported||0)+(c.overturned||0)+(c['continuation-dependent']||0);return d?(c.overturned||0)/d:null}
console.log('comparability',rows.reduce((a,r)=>(a[r.comparability]=(a[r.comparability]||0)+1,a),{}));
console.log(JSON.stringify({anch:anch.length,ca:cr,base:base.length,cb,anchRate:rate(cr),baseRate:rate(cb),margin:rate(cb)-rate(cr)},null,2));
const pairs=rows.filter(r=>r.classification&&r.classification!=='insufficient-evidence'&&anchored(r)&&v3.get(String(r.cik))?.outputStatus==='ok').map(r=>({t:r.ticker,bs:v3.get(String(r.cik))?.signal===true,cs:anchored(r),bc:r.classification,cc:r.classification}));
let st=7795529>>>0; const rand=()=>{st^=st<<13;st^=st>>>17;st^=st<<5;return (st>>>0)/4294967296};
const stat=s=>{const b=s.filter(x=>x.bs),c=s.filter(x=>x.cs); const br=b.length?b.filter(x=>x.bc==='overturned').length/b.length:null; const crr=c.length?c.filter(x=>x.cc==='overturned').length/c.length:null; return br!==null&&crr!==null?br-crr:null};
const samples=[];for(let i=0;i<2000;i++){const sm=Array.from({length:pairs.length},()=>pairs[Math.floor(rand()*pairs.length)]);const v=stat(sm);if(Number.isFinite(v))samples.push(v)} samples.sort((a,b)=>a-b); const q=p=>{const pos=(samples.length-1)*p,lo=Math.floor(pos),hi=Math.ceil(pos);return samples[lo]+(samples[hi]-samples[lo])*(pos-lo)};
console.log('pairs',pairs.length,'estimate',stat(pairs),'lower',q(.05),'upper',q(.95));
console.log('v3Status ok',rows.filter(r=>r.v3Status==='ok').length,'anchored estimates not',rows.filter(anchored).length);
const unsup=rows.filter(r=>r.classification==='supported'); console.log('supported',unsup.length,'baseMissed',unsup.filter(r=>v3.get(String(r.cik))?.signal!==true).length,'anchMissed',unsup.filter(r=>!anchored(r)).length);

const out={schemaVersion:1,role:'v4-release-2015-anchored-coverage-preview',decisionAt:j.rows[0]?.decisionAt,status:'diagnostic-unsealed-overlay',source:'public/research/v4-release-sample-outcome-score.json',comparability:rows.reduce((a,r)=>(a[r.comparability]=(a[r.comparability]||0)+1,a),{}),counts:{anchoredSignals:anch.length,anchoredClassification:cr,anchoredResolved:anch.length-(cr['insufficient-evidence']||0),anchoredUnresolvedShare:Number(((cr['insufficient-evidence']||0)/anch.length).toFixed(4)),baselineSignals:base.length,baselineClassification:cb,anchoredPrimaryRate:rate(cr),baselinePrimaryRate:rate(cb),economicMargin:rate(cb)-rate(cr),pairedClusters:pairs.length,pairedEstimate:stat(pairs)},notes:['Anchored definition: if symmetricBlend comparability is comparable use fairValue, otherwise use the v3 fairValue from the same frozen 2015 release score row set.','This is an overlay score on the already-unsealed 2015 release sample; it is not a new independent confirmation.']};
fs.writeFileSync('scripts/research/v4-evidence/v4-release-2015-anchored-coverage-preview.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify(out.counts,null,2));
