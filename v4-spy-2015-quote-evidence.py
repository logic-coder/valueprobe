import csv, io, json, hashlib, zipfile, collections
from pathlib import Path
leads=json.load(open('scripts/research/v4-evidence/spy-500-2015-identity-leads.json',encoding='utf-8'))
old=json.load(open('scripts/research/v4-evidence/midcap-400-quote-evidence-2013.json',encoding='utf-8'))
old14=json.load(open('scripts/research/v4-evidence/midcap-400-quote-evidence-2014.json',encoding='utf-8'))
sec=json.load(open('scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json',encoding='utf-8'))
bycik=collections.defaultdict(set)
old15=json.load(open('scripts/research/v4-evidence/midcap-400-quote-evidence-2015.json',encoding='utf-8'))
old16=json.load(open('scripts/research/v4-evidence/midcap-400-quote-evidence-2016.json',encoding='utf-8'))
for s2 in old16.get('securities',[]):
    if s2.get('cik') and s2.get('ticker'): bycik[int(s2['cik'])].add(s2['ticker'].strip())
for s2 in old15.get('securities',[]):
    if s2.get('cik') and s2.get('ticker'): bycik[int(s2['cik'])].add(s2['ticker'].strip())
for s in old.get('securities',[]):
    if s.get('cik') and s.get('ticker'): bycik[int(s['cik'])].add(s['ticker'].strip())
for s in old14.get('securities',[]):
    if s.get('cik') and s.get('ticker'): bycik[int(s['cik'])].add(s['ticker'].strip())
for row in sec['data']:
    bycik[int(row[0])].add(str(row[2]).strip())
z=zipfile.ZipFile('tmp-cnsfails201512a.zip')
with io.TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig',errors='replace',newline='') as f:
    rows=[{**r,'SYMBOL':r['SYMBOL'].strip()} for r in csv.DictReader(f,delimiter='|') if r.get('SETTLEMENT DATE')=='20151202' and r.get('SYMBOL')]
byt=collections.defaultdict(list)
for r in rows: byt[r['SYMBOL']].append(r)
matched=[]; unmatched=[]
for lead in leads['rows']:
    cik=lead.get('cik'); tickers=list(bycik.get(int(cik),[])) if cik else []
    hits=[r for t in tickers for r in byt.get(t,[]) if r.get('PRICE') and r['PRICE'].strip() not in ('.','')]
    if hits:
        r=hits[0]; matched.append({'cik':int(cik),'ticker':r['SYMBOL'],'previousCloseUSD':float(r['PRICE']),'settlementDate':r['SETTLEMENT DATE'],'cusip':r['CUSIP'],'description':r['DESCRIPTION'],'archive':'cnsfails201512a.zip'})
    else: unmatched.append({'cik':cik,'securityName':lead.get('securityName'),'tickerCandidates':tickers})
sha=hashlib.sha256(open('tmp-cnsfails201512a.zip','rb').read()).hexdigest()
out={'schemaVersion':1,'role':'midcap-400-entry-quote-evidence-spy-2015-from-settlement-previous-close','decisionAt':'2015-12-01','settlementDate':'20151202','source':{'file':'cnsfails201512a.zip','url':'https://www.sec.gov/files/data/frequently-requested-foia-document-fails-deliver-data/cnsfails201512a.zip','sha256':sha},'counts':{'holdings':len(leads['rows']),'leadCiks':sum(1 for x in leads['rows'] if x.get('cik')),'matchedQuotes':len(matched),'unmatchedLeads':len(unmatched)},'securities':matched,'unmatched':unmatched}
open('scripts/research/v4-evidence/spy-500-2015-quote-evidence.json','w',encoding='utf-8').write(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(out['counts']), 'sha',sha)
