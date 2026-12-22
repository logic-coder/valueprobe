import json, re, difflib, hashlib
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path('.')
EV = ROOT / 'scripts/research/v4-evidence'
orig_path = EV / 'spy-2011-09-30-n30d.htm'
amend_path = EV / 'spy-2011-09-30-n30da.htm'
orig = orig_path.read_text(encoding='utf-8', errors='ignore')
amend = amend_path.read_text(encoding='utf-8', errors='ignore')
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def text(html):
    return BeautifulSoup(html, 'html.parser').get_text(' ', strip=True)
def parsed_holdings(html):
    soup = BeautifulSoup(html, 'html.parser')
    tables = [t for t in soup.find_all('table') if t.get_text(' ', strip=True).startswith('Common Stocks')]
    rows = []
    for table in tables:
        for tr in table.find_all('tr'):
            cells = [re.sub(r'\s+', ' ', td.get_text(' ', strip=True).replace('\xa0', ' ')).strip() for td in tr.find_all(['td', 'th'])]
            nums = [c for c in cells if re.fullmatch(r'[0-9,]+', c)]
            if len(nums) < 2: continue
            names = [c for c in cells if c and not re.fullmatch(r'[0-9,]+', c) and c != '$']
            if not names: continue
            rows.append((names[0].replace('’', "'"), int(nums[-2].replace(',', '')), int(nums[-1].replace(',', ''))))
    return rows, len(tables)
a = text(orig)
b = text(amend)
x, y = a.split(), b.split()
sm = difflib.SequenceMatcher(None, x, y, autojunk=False)
changes = []
for op, i1, i2, j1, j2 in sm.get_opcodes():
    if op != 'equal':
        changes.append({'op': op, 'before': ' '.join(x[i1:i2]), 'after': ' '.join(y[j1:j2])})
hold_a, ta = parsed_holdings(orig)
hold_b, tb = parsed_holdings(amend)
orig_json = json.loads((EV / 'spy-2011-09-30-holdings.json').read_text(encoding='utf-8'))
orig_norm = [(h['securityName'], h['shares'], h['marketValueUSD']) for h in orig_json['holdings']]
if ta != 6 or tb != 6: raise SystemExit(f'table count {ta} {tb}')
if len(hold_a) != 500 or len(hold_b) != 500: raise SystemExit(f'row count {len(hold_a)} {len(hold_b)}')
if hold_a != orig_norm: raise SystemExit('original parsed schedule differs from existing holdings JSON')
if hold_b != orig_norm: raise SystemExit('amended parsed schedule differs from existing holdings JSON')
if sum(h[2] for h in hold_b) != 80792014610: raise SystemExit('amended total differs')
if changes != [
    {'op': 'replace', 'before': 'N-30D', 'after': 'N-30D/A'},
    {'op': 'replace', 'before': 'b88694a1nv30d.htm', 'after': 'b88694a2nv30dza.htm'},
    {'op': 'replace', 'before': '$15,653,865,934.', 'after': '$15,653,865,935.'},
]: raise SystemExit('unexpected text changes: '+repr(changes))
o = json.loads((EV / 'spy-2011-09-30-n30d-index.json').read_text(encoding='utf-8'))['filingInfo']
m = json.loads((EV / 'spy-2011-09-30-n30da-index.json').read_text(encoding='utf-8'))['filingInfo']
out = {
    'schemaVersion': 1,
    'role': 'spy-2011q3-n30d-amendment-audit',
    'observedAt': '2026-12-22',
    'status': 'amendment-changes-only-tax-note-dollar-and-does-not-change-holdings-schedule',
    'original': {'accession': '0000950123-11-100622', 'form': o['type'], 'filingDate': o['filing-date'], 'acceptanceLocal': o['acceptance-datetime'], 'acceptanceUTC': '2011-11-28T17:48:04.000Z', 'document': 'b88694a1nv30d.htm', 'sha256': sha(orig_path), 'bytes': orig_path.stat().st_size},
    'amendment': {'accession': '0000950123-11-100681', 'form': m['type'], 'filingDate': m['filing-date'], 'acceptanceLocal': m['acceptance-datetime'], 'acceptanceUTC': '2011-11-28T20:39:31.000Z', 'document': 'b88694a2nv30dza.htm', 'sha256': sha(amend_path), 'bytes': amend_path.stat().st_size},
    'textComparison': {'method': 'BeautifulSoup get_text(strip=True), whitespace-token SequenceMatcher', 'originalTokens': len(x), 'amendedTokens': len(y), 'nonEqualOpcodes': changes},
    'holdingsComparison': {'tablesChecked': ta, 'originalRows': len(hold_a), 'amendedRows': len(hold_b), 'rowsExactlyEqualAfterApostropheNormalization': hold_a == hold_b, 'bothEqualExistingHoldingsJson': hold_a == orig_norm and hold_b == orig_norm, 'amendedTotalCommonStockUSD': sum(h[2] for h in hold_b), 'holdingsJsonSha256': sha(EV / 'spy-2011-09-30-holdings.json')},
    'decision': {'decisionDate': '2011-11-29', 'rule': 'first US trading session after both 2011-11-28 acceptances (both before the next session)', 'useAmendedFilingForCohortIdentity': True, 'useSameAmendedHoldingsSchedule': True},
    'conclusion': 'N-30D/A accepted 2011-11-28 20:39:31Z changes only header form/document names and one tax-note amount (934 to 935); all 500 common-stock holdings and total are identical. No holding leak or restatement.',
}
out_path = EV / 'spy-2011-09-30-amendment-audit-2026-12-22.json'
out_path.write_text(json.dumps(out, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'changes': changes, 'holdings': out['holdingsComparison']}, indent=2))
