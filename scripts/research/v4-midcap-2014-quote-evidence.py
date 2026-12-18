import csv, io, json, hashlib, zipfile, collections
q=json.load(open('scripts/research/v4-evidence/midcap-400-quote-evidence-2013.json',encoding='utf-8'))
leads=json.load(open('scripts/research/v4-evidence/midcap-400-2014-identity-leads.json',encoding='utf-8'))
old_by_cik={}
for s in q['securities']:
    if s.get('cik') and s.get('ticker'): old_by_cik.setdefault(int(s['cik']),set()).add(s['ticker'].strip())
z=zipfile.ZipFile('tmp-cnsfails201401b.zip')
rows=[]
with io.TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig',errors='replace',newline='') as f:
    for row in csv.DictReader(f,delimiter='|'):
        if row.get('SETTLEMENT DATE')=='20140131' and row.get('SYMBOL'):
            rows.append({**row,'SYMBOL':row['SYMBOL'].strip()})
by_ticker=collections.defaultdict(list)
for r in rows: by_ticker[r['SYMBOL']].append(r)
matched=[]; unmatched=[]
for lead in leads['rows']:
    cik=lead.get('cik'); tickers=list(old_by_cik.get(int(cik),[])) if cik else []
    hits=[]
    for t in tickers:
        for r in by_ticker.get(t,[]):
            if r.get('PRICE') and r['PRICE'].strip() not in ('.',''): hits.append(r)
    if hits:
        r=hits[0]; matched.append({'cik':int(cik),'ticker':r['SYMBOL'],'previousCloseUSD':float(r['PRICE']),'settlementDate':r['SETTLEMENT DATE'],'cusip':r['CUSIP'],'description':r['DESCRIPTION'],'archive':'cnsfails201401b.zip'})
    else: unmatched.append({'cik':cik,'securityName':lead.get('securityName'),'tickerCandidates':tickers})
sha=hashlib.sha256(open('tmp-cnsfails201401b.zip','rb').read()).hexdigest()
out={'schemaVersion':1,'role':'midcap-400-entry-quote-evidence-2014-from-settlement-previous-close','decisionAt':'2014-01-30','settlementDate':'20140131','source':{'file':'cnsfails201401b.zip','url':'https://www.sec.gov/files/data/frequently-requested-foia-document-fails-deliver-data/cnsfails201401b.zip','sha256':sha},'counts':{'holdings':len(leads['rows']),'leadCiks':sum(1 for x in leads['rows'] if x.get('cik')),'matchedQuotes':len(matched),'unmatchedLeads':len(unmatched)},'securities':matched,'unmatched':unmatched}
open('scripts/research/v4-evidence/midcap-400-quote-evidence-2014.json','w',encoding='utf-8').write(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
print('matched',len(matched),'unmatched',len(unmatched),'sha',sha)
