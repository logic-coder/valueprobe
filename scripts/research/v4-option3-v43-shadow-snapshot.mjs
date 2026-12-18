import fs from 'node:fs'
const src='public/research/valuation-v4-shadow.json'
const j=JSON.parse(fs.readFileSync(src,'utf8'))
const valued=j.rows.filter(r=>r.v3?.status==='ok'&&r.v4?.status==='ok'&&r.v3.value>0&&r.price>0)
const rows=[]; for(const r of valued){const anchored=r.v4.pointEstimateAllowed===true?r.v4.value:r.v3.value; const v3m=(r.v3.value-r.price)/r.v3.value; const am=(anchored-r.price)/anchored; if(v3m>=.1&&am>=.1) rows.push({symbol:r.symbol,name:r.name,price:r.price,v3Value:r.v3.value,v4Value:r.v4.value,pointEstimateAllowed:r.v4.pointEstimateAllowed===true,comparability:r.v4.comparability??null,v3Margin:+v3m.toFixed(4),anchoredMargin:+am.toFixed(4)})}
const out={schemaVersion:1,role:'anchoredCoverageV4.3-bothMargin10-shadow-snapshot',generatedAt:new Date().toISOString(),sourceFile:src,sourceGeneratedAt:j.generatedAt??null,universe:j.summary?.universe??null,valued:valued.length,signalCount:rows.length,candidate:'anchoredCoverageV4.3-bothMargin10',rule:'v3 margin >=0.10 AND (v4.value if pointEstimateAllowed else v3.value) margin >=0.10',status:'shadow-observation-only-no-production-change',rows}
fs.writeFileSync('scripts/research/v4-option3-v43-shadow-snapshot-2026-12-13.json',JSON.stringify(out,null,2)+'\n')
console.log(JSON.stringify({valued:valued.length,signals:rows.length,pointAllowed:rows.filter(r=>r.pointEstimateAllowed).length}))
