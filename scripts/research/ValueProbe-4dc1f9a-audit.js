// ValueProbe 4dc1f9a. Run with Node 24 in the repo root. Offline and read-only.
// Baseline diagnostic only. Do not turn the old bugs into expected behaviour.
import {readFileSync,existsSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=pathToFileURL(process.cwd()+'/')
const hooks=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(root.href+'src/') && /^\.\.?\//.test(id) && !id.endsWith('.js') && existsSync(new URL(id+'.js',ctx.parentURL)))return next(id+'.js',ctx)
  return next(id,ctx)
}})
const mod=name=>import(new URL('src/lib/'+name+'.js',root))
const {publishedValue}=await mod('policy')
const {toStock}=await mod('stockRecord')
const {quoteAllowsComparison}=await mod('comparisonEligibility')
const {presentValue,residualIncomeValue,impliedGrowth}=await mod('dcf')
const {evaluateV4,fundingConsistentOwnerValue:owner}=await mod('valuationV4')
hooks.deregister()
const json=p=>JSON.parse(readFileSync(p,'utf8'))
const read=p=>json('public/data/'+p+'.json')
const {entries,rates,generatedAt,policyHash}=read('intrinsic/v4'), ok=Object.values(entries).filter(e=>e.status==='ok'),eligible=ok.filter(e=>quoteAllowsComparison(e).eligible)
const manifest=read('manifest')
assert.equal(manifest.policyHash,policyHash)
console.log({generatedAt,policyHash,total:Object.keys(entries).length,valued:ok.length,quoteEligible:eligible.length})
const ids=['NASDAQ-MSFT','NASDAQ-GOOGL','NASDAQ-NVDA','NYSE-BRK.B','NYSE-TSM','NASDAQ-PDD','SHSE-600036','SHSE-601398','HKSE-00700','NYSE-WST','NYSE-TOL','NYSE-VICI','SZSE-300760','NASDAQ-AMZN','HKSE-01810','HKSE-09988']
const run=(raw,rs=rates,annual=raw.financials.annual)=>publishedValue(toStock(raw),annual,{rates:rs,generatedAt})
for(const id of ids){
 const file=id+'.json',bytes=readFileSync('public/data/'+file)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.files.find(x=>x.name===file)?.sha256,id)
 const raw=read(id),v=run(raw),e=entries[id.replace('-',':')]
 assert.deepEqual([v.status,v.value,v.band,v.inputs.comparability],[e.status,e.value,e.band,e.inputs.comparability],id)
}
console.log('Classes',Object.groupBy?Object.fromEntries(Object.entries(Object.groupBy(ok,e=>e.inputs.comparability)).map(([k,g])=>[k,g.length])):null)
console.log('Pinned replays:',ids.length)
const view=e=>[e.value,e.inputs.comparability,e.inputs.discountRate,e.inputs.payoutRatio,e.inputs.payoutTerminalRatio,e.inputs.fundingRoe,e.inputs.v4CashMedian,quoteAllowsComparison(e).eligible]
console.log('Columns: value, class, discount%, start payout, terminal payout, funding ROE%, FCF, quote eligibility')
for(const id of ['HKSE-01810','HKSE-09988','NASDAQ-AMZN','NASDAQ-MSFT','HKSE-00700']) {
 const e=run(read(id));console.log(id,view(e),e.inputs.reportingCurrency,e.inputs.terminalGrowthRate,e.cash?.value)
}
// A. Equivalent reporting units. The exchange rate is synthetic. Quotes stay fixed.
const r=read('NASDAQ-MSFT')
const scale=row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='number'&&(k==='tangible_book'||k.endsWith('_per_share')||/(^|_)eps($|_)/.test(k))?v*2:v]))
const raw={...scale(r),per_share_currency:'CNY',per_share_fx_to_quote:.5,financials:{...r.financials,annual:r.financials.annual.map(scale)}}
for(const [label,v] of [['original',run(r)],['FX as built',run(raw)],['normalized control',run(raw,rates,r.financials.annual)]]){
 console.log(label,view(v),v.inputs.earningsSideBase,v.marginOfSafety)
}
// B. CNY missing, not an observed data outage.
const H=read('HKSE-00700')
for(const rs of [rates,{...rates,CNY:null}]){
 const v=run(H,rs)
 console.log('Tencent CNY available?',!!rs.CNY, view(v),v.inputs.rate,v.warnings)
}
// C. Rate cliff. First synthetic with fixed earnings and book history, then real financials with synthetic yields.
{
 const stock={currency:'USD',reporting_currency:'USD',classification_basis:'industry',earnings_base:10}
 const v3={status:'ok',price:100,inputs:{eps:10,tangibleBook:40,growth:9,terminalGrowthRate:4,years:10,yearsOfTerminalGrowth:10}}
 const a=Array.from({length:6},(_,k)=>({date:(2020+k)+'-12',eps_without_nri:8+k*.4,book_value_per_share:20+k*4,free_cash_flow_per_share:5}))
 for(const y of [4,4.01]){
  const v=evaluateV4(stock,a,{v3,rates:{USD:{value:y}}})
  console.log('1bp synthetic',y,v.inputs.marginalRoe,v.inputs.fundingRoe,v.inputs.payoutRatio,v.inputs.base,v.value,v.comparability)
 }
}
for (const id of ['NYSE-TOL','NYSE-VICI','NYSE-WST','SZSE-300760']){
 const i=entries[id.replace('-',':')].inputs,ccy=i.reportingCurrency
 for(const y of [i.marginalRoe-6-0.005,i.marginalRoe-6+0.005]){
  const nr={...rates,[ccy]:{...rates[ccy],value:y}},v=run(read(id),nr)
  console.log(id,y.toFixed(4),view(v))
 }
}
// D. Released artifact vs comparison permission.
const faded=e=>e.inputs.baseSource==='funding-consistent-owner-earnings'
const count=(k,f)=>console.log(k,ok.filter(f).length,eligible.filter(f).length)
console.log('Counts: all valued, then only quote-eligible')
count('Point allowed',e=>e.inputs.pointEstimateAllowed)
count('Owner dynamic',faded)
count('Owner proxy',e=>e.inputs.baseSource==='reinvested-earnings')
count('Residual',e=>e.inputs.model==='residual')
count('Growth exceeds funding rate',({inputs:i})=>i.model==='owner'&&i.fundingRoe>0&&Math.max(i.growth,i.terminalGrowthRate)>i.fundingRoe)
count('Missing funding ROE',({inputs:i})=>i.model==='owner'&&!(i.fundingRoe>0))
count('Cash conversion proxy',({inputs:i})=>i.payoutSource==='cash-conversion')
count('Stale',e=>e.warnings.includes('STALE_DATA'))
count('CNY tagged USD proxy',e=>e.inputs.reportingCurrency==='CNY'&&e.inputs.rate.source==='usd_proxy')
count('Restricted numeric margin',e=>!e.inputs.pointEstimateAllowed&&Number.isFinite(e.marginOfSafety))
count('Restricted positive margin',e=>!e.inputs.pointEstimateAllowed&&e.marginOfSafety>0)
count('Cash midpoint warning',e=>e.warnings.includes('CASH_MIDPOINT'))
// E. Reproduce the page's owner kernel, keeping base, ROE and discount fixed in the dynamic control.
const level=(i,g=i.growth)=>presentValue(0,i.years,i.discountRate,g,i.eps,i.terminalGrowthRate,i.yearsOfTerminalGrowth,false).fairValue
const dyn=(i,g=i.growth)=>owner({base:i.earningsSideBase,fundingRoe:i.fundingRoe,growth:g,terminalGrowthRate:i.terminalGrowthRate,discountRate:i.discountRate,years:i.years,yearsOfTerminalGrowth:i.yearsOfTerminalGrowth})?.fairValue
count('Default mismatch',e=>{const i=e.inputs;return e.value!==(i.model==='owner'?level(i):residualIncomeValue(i.tangibleBook,i.eps,i.discountRate,i.growth,i.terminalGrowthRate,i.years,i.residualFadeYears)?.fairValue)})
count('Dynamic replay mismatch',e=>faded(e)&&dyn(e.inputs)!==e.value)
const moving=e=>faded(e)&&e.inputs.growth>=2
count('Start growth >= 2%',moving)
count('Opposite signs when lowering growth by 2pp',e=>moving(e)&&(level(e.inputs,e.inputs.growth-2)-e.value)*(dyn(e.inputs,e.inputs.growth-2)-e.value)<0)
count('Absolute deviation above 5% of dynamic result',e=>moving(e)&&dyn(e.inputs,e.inputs.growth-2)>0&&Math.abs(level(e.inputs,e.inputs.growth-2)/dyn(e.inputs,e.inputs.growth-2)-1)>.05)
for (const e of [...ids.map(id=>entries[id.replace('-',':')]),...eligible.filter(e=>moving(e)&&dyn(e.inputs,e.inputs.growth-2)>e.value).slice(0,4)]){
 if(!faded(e))continue
 const i=e.inputs,g=Math.max(0,i.growth-2),reverse=impliedGrowth(0,i.years,i.discountRate,i.eps,e.price,i.terminalGrowthRate,null,i.yearsOfTerminalGrowth,false)
 console.log('trial',e.symbol,'price, value, g, level, dynamic, reverse, replay',e.price,e.value,g,level(i,g),dyn(i,g),reverse,reverse!=null&&+reverse>=0&&+reverse<=i.fundingRoe?dyn(i,+reverse):'out of domain or no root')
}
const spec={base:10,fundingRoe:10,discountRate:10,years:10,yearsOfTerminalGrowth:10}
for(const g of [0,4,9,10,11])console.log('time convention test',g,owner({...spec,growth:g,terminalGrowthRate:4})?.fairValue)
console.log('zero terminal',owner({...spec,growth:4,terminalGrowthRate:0}))

