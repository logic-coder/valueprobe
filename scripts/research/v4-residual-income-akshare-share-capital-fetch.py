import akshare as ak
import pandas as pd, json, os
LEDGER='scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
OUT='scripts/research/v4-evidence/v4-residual-income-akshare-share-capital-2026-12-26.json'
ledger=json.load(open(LEDGER,encoding='utf-8'))
symbols=[r['symbol'] for r in ledger['rows'] if r['candidateSignal'] and r['symbol'].startswith(('SHSE:','SZSE:'))]
state={'schemaVersion':1,'role':'v4-residual-income-akshare-share-capital-evidence','generatedAt':'2026-12-26','akshare':getattr(ak,'__version__','unknown'),'method':'akshare stock_balance_sheet_by_report_em(symbol=SH/SZ code); share-capital-related columns','rows':{},'errors':{}}
if os.path.exists(OUT): state.update(json.load(open(OUT,encoding='utf-8')))
def c(v):
    try:
        if v is None or pd.isna(v): return None
    except Exception: pass
    return float(v) if isinstance(v,(int,float)) else str(v)
for sym in symbols:
    if sym in state['rows']: continue
    ex,code=sym.split(':')
    try:
        df=ak.stock_balance_sheet_by_report_em(symbol=('SH' if ex=='SHSE' else 'SZ')+code)
        cols=['REPORT_DATE','NOTICE_DATE','REPORT_TYPE','SHARE_CAPITAL','TREASURY_SHARES','PREFERRED_SHARES','PREFERRED_SHARES_PAYBALE']
        cols=[col for col in cols if col in df.columns]
        recs=[]
        for _,r in df.iterrows(): recs.append({col:c(r.get(col)) for col in cols})
        state['rows'][sym]={'records':recs}; print('OK',sym,len(recs),flush=True)
    except Exception as e:
        state['errors'][sym]=type(e).__name__+': '+str(e)[:300]; print('ERR',sym,state['errors'][sym],flush=True)
    json.dump(state,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('DONE',len(state['rows']),'rows',len(state['errors']),'errors',flush=True)