import akshare as ak
import pandas as pd, json, math, time, os
from datetime import datetime, timezone
LEDGER='scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
OUT='scripts/research/v4-evidence/v4-residual-income-akshare-cashflows-2026-12-26.json'
ledger=json.load(open(LEDGER,encoding='utf-8'))
symbols=[r['symbol'] for r in ledger['rows'] if not r['symbol'].startswith(('NASDAQ:','NYSE:'))]
state={'schemaVersion':1,'role':'v4-residual-income-akshare-cashflow-source-evidence','generatedAt':'2026-12-26','akshare':getattr(ak,'__version__','unknown'),'method':'akshare Eastmoney annual cash-flow statement endpoints (read-only source fetch; no snapshot writes)','rows':{},'errors':{}}
if os.path.exists(OUT): state.update(json.load(open(OUT,encoding='utf-8')))
def clean(v):
    if v is None: return None
    try:
        if pd.isna(v): return None
    except Exception: pass
    if isinstance(v,(int,float)): return float(v)
    return str(v)
for sym in symbols:
    if sym in state['rows']: continue
    ex,code=sym.split(':')
    try:
        if ex in ('SHSE','SZSE'):
            df=ak.stock_cash_flow_sheet_by_report_em(symbol=('SH' if ex=='SHSE' else 'SZ')+code)
            sub=df[df['REPORT_TYPE']=='年报'].copy()
            cols=['REPORT_DATE','NOTICE_DATE','REPORT_TYPE','CURRENCY','NETCASH_OPERATE','CONSTRUCT_LONG_ASSET','NETCASH_INVEST','NETCASH_FINANCE']
            recs=[]
            for _,r in sub.iterrows(): recs.append({c:clean(r.get(c)) for c in cols})
            state['rows'][sym]={'kind':'a-share','records':recs}
        elif ex=='HKSE':
            df=ak.stock_financial_hk_report_em(stock=code,symbol='现金流量表',indicator='年度')
            two=['经营业务现金净额','购建固定资产']
            sub=df[df['STD_ITEM_NAME'].isin(two)].copy()
            recs=[]
            for _,r in sub.iterrows(): recs.append({c:clean(r.get(c)) for c in ['REPORT_DATE','DATE_TYPE_CODE','FISCAL_YEAR','START_DATE','STD_ITEM_CODE','STD_ITEM_NAME','AMOUNT']})
            state['rows'][sym]={'kind':'hk','records':recs}
        else:
            raise Exception('unknown exchange')
        print('OK',sym,len(state['rows'][sym]['records']),flush=True)
    except Exception as e:
        state['errors'][sym]=type(e).__name__+': '+str(e)[:300]; print('ERR',sym,state['errors'][sym],flush=True)
    json.dump(state,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('DONE',len(state['rows']),'rows',len(state['errors']),'errors',flush=True)