// F. A cash self-check and separation of the earnings path from the outer envelope.
count('Cash conversion, cash valuation identical at publication precision',e=>e.inputs.payoutSource==='cash-conversion'&&e.cash?.value===e.value)
count('Cash conversion, interior cash/earnings ratio and positive margin',e=>e.inputs.payoutSource==='cash-conversion'&&e.inputs.payoutRatio>0.1&&e.inputs.payoutRatio<1&&e.marginOfSafety>0)
count('Cash conversion, interior cash/earnings ratio',e=>e.inputs.payoutSource==='cash-conversion'&&e.inputs.payoutRatio>0.1&&e.inputs.payoutRatio<1)
console.log('Unfundable directly comparable',eligible.filter(({inputs:i})=>i.model==='owner'&&i.fundingRoe>0&&Math.max(i.growth,i.terminalGrowthRate)>i.fundingRoe).map(e=>e.symbol))
for(const gt of [1,4,8])console.log('Fixed first earnings, change only terminal growth at ROE=r',gt,owner({...spec,growth:9,terminalGrowthRate:gt})?.fairValue)
const ranges=e=>{
 const i=e.inputs,r=i.discountRate,g=i.growth,t=i.terminalGrowthRate
 const h=Math.max(r-2,t+2)
 const values=[[r+2,g],[r+2,Math.max(0,g-2)],[h,g],[h,Math.min(g+2,15,i.fundingRoe??15)]].map(([d,x])=>dyn({...i,discountRate:d},x)).filter(x=>x>0)
 return [Math.min(e.value,...values),Math.max(e.value,...values)]
}
const within=(e,l,h)=>e.price>=l&&e.price<=h
const outside=e=>faded(e)&&within(e,e.band.low,e.band.high)&&!within(e,...ranges(e))
count('Inside published band but outside owner-only four scenes + mid, dynamic only',outside)
for(const e of [...eligible.filter(outside).slice(0,3),entries['NASDAQ:MSFT'],entries['HKSE:00700']])console.log(e.symbol,e.price,ranges(e),e.band)
// G. Read the published studies, not a rerun of the historical panels.
const report=json('public/research/v4-research-validation.json')
console.log(report.status,report.promotion.blockers)
const release=json('public/research/v4-release-sample-outcome-score.json')
for(const [label,rows] of [['holdout',report.finalHoldout.tenYearSafetyMargin.securities.map(s=>s.symmetricBlend)],['release',release.rows.filter(x=>x.model==='symmetricBlend')]]){
 const signals=rows.filter(x=>x?.signal)
 const counts={}
 for(const s of signals)counts[s.classification]=(counts[s.classification]||0)+1
 console.log(label,rows.length,signals.length,counts)
}

const ten=report.finalHoldout.tenYearSafetyMargin
console.log('Holdout checks',ten.checks.filter(c=>!c.subgroup).map(({gate,observed,minimum,maximum,required})=>[gate,observed,minimum??maximum??required]))
console.log('Holdout missed',ten.challenger.missedOpportunityCount,'of',ten.supportedOpportunities)
console.log('Policy veto flag',Object.values(entries).filter(e=>e.status!=='ok'&&e.reasons?.includes('CASH_UNRECONCILED')).length)
console.log('Raw SHA256',createHash('sha256').update(readFileSync('public/data/intrinsic/v4.json')).digest('hex'))
