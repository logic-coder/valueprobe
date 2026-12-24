import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { publishedValue } from '../../src/lib/policy.js'
import { v3Forecast } from './build-v4-research-panel.mjs'
const CFG={
  spy2015:{quote:'./v4-evidence/spy-500-2015-quote-evidence.json',facts:'./v4-evidence/spy-500-companyfacts-asof-2015.json.gz',out:'./v4-evidence/spy-500-2015-v4-entry-features.json',decisionAt:'2015-12-01',rate:{decisionAt:'2015-12-01',asOf:'2015-11-30',yieldPct:2.21,source:'FRED DGS10',sourceUrl:'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2015-11-20&coed=2015-12-10'}},
  mdy2015:{quote:'./v4-evidence/midcap-400-quote-evidence-2015.json',facts:'./v4-evidence/midcap-400-companyfacts-asof-2015.json.gz',out:'./v4-evidence/midcap-400-2015-v4-entry-features.json',decisionAt:'2016-01-25',rate:{decisionAt:'2016-01-25',asOf:'2016-01-22',yieldPct:2.07,source:'FRED DGS10',sourceUrl:'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2016-01-01&coed=2016-02-05'}},
  mdy2014:{quote:'./v4-evidence/midcap-400-quote-evidence-2014.json',facts:'./v4-evidence/midcap-400-companyfacts-asof-2014.json.gz',out:'./v4-evidence/midcap-400-2014-v4-entry-features.json',decisionAt:'2014-01-30',rate:{decisionAt:'2014-01-30',asOf:'2014-01-29',yieldPct:2.69,source:'FRED DGS10',sourceUrl:'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2014-01-01&coed=2014-02-05'}}
}
const key=process.argv[2]; const cfg=CFG[key]; if(!cfg) throw Error('unknown sample '+key)
const read=(p)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'))
const quotes=read(cfg.quote); const facts=JSON.parse(gunzipSync(readFileSync(new URL(cfg.facts,import.meta.url))))
const covers=read('./v4-evidence/midcap-400-covers-2013.json'); const secExchange=read('./v4-evidence/sec-company-tickers-exchange-2026-12-18.json'); const secExchangeByCik=new Map(secExchange.data.map(r=>[Number(r[0]),r[3]]))
const factsByCik=new Map(facts.issuers.map(r=>[Number(r.cik),r])); const coverByCik=new Map((covers.securities??[]).map(r=>[Number(r.cik),r]))
const decisionAt=cfg.decisionAt; const rate=cfg.rate
const market={bundle:{rates:[rate],quotes:quotes.securities.map(r=>({cik:Number(r.cik),ticker:r.ticker,decisionAt,price:r.previousCloseUSD}))},sha256:null}
const rows=[]; let probe=null
for(const q of quotes.securities){
 const cik=Number(q.cik); const pack=factsByCik.get(cik); const cover=coverByCik.get(cik)
 const exchange=cover?.exchange??cover?.exchanges?.[0]??secExchangeByCik.get(cik)??'US'
 const exchangeKey=String(exchange).toUpperCase(); const filingExchange=exchangeKey==='NYSE'||exchangeKey==='NASDAQ'?exchangeKey:'NYSE'
 const base={cik,ticker:q.ticker,price:q.previousCloseUSD,exchange,filingExchange,settlementDate:q.settlementDate}
 if(!pack||!exchange){rows.push({...base,status:'missing'});continue}
 let stock,annual,options,forecast
 try{forecast=v3Forecast(pack,`${filingExchange}:${q.ticker}`,q.ticker,decisionAt,market,new Map(),{cik,exchange:filingExchange,security:{securityClass:'common-stock',securityPath:'ordinary-common',adrRatio:1}},null,(_cik,s,a,o)=>{stock=s;annual=a;options=o})}catch(e){rows.push({...base,status:'error',error:e.message});continue}
 if(!stock||!annual){rows.push({...base,status:'input-missing'});continue}
 const p=publishedValue(options.prepared, options); const ok=p.status==='ok'
 if(ok&&!probe) probe={keys:Object.keys(p.inputs||{}),band:p.band,mos:p.marginOfSafety, comparability:p.inputs?.comparability, sample:Object.fromEntries(Object.entries(p.inputs||{}).filter(([,v])=>v===null||['string','number','boolean'].includes(typeof v)).slice(0,80))}
 const inp={}; for(const [k,v] of Object.entries(p.inputs||{})) if(v===null||['string','number','boolean'].includes(typeof v)) inp[k]=v
 rows.push({...base,status:ok?'ok':'refused',v3:{status:forecast.status,value:forecast.value},v4:{status:p.status,value:p.value,comparability:ok?p.inputs?.comparability??null:null,pointEstimateAllowed:ok&&p.inputs?.pointEstimateAllowed===true,warnings:p.warnings,reasons:p.reasons},band:p.band?{low:p.band.low,mid:p.band.mid,high:p.band.high}:null,marginOfSafety:p.marginOfSafety??null,terminalShare:p.terminalShare??null,inputs:inp})
}
const out={schemaVersion:1,role:key+'-v4-entry-feature-enrichment',decisionAt,status:'post-outcome-feature-diagnostics-frozen-inputs',counts:{rows:rows.length,ok:rows.filter(r=>r.status==='ok').length},rate,rows}
writeFileSync(new URL(cfg.out,import.meta.url),JSON.stringify(out)+'\n')
console.log(JSON.stringify({key,n:rows.length,probeKeys:probe?.keys?.length??0,band:probe?.band,mos:probe?.mos,comparability:probe?.comparability},null,2))
if(probe) console.log(JSON.stringify(probe.sample))
